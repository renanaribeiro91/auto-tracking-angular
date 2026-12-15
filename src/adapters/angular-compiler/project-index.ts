import { reconcileTrackingSource } from './tracking-source.js';
// T15–T16 — índice AST do projeto: componentes (definição completa), templates, rotas, aberturas de modal e provider
import ts from 'typescript';
import * as fs from 'fs';
import * as path from 'path';
import { AngularComponentCatalogBuilder } from './component-catalog.js';
import { readSurfaceDeclaration, surfaceFactoryNames } from './surface-declaration.js';
import { RouteTreeBuilder } from './route-tree.js';
import { START_TAG, TemplateAnalysis } from '../../application/apply/template-analysis.js';
import type { ComponentDef } from '../../application/apply/ports/component-catalog.js';
import type { OverlayDeclaration, OverlayVariant, ComponentInfo, InlineTemplate, OverlaySite, ProjectIndex, ServiceInfo, SurfaceDeclaration } from '../../application/apply/ports/project-index.js';
import { OVERLAY_API, OVERLAY_BUTTON_LIST, OVERLAY_BUTTON_TEXT, OVERLAY_CONTROLLER, OVERLAY_CONTROLLER_METHOD, OVERLAY_OPEN_METHOD, OVERLAY_TITLE_PROPERTIES, PROJECT_INDEX_IGNORED_DIRECTORIES, TEST_DOUBLE_CLASS_PATTERN, TEST_DOUBLE_FILE_PATTERN, TEST_INFRASTRUCTURE_FILE_PATTERN } from './project-index.constants.js';
export type { ComponentInfo, InlineTemplate, ProjectIndex } from '../../application/apply/ports/project-index.js';

/** Chamada `this.metodo()` ou `this.dependencia.metodo()` dentro de uma classe do projeto. */
interface MethodCall {
  readonly ownerKey: string;
  readonly method: string;
  readonly receiver: string;
  readonly callee: string;
  readonly node: ts.CallExpression;
  readonly signature: ts.SignatureDeclaration | undefined;
}

interface PendingOverlay {
  readonly componentKey: string;
  readonly ownerKey: string;
  readonly method: string;
  readonly signature: ts.SignatureDeclaration;
  readonly node: ts.CallExpression;
}

interface OverlayCallContext {
  readonly ownerKey: string;
  readonly method: string;
  readonly bindings: ReadonlyMap<ts.ParameterDeclaration, ts.Expression | undefined>;
}

/** Limite de métodos encadeados entre a tela e a abertura do overlay. */
const OVERLAY_CALL_DEPTH = 5;

const OUTLET_TAGS: ReadonlySet<string> = new Set(['router-outlet', 'ion-router-outlet']);
const WRAPPER_TAGS: ReadonlySet<string> = new Set(['div', 'section', 'main', 'article', 'ng-container', 'ion-app', 'ion-content']);

interface ClassRecord {
  readonly key: string;
  readonly file: string;
  readonly declaration: ts.ClassDeclaration;
  readonly className: string;
  readonly kind: 'component' | 'service';
}

interface ClassReference {
  readonly file: string;
  readonly className: string;
  readonly moduleSpecifier?: string;
}

/** Indexa componentes, rotas, serviços e providers Angular a partir dos arquivos TypeScript. */
export class AngularProjectIndexer {
  private readonly componentCatalogBuilder = new AngularComponentCatalogBuilder();

  reconcileTrackingSource(source: string, file: string): string { return reconcileTrackingSource(source, file); }

  listTsFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') && entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!PROJECT_INDEX_IGNORED_DIRECTORIES.has(entry.name)) out.push(...this.listTsFiles(full));
      } else if (
        entry.name.endsWith('.ts') &&
        !entry.name.endsWith('.d.ts') &&
        !TEST_INFRASTRUCTURE_FILE_PATTERN.test(entry.name) &&
        !TEST_DOUBLE_FILE_PATTERN.test(entry.name)
      ) {
        out.push(full);
      }
    }
    return out.sort();
  }

  private decorator(node: ts.Node, name: string): ts.CallExpression | null {
    if (!ts.canHaveDecorators(node)) return null;
    for (const d of ts.getDecorators(node) ?? []) {
      const e = d.expression;
      if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === name) return e;
    }
    return null;
  }

  private literal(node: ts.Node | undefined): string | null {
    return node && ts.isStringLiteralLike(node) ? node.text : null;
  }

  private componentDef(cls: ts.ClassDeclaration, meta: ts.ObjectLiteralExpression, template: string): ComponentDef {
    const prop = (key: string) => meta.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText() === key);
    const outputs = new Map<string, string>();
    const inputs = new Set<string>();
    const methods = new Map<string, string>();
    const hostListeners: { event: string; expr: string }[] = [];

    for (const m of cls.members) {
      const name = m.name && (ts.isIdentifier(m.name) || ts.isPrivateIdentifier(m.name)) ? m.name.text : null;
      if (ts.isConstructorDeclaration(m) && m.body) methods.set('constructor', m.body.getText());
      if (!name) continue;
      const out = this.decorator(m, 'Output');
      if (out) outputs.set(this.literal(out.arguments[0]) ?? name, name);
      const inp = this.decorator(m, 'Input');
      if (inp) inputs.add(this.literal(inp.arguments[0]) ?? name);
      if (ts.isPropertyDeclaration(m) && m.initializer && ts.isCallExpression(m.initializer)) {
        const callee = m.initializer.expression.getText();
        // API de signals: output(), input(), model()
        if (callee === 'output') outputs.set(this.literal(this.objectAlias(m.initializer)) ?? name, name);
        if (callee === 'input' || callee === 'input.required' || callee === 'model') inputs.add(name);
        if (callee === 'model') outputs.set(`${name}Change`, name);
      }
      if ((ts.isMethodDeclaration(m) || ts.isGetAccessor(m)) && m.body) methods.set(name, m.body.getText());
      else if (ts.isPropertyDeclaration(m) && m.initializer && (ts.isArrowFunction(m.initializer) || ts.isFunctionExpression(m.initializer))) {
        methods.set(name, m.initializer.body.getText());
      }
      const hl = this.decorator(m, 'HostListener');
      if (hl && ts.isMethodDeclaration(m)) hostListeners.push({ event: this.literal(hl.arguments[0]) ?? '', expr: `${name}()` });
    }
    const host = prop('host')?.initializer;
    if (host && ts.isObjectLiteralExpression(host)) {
      for (const p of host.properties) {
        const key = ts.isPropertyAssignment(p) ? this.literal(p.name) ?? p.name.getText() : '';
        const event = /^\((.+)\)$/.exec(key)?.[1];
        if (event && ts.isPropertyAssignment(p)) hostListeners.push({ event, expr: this.literal(p.initializer) ?? '' });
      }
    }
    return {
          selectors: this.componentCatalogBuilder.elementSelectors(this.literal(prop('selector')?.initializer) ?? ''),
      source: 'projeto',
      outputs,
      inputs,
      template,
      methods,
      hostListeners,
    };
  }

  private objectAlias(call: ts.CallExpression): ts.Node | undefined {
    const opts = call.arguments[0];
    if (!opts || !ts.isObjectLiteralExpression(opts)) return undefined;
    const alias = opts.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText() === 'alias');
    return alias?.initializer;
  }

  private classKey(file: string, className: string): string {
    return `${path.resolve(file)}#${className}`;
  }

  private classMethods(declaration: ts.ClassDeclaration): Map<string, string> {
    const methods = new Map<string, string>();
    for (const member of declaration.members) {
      if (ts.isConstructorDeclaration(member) && member.body) methods.set('constructor', member.body.getText());
      if (!member.name || !ts.isIdentifier(member.name)) continue;
      if ((ts.isMethodDeclaration(member) || ts.isGetAccessor(member)) && member.body) methods.set(member.name.text, member.body.getText());
      else if (ts.isPropertyDeclaration(member) && member.initializer) methods.set(member.name.text, member.initializer.getText());
    }
    return methods;
  }

  private initializers(declaration: ts.ClassDeclaration): ReadonlySet<string> {
    return new Set(declaration.members.flatMap((member) => ts.isPropertyDeclaration(member)
      && ts.isIdentifier(member.name) && member.initializer && !ts.isArrowFunction(member.initializer)
      && !ts.isFunctionExpression(member.initializer) ? [member.name.text] : []));
  }

  private injectionTypes(declaration: ts.ClassDeclaration): Map<string, string> {
    const result = new Map<string, string>();
    for (const member of declaration.members) {
      if (ts.isConstructorDeclaration(member)) {
        for (const parameter of member.parameters) {
          if (!ts.isIdentifier(parameter.name) || !parameter.type) continue;
          const propertyParameter = (ts.getModifiers(parameter) ?? []).some((modifier) =>
            modifier.kind === ts.SyntaxKind.PrivateKeyword || modifier.kind === ts.SyntaxKind.ProtectedKeyword ||
            modifier.kind === ts.SyntaxKind.PublicKeyword || modifier.kind === ts.SyntaxKind.ReadonlyKeyword,
          );
          if (!propertyParameter) continue;
          const token = this.typeName(parameter.type);
          if (token) result.set(parameter.name.text, token);
        }
      }
      if (!ts.isPropertyDeclaration(member) || !member.initializer || !ts.isIdentifier(member.name)) continue;
      if (!ts.isCallExpression(member.initializer) || member.initializer.expression.getText() !== 'inject') continue;
      const token = member.initializer.arguments[0];
      if (token && ts.isIdentifier(token)) result.set(member.name.text, token.text);
    }
    return result;
  }

  private typeName(node: ts.TypeNode): string | null {
    if (!ts.isTypeReferenceNode(node)) return null;
    const typeName = node.typeName;
    return ts.isIdentifier(typeName) ? typeName.text : typeName.right.text;
  }

  private importReferences(source: ts.SourceFile): ReadonlyMap<string, ClassReference> {
    const references = new Map<string, ClassReference>();
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const moduleSpecifier = statement.moduleSpecifier.text;
      const clause = statement.importClause;
      if (!clause) continue;
      if (clause.name) references.set(clause.name.text, { file: source.fileName, className: 'default', moduleSpecifier });
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const element of clause.namedBindings.elements) {
          references.set(element.name.text, {
            file: source.fileName,
            className: element.propertyName?.text ?? element.name.text,
            moduleSpecifier,
          });
        }
      }
    }
    return references;
  }

  private resolveModuleFile(fromFile: string, specifier: string, sourceFiles: ReadonlyMap<string, ts.SourceFile>): string | null {
    if (!specifier.startsWith('.')) return null;
    const base = path.resolve(path.dirname(fromFile), specifier);
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
      const normalized = path.resolve(candidate);
      if (sourceFiles.has(normalized)) return normalized;
    }
    return null;
  }

  private actionImports(source: ts.SourceFile, sourceFiles: ReadonlyMap<string, ts.SourceFile>): ReadonlyMap<string, string> {
    const aliases = new Map<string, string>();
    for (const node of source.statements) {
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue;
      const file = this.resolveModuleFile(source.fileName, node.moduleSpecifier.text, sourceFiles);
      const clause = node.importClause;
      if (!file || !clause) continue;
      if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
        aliases.set(clause.namedBindings.name.text, `${file}#`);
      } else if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const item of clause.namedBindings.elements) {
          aliases.set(item.name.text, `${file}#${item.propertyName?.text ?? item.name.text}`);
        }
      }
    }
    return aliases;
  }

  private resolveClass(
    reference: ClassReference,
    kind: ClassRecord['kind'],
    sourceFiles: ReadonlyMap<string, ts.SourceFile>,
    recordsByName: ReadonlyMap<string, readonly ClassRecord[]>,
    recordsByFile: ReadonlyMap<string, ReadonlyMap<string, ClassRecord>>,
  ): ClassRecord | null {
    const source = sourceFiles.get(path.resolve(reference.file));
    const imported = reference.moduleSpecifier ? this.resolveModuleFile(reference.file, reference.moduleSpecifier, sourceFiles) : null;
    const importRef = reference.moduleSpecifier ? reference : source && this.importReferences(source).get(reference.className);
    const targetFile = imported ?? (importRef?.moduleSpecifier ? this.resolveModuleFile(reference.file, importRef.moduleSpecifier, sourceFiles) : null);
    const targetName = importRef?.className ?? reference.className;
    if (targetFile) {
      return this.resolveExportedClass(targetFile, targetName, kind, sourceFiles, recordsByFile, new Set());
    }

    const local = recordsByFile.get(path.resolve(reference.file))?.get(reference.className);
    if (local?.kind === kind) return local;
    const matches = (recordsByName.get(reference.className) ?? []).filter((record) => record.kind === kind);
    return matches.length === 1 ? matches[0]! : null;
  }

  private resolveExportedClass(
    file: string,
    name: string,
    kind: ClassRecord['kind'],
    sourceFiles: ReadonlyMap<string, ts.SourceFile>,
    recordsByFile: ReadonlyMap<string, ReadonlyMap<string, ClassRecord>>,
    visited: ReadonlySet<string>,
  ): ClassRecord | null {
    const key = `${file}#${name}`;
    if (visited.has(key)) return null;
    const declarations = recordsByFile.get(file);
    const exact = name === 'default'
      ? [...(declarations?.values() ?? [])].find((record) =>
          (ts.getModifiers(record.declaration) ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword),
        )
      : declarations?.get(name);
    if (exact) return exact.kind === kind ? exact : null;

    const source = sourceFiles.get(file);
    if (!source) return null;
    const nextVisited = new Set(visited).add(key);
    const explicit: ClassRecord[] = [];
    const stars: ClassRecord[] = [];
    for (const statement of source.statements) {
      if (!ts.isExportDeclaration(statement)) continue;
      const specifier = statement.moduleSpecifier;
      const exportedFile = specifier && ts.isStringLiteral(specifier)
        ? this.resolveModuleFile(file, specifier.text, sourceFiles)
        : null;
      if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
        for (const item of statement.exportClause.elements) {
          if (item.name.text !== name) continue;
          const original = item.propertyName?.text ?? item.name.text;
          const localImport = !exportedFile ? this.importReferences(source).get(original) : undefined;
          const from = exportedFile ?? (localImport?.moduleSpecifier
            ? this.resolveModuleFile(file, localImport.moduleSpecifier, sourceFiles)
            : file);
          const resolved = from && this.resolveExportedClass(from, localImport?.className ?? original, kind, sourceFiles, recordsByFile, nextVisited);
          if (resolved) explicit.push(resolved);
        }
      } else if (!statement.exportClause && exportedFile && name !== 'default') {
        const resolved = this.resolveExportedClass(exportedFile, name, kind, sourceFiles, recordsByFile, nextVisited);
        if (resolved) stars.push(resolved);
      }
    }
    const candidates = explicit.length ? explicit : stars;
    const unique = new Map(candidates.map((record) => [record.key, record]));
    return unique.size === 1 ? unique.values().next().value! : null;
  }

  /** Argumentos da cadeia de chamadas em avaliação; parâmetro fora dela só é conhecido em runtime. */
  private bindings = new Map<ts.ParameterDeclaration, ts.Expression | undefined>();
  /** Constantes de módulo, enums e estáticos por nome; nome ambíguo fica de fora. */
  private statics = new Map<string, ts.Expression | null>();
  private resolving = new Set<ts.Node>();
  /** Componentes do índice atual, para seguir `@Input` até os templates que o usam. */
  private templateContext: {
    readonly components: readonly ComponentInfo[];
    readonly declaration: (key: string) => ts.ClassDeclaration | undefined;
    readonly external: ReadonlySet<string>;
    readonly createdByCode: (className: string) => boolean;
  } | null = null;

  private collectStatics(sourceFiles: ReadonlyMap<string, ts.SourceFile>): void {
    this.statics = new Map();
    const add = (name: string, value: ts.Expression | undefined): void => {
      if (value) this.statics.set(name, this.statics.has(name) && this.statics.get(name) !== value ? null : value);
    };
    const defaults = new Map<string, ts.Expression>();
    for (const [file, source] of sourceFiles) {
      for (const statement of source.statements) if (ts.isExportAssignment(statement) && !statement.isExportEquals) defaults.set(file, statement.expression);
    }
    for (const [file, source] of sourceFiles) {
      for (const statement of source.statements) {
        if (ts.isImportDeclaration(statement) && statement.importClause?.name && ts.isStringLiteralLike(statement.moduleSpecifier) && statement.moduleSpecifier.text.startsWith('.')) {
          const target = path.resolve(path.dirname(file), statement.moduleSpecifier.text);
          add(statement.importClause.name.text, defaults.get(`${target}.ts`) ?? defaults.get(path.join(target, 'index.ts')));
        }
        if (ts.isVariableStatement(statement) && statement.declarationList.flags & ts.NodeFlags.Const) {
          for (const item of statement.declarationList.declarations) if (ts.isIdentifier(item.name)) add(item.name.text, item.initializer);
        }
        if (ts.isEnumDeclaration(statement)) for (const member of statement.members) add(`${statement.name.text}.${member.name.getText()}`, member.initializer);
        if (ts.isClassDeclaration(statement) && statement.name) {
          for (const member of statement.members) {
            if (ts.isPropertyDeclaration(member) && ts.isIdentifier(member.name) && ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Static) {
              add(`${statement.name.text}.${member.name.text}`, member.initializer);
            }
          }
        }
      }
    }
  }

  /** Textos que o código comprova para uma expressão do template; `null` se algum caminho só existe em runtime. */
  /** Versão maior instalada de um pacote, resolvida como o Node (subindo pelos `node_modules`); `null` sem prova. */
  private installedMajor(from: string, name: string): number | null {
    for (let current = path.resolve(from); ; current = path.dirname(current)) {
      const manifest = path.join(current, 'node_modules', name, 'package.json');
      if (fs.existsSync(manifest)) {
        try { return Number(/^(\d+)\./.exec((JSON.parse(fs.readFileSync(manifest, 'utf8')) as { version?: string }).version ?? '')?.[1]) || null; } catch { return null; }
      }
      if (path.dirname(current) === current) return null;
    }
  }

  private templateTexts(owner: ts.ClassDeclaration, expression: string): readonly string[] | null {
    const texts = this.expressionTexts(owner, expression, new Set());
    return texts ? [...new Set(texts)] : null;
  }

  private expressionTexts(owner: ts.ClassDeclaration, expression: string, visiting: Set<string>): string[] | null {
    const statement = ts.createSourceFile('expression.ts', `(${expression})`, ts.ScriptTarget.Latest, true).statements[0];
    return statement && ts.isExpressionStatement(statement) ? this.provenTexts(statement.expression, owner, true, visiting) : null;
  }

  private provenTexts(expression: ts.Expression, owner: ts.ClassDeclaration, template: boolean, visiting: Set<string>): string[] | null {
    let value = expression;
    while (ts.isParenthesizedExpression(value) || ts.isAsExpression(value) || ts.isNonNullExpression(value)) value = value.expression;
    if (!template) {
      const local = this.localValue(value);
      if (local !== value) return this.provenTexts(local, owner, false, visiting);
    }
    if (ts.isStringLiteralLike(value)) return [value.text];
    const union = (...sides: ts.Expression[]): string[] | null => {
      const lists = sides.map((side) => this.provenTexts(side, owner, template, visiting));
      return lists.every(Boolean) ? lists.flatMap((list) => list!) : null;
    };
    if (ts.isConditionalExpression(value)) return union(value.whenTrue, value.whenFalse);
    if (ts.isBinaryExpression(value) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(value.operatorToken.kind)) return union(value.left, value.right);
    if (ts.isCallExpression(value)) {
      const callee = value.arguments.length ? null : this.memberPath(value.expression, template);
      return callee?.path.length === 0 ? this.memberTexts(owner, callee.root, [], visiting) : null;
    }
    const member = this.memberPath(value, template);
    return member ? this.memberTexts(owner, member.root, member.path, visiting) : null;
  }

  /** `this.a.b` na classe e `a.b` no template, onde o contexto implícito é o componente. */
  private memberPath(expression: ts.Expression, template: boolean): { root: string; path: string[] } | null {
    const path: string[] = [];
    let node = expression;
    while (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node) || ts.isNonNullExpression(node)) {
      if (!ts.isNonNullExpression(node)) {
        const argument = ts.isElementAccessExpression(node) ? node.argumentExpression : undefined;
        const key = ts.isPropertyAccessExpression(node) ? node.name.text : argument && (ts.isStringLiteralLike(argument) || ts.isNumericLiteral(argument)) ? argument.text : undefined;
        if (key === undefined) return null;
        path.unshift(key);
      }
      node = node.expression;
    }
    if (template) return ts.isIdentifier(node) ? { root: node.text, path } : null;
    const [root, ...rest] = path;
    return node.kind === ts.SyntaxKind.ThisKeyword && root ? { root, path: rest } : null;
  }

  /** Inicializador e toda atribuição precisam ser comprovados; `@Input` e herança chegam de fora da classe. */
  private memberTexts(owner: ts.ClassDeclaration, name: string, path: readonly string[], visiting: Set<string>): string[] | null {
    const member = owner.members.find((item) => item.name?.getText() === name);
    const visit = `${owner.name?.text}.${name}`;
    if (!member || visiting.has(visit)) return null;
    visiting.add(visit);
    try {
      if (ts.isGetAccessor(member) || ts.isMethodDeclaration(member)) {
        if (path.length || !member.body || member.parameters.length) return null;
        const returned: ts.Expression[] = [];
        const collect = (node: ts.Node): void => {
          if (ts.isFunctionLike(node)) return;
          if (ts.isReturnStatement(node) && node.expression) returned.push(node.expression);
          ts.forEachChild(node, collect);
        };
        ts.forEachChild(member.body, collect);
        const lists = returned.map((item) => this.provenTexts(item, owner, false, visiting));
        return lists.length && lists.every(Boolean) ? lists.flatMap((list) => list!) : null;
      }
      if (!ts.isPropertyDeclaration(member)) return null;
      const decorators = ts.getDecorators(member);
      if (decorators?.length) return path.length ? null : this.inputTexts(owner, name, member, decorators, visiting);
      const { values, mutated } = this.memberAssignments(owner, name);
      const sources = [...(member.initializer ? [member.initializer] : []), ...values];
      if (mutated || !sources.length) return null;
      const lists = sources.map((source) => {
        const value = path.reduce<ts.Expression | undefined>((current, key) => current && this.propertyOf(current, key), source);
        return value ? this.provenTexts(value, owner, false, visiting) : null;
      });
      return lists.every(Boolean) ? lists.flatMap((list) => list!) : null;
    } finally {
      visiting.delete(visit);
    }
  }

  private memberAssignments(owner: ts.ClassLikeDeclaration, name: string): { values: ts.Expression[]; mutated: boolean } {
    const values: ts.Expression[] = [];
    let mutated = false;
    const visit = (node: ts.Node): void => {
      if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
        const target = this.memberPath(node.left, false);
        if (target?.root === name) {
          if (target.path.length || node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) mutated = true;
          else values.push(node.right);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(owner);
    return { values, mutated };
  }

  /** `@Input` com todos os usos no projeto comprovados; aberto por código ou por rota recebe valor de fora dos templates. */
  private inputTexts(owner: ts.ClassDeclaration, name: string, member: ts.PropertyDeclaration, decorators: readonly ts.Decorator[], visiting: Set<string>): string[] | null {
    const call = decorators.map((item) => item.expression).find((item): item is ts.CallExpression => ts.isCallExpression(item) && item.expression.getText() === 'Input');
    const context = this.templateContext;
    if (!call || !context) return null;
    const aliasArgument = call.arguments[0];
    if (aliasArgument && !ts.isStringLiteralLike(aliasArgument)) return null;
    const alias = aliasArgument && ts.isStringLiteralLike(aliasArgument) ? aliasArgument.text : name;
    const component = context.components.find((item) => context.declaration(item.key) === owner);
    if (!component || context.external.has(component.key) || context.createdByCode(component.className)
      || !component.def.selectors.length || component.def.selectors.some((selector) => !/^[a-z][\w-]*$/.test(selector))) return null;
    const analysis = new TemplateAnalysis();
    const texts: string[] = [];
    let uses = 0;
    for (const parent of context.components) {
      const html = parent.def.template.replace(/<!--[\s\S]*?-->/g, '');
      for (const tag of html.matchAll(START_TAG)) {
        if (!component.def.selectors.includes(tag[1]!.toLowerCase())) continue;
        uses++;
        const attrs = analysis.parseAttrs(tag[2] ?? '');
        const fixed = attrs.get(alias);
        const bound = attrs.get(`[${alias}]`);
        let values: readonly string[] | null;
        if (fixed !== undefined) values = fixed.includes('{{') ? null : [fixed];
        else if (bound !== undefined) {
          const root = /^[A-Za-z_$][\w$]*/.exec(bound.trim())?.[0];
          const declared = root && new RegExp(`(?:\\blet\\s+|\\bas\\s+|@for\\s*\\(\\s*)${root.replace(/\$/g, '\\$')}\\b`).test(html);
          const parentClass = context.declaration(parent.key);
          values = declared || !parentClass ? null : this.expressionTexts(parentClass, bound, visiting);
        } else values = member.initializer ? this.provenTexts(member.initializer, owner, false, visiting) : null;
        if (!values) return null;
        texts.push(...values);
      }
    }
    return uses ? texts : null;
  }

  private propertyOf(expression: ts.Expression, key: string): ts.Expression | undefined {
    const base = this.localValue(expression);
    const declared = this.statics.get(`${base.getText()}.${key}`);
    if (declared) return declared;
    if (ts.isArrayLiteralExpression(base)) {
      const item = base.elements[Number(key)];
      return item && !ts.isSpreadElement(item) ? item : undefined;
    }
    if (!ts.isObjectLiteralExpression(base)) return undefined;
    const property = base.properties.find((item) => item.name && (ts.isIdentifier(item.name) || ts.isStringLiteralLike(item.name) || ts.isNumericLiteral(item.name)) && item.name.text === key);
    return property && ts.isPropertyAssignment(property) ? property.initializer : undefined;
  }

  /** Verdadeiro/falso quando o código comprova; `undefined` quando só o runtime sabe. */
  private truthiness(expression: ts.Expression): boolean | undefined {
    if (ts.isPrefixUnaryExpression(expression) && expression.operator === ts.SyntaxKind.ExclamationToken) {
      const inner = this.truthiness(expression.operand);
      return inner === undefined ? undefined : !inner;
    }
    if (ts.isBinaryExpression(expression) && [ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken].includes(expression.operatorToken.kind)
      && /^(?:null|undefined)$/.test(expression.right.getText())) {
      const present = this.truthiness(expression.left);
      if (present === undefined) return undefined;
      return [ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken].includes(expression.operatorToken.kind) ? !present : present;
    }
    const value = this.localValue(expression);
    if (ts.isStringLiteralLike(value)) return !!value.text;
    if (ts.isObjectLiteralExpression(value) || ts.isArrayLiteralExpression(value) || value.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (value.kind === ts.SyntaxKind.FalseKeyword || value.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(value) && value.text === 'undefined')) return false;
    return undefined;
  }

  private memberValue(node: ts.PropertyAccessExpression | ts.ElementAccessExpression): ts.Expression | undefined {
    const argument = ts.isElementAccessExpression(node) ? node.argumentExpression : undefined;
    const key = ts.isPropertyAccessExpression(node) ? node.name.text
      : argument && (ts.isStringLiteralLike(argument) || ts.isNumericLiteral(argument)) ? argument.text : undefined;
    if (key === undefined) return undefined;
    const stable = this.stableMember(node);
    if (stable) return this.localValue(stable);
    const declared = ts.isIdentifier(node.expression) ? this.statics.get(`${node.expression.text}.${key}`) : undefined;
    if (declared) return this.localValue(declared);
    const base = this.localValue(node.expression);
    if (ts.isArrayLiteralExpression(base)) {
      const item = base.elements[Number(key)];
      return item && !ts.isSpreadElement(item) ? this.localValue(item) : undefined;
    }
    if (!ts.isObjectLiteralExpression(base)) return undefined;
    const property = base.properties.find((item) => item.name && (ts.isIdentifier(item.name) || ts.isStringLiteralLike(item.name) || ts.isNumericLiteral(item.name)) && item.name.text === key);
    if (property && ts.isPropertyAssignment(property)) return this.localValue(property.initializer);
    return property && ts.isShorthandPropertyAssignment(property) ? this.localValue(property.name) : undefined;
  }

  /** `this.a.b` cujo membro só tem o inicializador: nenhum outro ponto da classe o altera. */
  private stableMember(node: ts.Expression): ts.Expression | undefined {
    const member = this.memberPath(node, false);
    let owner: ts.Node | undefined = node.parent;
    while (owner && !ts.isClassLike(owner)) owner = owner.parent;
    if (!member || !owner) return undefined;
    const declaration = (owner as ts.ClassLikeDeclaration).members.find((item) => item.name?.getText() === member.root);
    if (!declaration || !ts.isPropertyDeclaration(declaration) || !declaration.initializer || ts.getDecorators(declaration)?.length) return undefined;
    const { values, mutated } = this.memberAssignments(owner as ts.ClassLikeDeclaration, member.root);
    if (mutated || values.length) return undefined;
    return member.path.reduce<ts.Expression | undefined>((current, key) => current && this.propertyOf(current, key), declaration.initializer);
  }

  /** Retorno de `this.auxiliar(args)` quando o corpo é sequencial e cada condição é comprovada; senão, só o runtime sabe. */
  private returnedValue(call: ts.CallExpression): ts.Expression | undefined {
    if (!ts.isPropertyAccessExpression(call.expression) || call.expression.expression.kind !== ts.SyntaxKind.ThisKeyword) return undefined;
    const name = call.expression.name.text;
    let owner: ts.Node | undefined = call.parent;
    while (owner && !ts.isClassLike(owner)) owner = owner.parent;
    const method = owner && (owner as ts.ClassLikeDeclaration).members.find((member): member is ts.MethodDeclaration =>
      ts.isMethodDeclaration(member) && member.name.getText() === name && !!member.body);
    if (!method?.body) return undefined;
    const previous = new Map(this.bindings);
    method.parameters.forEach((parameter, index) => this.bindings.set(parameter, call.arguments[index]));
    const locals = new Map<string, ts.Expression>();
    const read = (expression: ts.Expression): ts.Expression => (ts.isIdentifier(expression) && locals.get(expression.text)) || this.localValue(expression);
    // `null` encerra sem valor comprovado; `undefined` segue para o próximo comando.
    const run = (statements: readonly ts.Statement[]): ts.Expression | null | undefined => {
      for (const statement of statements) {
        let result: ts.Expression | null | undefined;
        if (ts.isReturnStatement(statement)) result = statement.expression ? read(statement.expression) : null;
        else if (ts.isVariableStatement(statement)) {
          for (const item of statement.declarationList.declarations) if (ts.isIdentifier(item.name) && item.initializer) locals.set(item.name.text, read(item.initializer));
        } else if (ts.isExpressionStatement(statement) && ts.isBinaryExpression(statement.expression)
          && statement.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(statement.expression.left)) {
          locals.set(statement.expression.left.text, read(statement.expression.right));
        } else if (ts.isIfStatement(statement)) {
          const condition = this.truthiness(read(statement.expression));
          if (condition === undefined) return null;
          const branch = condition ? statement.thenStatement : statement.elseStatement;
          if (branch) result = run(ts.isBlock(branch) ? branch.statements : [branch]);
        } else return null;
        if (result !== undefined) return result;
      }
      return undefined;
    };
    try {
      return run(method.body.statements) ?? undefined;
    } finally {
      this.bindings = previous;
    }
  }

  /** Valor que o código comprova para a expressão: segue `const`, argumentos da chamada, constantes e membros literais. */
  private localValue(expression: ts.Expression): ts.Expression {
    let value = expression;
    while (ts.isParenthesizedExpression(value) || ts.isAsExpression(value) || ts.isNonNullExpression(value)) value = value.expression;
    if (this.resolving.has(value)) return value;
    this.resolving.add(value);
    try {
      if (ts.isPropertyAccessExpression(value) || ts.isElementAccessExpression(value)) return this.memberValue(value) ?? value;
      if (ts.isCallExpression(value)) return this.returnedValue(value) ?? value;
      if (ts.isConditionalExpression(value)) {
        const condition = this.truthiness(value.condition);
        return condition === undefined ? value : this.localValue(condition ? value.whenTrue : value.whenFalse);
      }
      if (ts.isBinaryExpression(value) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(value.operatorToken.kind)) {
        const left = this.truthiness(value.left);
        return left === undefined ? value : this.localValue(left ? value.left : value.right);
      }
      if (!ts.isIdentifier(value)) return value;
      const name = value.text;
      for (let scope: ts.Node | undefined = value.parent; scope; scope = scope.parent) {
        if (!ts.isFunctionLike(scope)) continue;
        const parameter = scope.parameters.find((item) => ts.isIdentifier(item.name) && item.name.text === name) as ts.ParameterDeclaration | undefined;
        if (parameter) {
          if (!this.bindings.has(parameter)) return value;
          const argument = this.bindings.get(parameter) ?? parameter.initializer;
          return argument ? this.localValue(argument) : ts.factory.createIdentifier('undefined');
        }
        let initializer: ts.Expression | undefined;
        const find = (node: ts.Node): void => {
          if (ts.isVariableDeclarationList(node) && node.flags & ts.NodeFlags.Const) {
            for (const item of node.declarations) if (ts.isIdentifier(item.name) && item.name.text === name && item.initializer) initializer = item.initializer;
          }
          if (!initializer) ts.forEachChild(node, find);
        };
        find(scope);
        if (initializer) return this.localValue(initializer);
      }
      const declared = this.statics.get(name);
      return declared ? this.localValue(declared) : value;
    } finally {
      this.resolving.delete(value);
    }
  }

  /** Opções do overlay achatadas (raiz da chamada, `componentProps`, `data`); `known` é falso se parte só existe em runtime. */
  private overlayOptions(...options: readonly (ts.Expression | undefined)[]): { props: Map<string, ts.Expression>; known: boolean } {
    const props = new Map<string, ts.Expression>();
    let found = false;
    let known = true;
    for (const option of options) {
      const value = option && this.localValue(option);
      if (!value || !ts.isObjectLiteralExpression(value)) continue;
      found = true;
      for (const property of value.properties) {
        if (ts.isShorthandPropertyAssignment(property)) { props.set(property.name.text, property.name); continue; }
        if (ts.isSpreadAssignment(property)) {
          const spread = this.overlayOptions(property.expression);
          known &&= spread.known;
          for (const [name, item] of spread.props) props.set(name, item);
          continue;
        }
        if (!ts.isPropertyAssignment(property) || !(ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name))) { known = false; continue; }
        if (!['componentProps', 'data'].includes(property.name.text)) { props.set(property.name.text, property.initializer); continue; }
        const nested = this.overlayOptions(property.initializer);
        known &&= nested.known;
        for (const [name, item] of nested.props) props.set(name, item);
      }
    }
    return { props, known: found && known };
  }

  private literalTexts(expression: ts.Expression): (string | null)[] {
    const value = this.localValue(expression);
    if (ts.isConditionalExpression(value)) return [...this.literalTexts(value.whenTrue), ...this.literalTexts(value.whenFalse)];
    return [ts.isStringLiteralLike(value) ? value.text : null];
  }

  /** Textos de uma lista de botões, em todos os ramos que o código declara; `null` no que só existe em runtime. */
  private overlayButtonTexts(expression: ts.Expression, accepts: (item: ts.ObjectLiteralExpression) => boolean = () => true): (string | null)[] {
    const value = this.localValue(expression);
    if (ts.isConditionalExpression(value)) return [...this.overlayButtonTexts(value.whenTrue, accepts), ...this.overlayButtonTexts(value.whenFalse, accepts)];
    if (ts.isBinaryExpression(value) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(value.operatorToken.kind)) {
      return [...this.overlayButtonTexts(value.left, accepts), ...this.overlayButtonTexts(value.right, accepts)];
    }
    if (ts.isIdentifier(value) && value.text === 'undefined') return [];
    if (!ts.isArrayLiteralExpression(value)) return [null];
    return value.elements.flatMap((element) => {
      if (ts.isSpreadElement(element)) return this.overlayButtonTexts(element.expression, accepts);
      const item = this.localValue(element);
      if (!ts.isObjectLiteralExpression(item)) return this.literalTexts(item);
      if (!accepts(item)) return [];
      for (const key of OVERLAY_BUTTON_TEXT) {
        const text = item.properties.find((property): property is ts.PropertyAssignment => ts.isPropertyAssignment(property) && property.name.getText() === key);
        if (text) return this.literalTexts(text.initializer);
      }
      return [null];
    });
  }

  /**
   * O método do service do projeto chama `create`/`open` de um controller de overlay, direto ou por outro método da
   * mesma classe (`this.mostrar(cfg)`): esse wrapper já é indexado lá dentro.
   */
  private serviceWrapsOverlayController(serviceKey: string | undefined, method: string,
    recordsByFile: ReadonlyMap<string, ReadonlyMap<string, ClassRecord>>, services: ReadonlyMap<string, ServiceInfo>): boolean {
    const service = serviceKey ? services.get(serviceKey) : undefined;
    const members = service ? recordsByFile.get(service.tsFile)?.get(service.className)?.declaration.members ?? [] : [];
    const memberNamed = (name: string) => members.find((item) => item.name && ts.isIdentifier(item.name) && item.name.text === name);
    const pending = [method];
    const seen = new Set<string>();
    for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
      const member = seen.has(current) ? undefined : memberNamed(current);
      seen.add(current);
      if (!member) continue;
      let found = false;
      const visit = (node: ts.Node): void => {
        if (found) return;
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
          const receiver = node.expression.expression;
          if (receiver.kind === ts.SyntaxKind.ThisKeyword) pending.push(node.expression.name.text);
          const name = ts.isPropertyAccessExpression(receiver) ? receiver.name.text : ts.isIdentifier(receiver) ? receiver.text : '';
          if (OVERLAY_CONTROLLER_METHOD.test(node.expression.name.text) && OVERLAY_CONTROLLER.test(name)) { found = true; return; }
        }
        ts.forEachChild(node, visit);
      };
      visit(member);
      if (found) return true;
    }
    return false;
  }

  /** O que a abertura de um overlay declara: título, botões e opções que decidem os gestos do componente apresentado. */
  private overlayDeclaration(first: ts.Expression, second: ts.Expression | undefined): OverlayDeclaration {
    const { props, known } = this.overlayOptions(first, second);
    const title = [...props].find(([name]) => OVERLAY_TITLE_PROPERTIES.has(name))?.[1];
    const titles = title ? this.literalTexts(title) : [];
    const titulo = titles.length === 1 ? titles[0] : null;
    const presented = this.localValue(props.get('component') ?? first);
    const componente = ts.isIdentifier(presented) && /^[A-Z]/.test(presented.text) ? presented.text : undefined;
    const listas = [...props.keys()].filter((name) => OVERLAY_BUTTON_LIST.test(name));
    const inputs = props.get('inputs');
    // Em alerta, só campos de escolha são gestos; campos de texto não.
    const choice = (item: ts.ObjectLiteralExpression) => item.properties.some((property) =>
      ts.isPropertyAssignment(property) && property.name.getText() === 'type' && /radio|checkbox/.test(property.initializer.getText()));
    const botoes = listas.length || inputs
      ? [...listas.flatMap((name) => this.overlayButtonTexts(props.get(name)!)), ...(inputs ? this.overlayButtonTexts(inputs, choice) : [])]
      : known && !props.has('component') && ts.isObjectLiteralExpression(this.localValue(first)) ? [] : undefined;
    return {
      ...(titulo ? { titulo } : {}), ...(known && !title ? { semTitulo: true } : {}),
      ...(botoes ? { botoes, listas } : {}), ...(componente ? { componente } : {}),
      ...(known ? { props: new Map([...props].map(([name, item]) => {
        const value = this.localValue(item);
        return [name, ts.isStringLiteralLike(value) ? value.text : value.kind !== ts.SyntaxKind.FalseKeyword] as const;
      })) } : {}),
    };
  }

  /** Método (ou propriedade com função) que contém o nó. */
  private methodOf(node: ts.Node): ts.SignatureDeclaration | undefined {
    for (let current = node.parent; current; current = current.parent) {
      if (ts.isMethodDeclaration(current) || ts.isConstructorDeclaration(current) || ts.isAccessor(current)) return current;
      if ((ts.isArrowFunction(current) || ts.isFunctionExpression(current)) && ts.isPropertyDeclaration(current.parent)) return current;
    }
    return undefined;
  }

  /**
   * Cada caminho de chamada até a abertura, com os argumentos de toda a cadeia. Parte de um componente; quem o template
   * chama ou nenhum código chama permanece sem argumentos comprovados.
   */
  private callContexts(
    key: string, method: string, signature: ts.SignatureDeclaration, callsByTarget: ReadonlyMap<string, readonly MethodCall[]>,
    componentOf: (key: string) => ComponentInfo | undefined, path: ReadonlySet<string>,
  ): OverlayCallContext[] {
    const contexts: OverlayCallContext[] = [];
    for (const call of callsByTarget.get(`${key}\0${method}`) ?? []) {
      const spreadAt = call.node.arguments.findIndex((argument) => ts.isSpreadElement(argument));
      const bindings = new Map<ts.ParameterDeclaration, ts.Expression | undefined>();
      signature.parameters.forEach((parameter, index) => {
        if (spreadAt < 0 || index < spreadAt) bindings.set(parameter, call.node.arguments[index]);
      });
      const callerKey = `${call.ownerKey}\0${call.method}`;
      const caller = componentOf(call.ownerKey);
      const outer = call.signature?.parameters.length && !path.has(callerKey) && path.size < OVERLAY_CALL_DEPTH
        ? this.callContexts(call.ownerKey, call.method, call.signature, callsByTarget, componentOf, new Set([...path, callerKey])) : [];
      for (const context of outer) contexts.push({ ...context, bindings: new Map([...context.bindings, ...bindings]) });
      if (caller && (!outer.length || caller.def.template.includes(`${call.method}(`))) contexts.push({ ownerKey: call.ownerKey, method: call.method, bindings });
    }
    return contexts;
  }

  /** O que cada chamada comprova sobre as aberturas feitas em métodos com parâmetros. */
  private overlayVariants(
    pending: readonly PendingOverlay[], calls: readonly MethodCall[], components: readonly ComponentInfo[], services: ReadonlyMap<string, ServiceInfo>,
  ): ReadonlyMap<string, readonly OverlayVariant[]> {
    const byKey = new Map<string, ComponentInfo | ServiceInfo>([...components.map((item) => [item.key, item] as const), ...services]);
    const componentOf = (key: string): ComponentInfo | undefined => {
      const owner = byKey.get(key);
      return owner && 'def' in owner ? owner : undefined;
    };
    const chain = (key: string | undefined): string[] => {
      const keys: string[] = [];
      for (let current = key; current && byKey.has(current) && !keys.includes(current); current = byKey.get(current)!.baseClass) keys.push(current);
      return keys;
    };
    const callsByTarget = new Map<string, MethodCall[]>();
    for (const call of calls) {
      const target = call.receiver === 'this' ? call.ownerKey : chain(call.ownerKey).flatMap((key) => {
        const owner = byKey.get(key)!;
        const dependency = ('def' in owner ? owner.serviceDependencies : owner.dependencies).get(call.receiver);
        return dependency ? [dependency] : [];
      })[0];
      for (const key of chain(target)) {
        const group = callsByTarget.get(`${key}\0${call.callee}`) ?? [];
        group.push(call);
        callsByTarget.set(`${key}\0${call.callee}`, group);
      }
    }
    const variants = new Map<string, OverlayVariant[]>();
    for (const item of pending) {
      const self = componentOf(item.ownerKey);
      const contexts = this.callContexts(item.ownerKey, item.method, item.signature, callsByTarget, componentOf, new Set([`${item.ownerKey}\0${item.method}`]));
      if (self?.def.template.includes(`${item.method}(`)) contexts.push({ ownerKey: item.ownerKey, method: item.method, bindings: new Map() });
      variants.set(item.componentKey, contexts.map((context) => {
        this.bindings = new Map(context.bindings);
        try {
          return { ownerKey: context.ownerKey, method: context.method, ...this.overlayDeclaration(item.node.arguments[0]!, item.node.arguments[1]) };
        } finally {
          this.bindings = new Map();
        }
      }));
    }
    return variants;
  }

  private componentReferencesIn(
    node: ts.Node,
    file: string,
    moduleSpecifier: string | undefined,
    sourceFiles: ReadonlyMap<string, ts.SourceFile>,
    recordsByName: ReadonlyMap<string, readonly ClassRecord[]>,
    recordsByFile: ReadonlyMap<string, ReadonlyMap<string, ClassRecord>>,
  ): Set<string> {
    const result = new Set<string>();
    const visit = (current: ts.Node): void => {
      if (ts.isIdentifier(current)) {
        const reference = this.dynamicComponentReference(current)
          ?? { file, className: current.text, ...(moduleSpecifier ? { moduleSpecifier } : {}) };
        const record = this.resolveClass(reference, 'component', sourceFiles, recordsByName, recordsByFile);
        if (record) result.add(record.key);
      }
      ts.forEachChild(current, visit);
    };
    visit(node);
    return result;
  }

  /** Resolve aliases locais de `const { Modal: View } = await import('./modal')`. */
  private dynamicComponentReference(identifier: ts.Identifier): ClassReference | null {
    for (let scope: ts.Node | undefined = identifier.parent; scope; scope = scope.parent) {
      if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
      for (const statement of scope.statements) {
        if (!ts.isVariableStatement(statement) || statement.getStart() > identifier.getStart()) continue;
        for (const declaration of statement.declarationList.declarations) {
          if (!ts.isObjectBindingPattern(declaration.name) || !declaration.initializer) continue;
          const initializer = ts.isAwaitExpression(declaration.initializer)
            ? declaration.initializer.expression : declaration.initializer;
          if (!ts.isCallExpression(initializer) || initializer.expression.kind !== ts.SyntaxKind.ImportKeyword) continue;
          const specifier = initializer.arguments[0];
          if (!specifier || !ts.isStringLiteralLike(specifier)) continue;
          const binding = declaration.name.elements.find((item) => ts.isIdentifier(item.name) && item.name.text === identifier.text);
          if (!binding || binding.dotDotDotToken) continue;
          const imported = binding.propertyName ?? binding.name;
          if (ts.isIdentifier(imported) || ts.isStringLiteralLike(imported)) {
            return { file: identifier.getSourceFile().fileName, className: imported.text, moduleSpecifier: specifier.text };
          }
        }
      }
    }
    return null;
  }

  buildProjectIndex(scanRoot: string, sources?: ReadonlyMap<string, string>): ProjectIndex {
    const sourceFiles = new Map<string, ts.SourceFile>();
    for (const file of this.listTsFiles(scanRoot)) {
      const absolute = path.resolve(file);
      sourceFiles.set(absolute, ts.createSourceFile(absolute, sources?.get(absolute) ?? fs.readFileSync(file, 'utf-8'), ts.ScriptTarget.Latest, true));
    }

    const records: ClassRecord[] = [];
    for (const [file, source] of sourceFiles) {
      const collect = (node: ts.Node): void => {
        if (ts.isClassDeclaration(node) && node.name) {
          const componentMeta = this.decorator(node, 'Component')?.arguments[0];
          const isComponent = componentMeta && ts.isObjectLiteralExpression(componentMeta) && !TEST_DOUBLE_CLASS_PATTERN.test(node.name.text);
          const isService = !this.decorator(node, 'Component') && !this.decorator(node, 'NgModule');
          if (isComponent || isService) {
            records.push({
              key: this.classKey(file, node.name.text),
              file,
              declaration: node,
              className: node.name.text,
              kind: isComponent ? 'component' : 'service',
            });
          }
        }
        ts.forEachChild(node, collect);
      };
      collect(source);
    }

    const recordsByName = new Map<string, ClassRecord[]>();
    const recordsByFile = new Map<string, Map<string, ClassRecord>>();
    for (const record of records) {
      const sameName = recordsByName.get(record.className) ?? [];
      sameName.push(record);
      recordsByName.set(record.className, sameName);
      const sameFile = recordsByFile.get(record.file) ?? new Map<string, ClassRecord>();
      sameFile.set(record.className, record);
      recordsByFile.set(record.file, sameFile);
    }

    const componentRaw = new Map<string, { readonly info: ComponentInfo; readonly injections: ReadonlyMap<string, string> }>();
    const baseClass = (record: ClassRecord): string | undefined => {
      const expression = record.declaration.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression;
      if (!expression || !ts.isIdentifier(expression)) return undefined;
      const reference = { file: record.file, className: expression.text };
      return (this.resolveClass(reference, 'service', sourceFiles, recordsByName, recordsByFile)
        ?? this.resolveClass(reference, 'component', sourceFiles, recordsByName, recordsByFile))?.key;
    };
    const serviceRaw = new Map<string, { readonly record: ClassRecord; readonly methods: ReadonlyMap<string, string>; readonly injections: ReadonlyMap<string, string> }>();
    const directives: ComponentDef[] = [];
    for (const record of records) {
      const declaration = record.declaration;
      const base = baseClass(record);
      if (record.kind === 'service') {
        const directiveMeta = this.decorator(declaration, 'Directive')?.arguments[0];
        if (directiveMeta && ts.isObjectLiteralExpression(directiveMeta)) {
          const selector = directiveMeta.properties.find((item): item is ts.PropertyAssignment => ts.isPropertyAssignment(item) && item.name.getText() === 'selector');
          const attributes = this.componentCatalogBuilder.attributeSelectors(this.literal(selector?.initializer) ?? '');
          if (attributes.length) directives.push({ ...this.componentDef(declaration, directiveMeta, ''), selectors: [], attributes });
        }
        serviceRaw.set(record.key, {
          record,
          methods: this.classMethods(declaration),
          injections: this.injectionTypes(declaration),
        });
        continue;
      }

      const meta = this.decorator(declaration, 'Component')?.arguments[0];
      if (!meta || !ts.isObjectLiteralExpression(meta)) continue;
      const source = sourceFiles.get(record.file)!;
      const prop = (key: string) => meta.properties.find((item): item is ts.PropertyAssignment => ts.isPropertyAssignment(item) && item.name.getText() === key);
      const url = this.literal(prop('templateUrl')?.initializer);
      const templateFile = url ? path.resolve(path.dirname(record.file), url) : null;
      const templateProperty = prop('template');
      let inline: InlineTemplate | null = null;
      if (templateProperty && ts.isStringLiteralLike(templateProperty.initializer)) {
        const literal = templateProperty.initializer;
        inline = {
          start: literal.getStart() + 1,
          end: literal.getEnd() - 1,
          quote: source.text[literal.getStart()] as InlineTemplate['quote'],
          line: source.getLineAndCharacterOfPosition(literal.getStart()).line + 1,
        };
      }
      const template = templateFile && fs.existsSync(templateFile) ? fs.readFileSync(templateFile, 'utf-8') : inline ? source.text.slice(inline.start, inline.end) : '';
      componentRaw.set(record.key, {
        info: {
          key: record.key,
          ...(base ? { baseClass: base } : {}),
          className: record.className,
          tsFile: record.file,
          templateFile,
          inlineTemplate: templateProperty !== undefined,
          inline,
          def: this.componentDef(declaration, meta, template),
          classText: declaration.getText(),
          serviceDependencies: new Map(),
          methods: this.classMethods(declaration),
          initializers: this.initializers(declaration),
          methodComponents: new Map(declaration.members.flatMap((member) => {
            const name = ts.isConstructorDeclaration(member) ? 'constructor'
              : member.name && ts.isIdentifier(member.name) ? member.name.text : null;
            if (!name) return [];
            return [[name, this.componentReferencesIn(member, record.file, undefined, sourceFiles, recordsByName, recordsByFile)] as const];
          })),
          referencedComponents: new Set(),
        },
        injections: this.injectionTypes(declaration),
      });
    }

    const resolveService = (file: string, className: string): ClassRecord | null =>
      this.resolveClass({ file, className }, 'service', sourceFiles, recordsByName, recordsByFile);
    const components: ComponentInfo[] = [...componentRaw.values()].map(({ info, injections }) => ({
      ...info,
      serviceDependencies: new Map([...injections].flatMap(([property, className]) => {
        const service = resolveService(info.tsFile, className);
        return service ? [[property, service.key] as const] : [];
      })),
      referencedComponents: new Set([...this.componentReferencesIn(
        recordsByFile.get(info.tsFile)!.get(info.className)!.declaration,
        info.tsFile,
        undefined,
        sourceFiles,
        recordsByName,
        recordsByFile,
      )].filter((key) => key !== info.key)),
    }));
    const services = new Map<string, ServiceInfo>();
    for (const [key, { record, methods, injections }] of serviceRaw) {
      const base = baseClass(record);
      const dependencies = new Map<string, string>();
      for (const [property, className] of injections) {
        const service = resolveService(record.file, className);
        if (service && service.key !== key) dependencies.set(property, service.key);
      }
      services.set(key, { key, className: record.className, tsFile: record.file, text: record.declaration.getText(), methods, dependencies,
        ...(base ? { baseClass: base } : {}),
        initializers: this.initializers(record.declaration), openedComponents: new Map() });
    }

    const routedComponents = new Set<string>();
    const shellComponents = new Set<string>();
    const ambiguousRoutes: { file: string; className: string; line: number }[] = [];
    const opens = new Map<string, Set<string>>();
    const rawServiceOpens = new Map<string, Map<string, Set<string>>>();
    const overlayComponents = new Map<string, string>();
    const overlaySites: OverlaySite[] = [];
    const pendingOverlays: PendingOverlay[] = [];
    const methodCalls: MethodCall[] = [];
    this.collectStatics(sourceFiles);
    const surfaces: SurfaceDeclaration[] = [];
    const surfaceErrors: { file: string; line: number; message: string }[] = [];
    let providerCalls = 0;
    for (const [file, source] of sourceFiles) {
      const surfaceFactories = surfaceFactoryNames(source);
      const resolveComponent = (className: string, moduleSpecifier?: string): ClassRecord | null =>
        this.resolveClass({ file, className, ...(moduleSpecifier ? { moduleSpecifier } : {}) }, 'component', sourceFiles, recordsByName, recordsByFile);
      const addRoute = (className: string, at: ts.Node, moduleSpecifier?: string, shell = false): void => {
        const target = resolveComponent(className, moduleSpecifier);
        if (target) {
          routedComponents.add(target.key);
          if (shell) shellComponents.add(target.key);
          return;
        }
        const candidates = (recordsByName.get(className) ?? []).filter((record) => record.kind === 'component');
        if (candidates.length < 2) return;
        const line = source.getLineAndCharacterOfPosition(at.getStart()).line + 1;
        if (!ambiguousRoutes.some((route) => route.file === file && route.className === className && route.line === line)) {
          ambiguousRoutes.push({ file, className, line });
        }
      };
      const visit = (node: ts.Node, owner: ClassRecord | null, methodName: string | null): void => {
        if (owner && methodName && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
          const target = node.expression.expression;
          const receiver = target.kind === ts.SyntaxKind.ThisKeyword ? 'this'
            : ts.isPropertyAccessExpression(target) && target.expression.kind === ts.SyntaxKind.ThisKeyword ? target.name.text : null;
          if (receiver) methodCalls.push({ ownerKey: owner.key, method: methodName, receiver, callee: node.expression.name.text, node, signature: this.methodOf(node) });
        }
        if (ts.isClassDeclaration(node) && node.name) {
          owner = recordsByFile.get(file)?.get(node.name.text) ?? null;
          methodName = null;
        } else if ((ts.isMethodDeclaration(node) || ts.isGetAccessor(node) || ts.isPropertyDeclaration(node)) && node.name && ts.isIdentifier(node.name)) {
          methodName = node.name.text;
        }

        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'provideAutoTracking') {
          const arg = node.arguments[0];
          if (arg && ts.isPropertyAccessExpression(arg) && arg.name.text === 'runtime') providerCalls++;
        }

        if (ts.isObjectLiteralExpression(node)) {
          const properties = node.properties.filter(ts.isPropertyAssignment);
          const property = (name: string) => properties.find((item) => item.name.getText() === name)?.initializer;
          const component = property('component');
          const loadComponent = property('loadComponent');
          const isRoute = properties.some((item) => item.name.getText() === 'path') && (component !== undefined || loadComponent !== undefined);
          if (isRoute) {
            const children = property('children');
            // Com filho de caminho vazio a navegação sempre desce: o runtime emite o screen_view do filho, nunca o da casca.
            const shell = !!children && ts.isArrayLiteralExpression(children) && children.elements.some((child) => {
              if (!ts.isObjectLiteralExpression(child)) return false;
              const fields = child.properties.filter(ts.isPropertyAssignment);
              const isEmptyPath = fields.some((field) => field.name.getText() === 'path' && ts.isStringLiteralLike(field.initializer) && field.initializer.text === '');
              return isEmptyPath && fields.some((field) => ['redirectTo', 'component', 'loadComponent'].includes(field.name.getText()));
            });
            if (component && ts.isIdentifier(component)) {
              addRoute(component.text, component, undefined, shell);
            }
            if (loadComponent) {
              const moduleSpecifier = this.dynamicImportSpecifier(loadComponent);
              for (const className of this.propertyNames(loadComponent)) {
                addRoute(className, loadComponent, moduleSpecifier ?? undefined, shell);
              }
            }
          } else if (component && ts.isIdentifier(component) && owner) {
            const target = resolveComponent(component.text);
            if (target && owner.kind === 'component') {
              const opened = opens.get(owner.key) ?? new Set<string>();
              opened.add(target.key);
              opens.set(owner.key, opened);
            }
            if (target && owner.kind === 'service' && methodName) this.addServiceOpen(rawServiceOpens, owner.key, methodName, target.key);
          }
        }

        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && surfaceFactories.has(node.expression.text)) {
          try {
            const parsed = readSurfaceDeclaration(node, source);
            if (!owner || !methodName) throw new Error('declare a superfície no método que a abre para provar sua origem');
            const declaration = { ...parsed, ownerKey: owner.key, method: methodName };
            surfaces.push(declaration);
            components.push({ key: declaration.componentKey, className: declaration.definition.id,
              tsFile: file, templateFile: null, inlineTemplate: false, inline: null,
              def: { selectors: [], source: 'projeto', outputs: new Map(), inputs: new Set(), template: '', methods: new Map(), hostListeners: [] },
              classText: '', serviceDependencies: new Map(), methods: new Map(), referencedComponents: new Set() });
            if (owner.kind === 'service') this.addServiceOpen(rawServiceOpens, owner.key, methodName, declaration.componentKey);
            else {
              const opened = opens.get(owner.key) ?? new Set<string>();
              opened.add(declaration.componentKey);
              opens.set(owner.key, opened);
            }
          } catch (error) {
            surfaceErrors.push({ file, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, message: String(error) });
          }
        }

        // `modalController.create({ component: X })`, `dialog.open(X)`, `popoverCtrl.create(...)`, `bottomSheet.open(X)`
        // ou um service do projeto com o mesmo papel: o componente passado é apresentado como overlay.
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
          const receiver = node.expression.expression;
          const name = ts.isPropertyAccessExpression(receiver) ? receiver.name.text : ts.isIdentifier(receiver) ? receiver.text : '';
          const kind = OVERLAY_API.exec(name)?.[1]?.toLowerCase();
          if (kind) {
            for (const argument of node.arguments) {
              for (const target of this.componentReferencesIn(argument, file, undefined, sourceFiles, recordsByName, recordsByFile)) {
                if (!overlayComponents.has(target)) overlayComponents.set(target, kind === 'popover' ? 'popover' : 'modal');
              }
            }
          }
        }

        if (owner && methodName && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
          && OVERLAY_OPEN_METHOD.test(node.expression.name.text) && node.arguments.length) {
          const receiver = node.expression.expression;
          const name = ts.isPropertyAccessExpression(receiver) ? receiver.name.text : ts.isIdentifier(receiver) ? receiver.text : '';
          const opensProjectComponent = node.arguments.some((argument) =>
            this.componentReferencesIn(argument, file, undefined, sourceFiles, recordsByName, recordsByFile).size > 0);
          // Service de overlay (`modalDinamicoService.abrir({ titulo })`) só abre aqui quando a própria chamada declara o título
          // e o método do service não embrulha um controller do projeto: esse já é contado lá dentro, com as variantes.
          const service = /service/i.test(name);
          const wrapped = service && this.serviceWrapsOverlayController(
            (components.find((item) => item.key === owner!.key)?.serviceDependencies ?? services.get(owner.key)?.dependencies)?.get(name),
            node.expression.name.text, recordsByFile, services);
          if (OVERLAY_CONTROLLER.test(name) && !opensProjectComponent && (service || OVERLAY_CONTROLLER_METHOD.test(node.expression.name.text))
            && (!service || !wrapped && !!this.overlayDeclaration(node.arguments[0]!, node.arguments[1]).titulo)) {
            const componentKey = `overlay-site\0${file}\0${node.getStart()}`;
            const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
            overlaySites.push({ componentKey, file, line, ...(owner.kind === 'service' ? { abertura: { ownerKey: owner.key, method: methodName } } : {}), origem: `${name}.${node.expression.name.text}() em ${owner.className}.${methodName}`,
              elemento: /alert/i.test(name) ? 'alerta' : /action.?sheet/i.test(name) ? 'menu-de-opcoes' : /popover/i.test(name) ? 'popover' : 'modal',
              ...this.overlayDeclaration(node.arguments[0]!, node.arguments[1]), ...(service ? { servico: true } : {}) });
            const signature = this.methodOf(node);
            if (signature?.parameters.length) pendingOverlays.push({ componentKey, ownerKey: owner.key, method: methodName, signature, node });
            components.push({ key: componentKey, className: `${owner.className}-${methodName}`, tsFile: file, templateFile: null, inlineTemplate: false, inline: null,
              def: { selectors: [], source: 'projeto', outputs: new Map(), inputs: new Set(), template: '', methods: new Map(), hostListeners: [] },
              classText: '', serviceDependencies: new Map(), methods: new Map(), referencedComponents: new Set() });
            if (owner.kind === 'service') this.addServiceOpen(rawServiceOpens, owner.key, methodName, componentKey);
            else (components.find((item) => item.key === owner!.key)?.methodComponents?.get(methodName) as Set<string> | undefined)?.add(componentKey);
          }
        }

        if (owner?.kind === 'service' && methodName && (ts.isNewExpression(node) || ts.isCallExpression(node))) {
          const references = node.arguments?.flatMap((argument) => [...this.componentReferencesIn(argument, file, undefined, sourceFiles, recordsByName, recordsByFile)]) ?? [];
          for (const target of references) this.addServiceOpen(rawServiceOpens, owner.key, methodName, target);
        }

        ts.forEachChild(node, (child) => visit(child, owner, methodName));
      };
      visit(source, null, null);
    }

    for (const [serviceKey, service] of services) {
      const openedComponents = rawServiceOpens.get(serviceKey) ?? new Map<string, Set<string>>();
      services.set(serviceKey, { ...service, openedComponents });
    }
    const actionImports = new Map([...sourceFiles].map(([file, source]) => [file, this.actionImports(source, sourceFiles)]));
    const trackingFiles = [...sourceFiles].filter(([, source]) => source.statements.some((node) =>
      ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)
      && node.moduleSpecifier.text === 'auto-tracking-angular')).map(([file]) => file);
    const dynamicMethodValues = new Map<string, Set<string>>();
    const eagerServices = new Set<string>();
    for (const [file, source] of sourceFiles) {
      const values = (name: string, expression: ts.Expression): void => {
        if (!ts.isStringLiteralLike(expression)) return;
        const current = dynamicMethodValues.get(name) ?? new Set<string>();
        current.add(expression.text); dynamicMethodValues.set(name, current);
      };
      const eager = (node: ts.Node): void => {
        if (ts.isIdentifier(node)) {
          const service = resolveService(file, node.text);
          if (service) eagerServices.add(service.key);
        }
        ts.forEachChild(node, eager);
      };
      const inspect = (node: ts.Node): void => {
        if (ts.isPropertyAssignment(node) && !ts.isComputedPropertyName(node.name)) {
          const name = ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name) ? node.name.text : '';
          values(name, node.initializer);
          if (name === 'providers') eager(node.initializer);
        }
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
          values(node.name.text, node.initializer);
          if (node.name.text === 'providers') eager(node.initializer);
        }
        if (ts.isCallExpression(node) && /^(?:provideEffects|EffectsModule\.(?:forRoot|forFeature))$/.test(node.expression.getText(source))) {
          for (const argument of node.arguments) eager(argument);
        }
        ts.forEachChild(node, inspect);
      };
      inspect(source);
    }
    const variants = this.overlayVariants(pendingOverlays, methodCalls, components, services);
    overlaySites.splice(0, overlaySites.length, ...overlaySites.map((site) => variants.get(site.componentKey)?.length ? { ...site, variantes: variants.get(site.componentKey)! } : site));
    // Componente que só embrulha o outlet não mostra nada: quem a pessoa vê é a tela filha.
    for (const component of components) {
      const html = component.def.template.replace(/<!--[\s\S]*?-->/g, '');
      const tags = [...html.matchAll(START_TAG)].map((tag) => tag[1]!.toLowerCase());
      const text = html.replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, '').trim();
      if (routedComponents.has(component.key) && !text && tags.some((tag) => OUTLET_TAGS.has(tag)) && tags.every((tag) => OUTLET_TAGS.has(tag) || WRAPPER_TAGS.has(tag))) shellComponents.add(component.key);
    }
    const declaration = (key: string): ts.ClassDeclaration | undefined => {
      const separator = key.lastIndexOf('#');
      return recordsByFile.get(key.slice(0, separator))?.get(key.slice(separator + 1))?.declaration;
    };
    this.templateContext = { components, declaration, external: new Set([...routedComponents, ...overlayComponents.keys()]),
      createdByCode: (className) => [...sourceFiles.values()].some((source) => source.text.includes(`createComponent(${className}`)) };
    const displayTexts = (key: string, expression: string): readonly string[] | null => {
      const owner = declaration(key);
      return owner ? this.templateTexts(owner, expression) : null;
    };
    const routeTree = new RouteTreeBuilder().build({
      sourceFiles,
      routerMajor: this.installedMajor(scanRoot, '@angular/router'),
      resolveModuleFile: (fromFile, specifier) => this.resolveModuleFile(fromFile, specifier, sourceFiles),
      componentsOf: (file, route) => route.properties.filter(ts.isPropertyAssignment).flatMap((property) => {
        const name = property.name.getText();
        const references = name === 'component' && ts.isIdentifier(property.initializer)
          ? [{ className: property.initializer.text }]
          : name === 'loadComponent' ? this.propertyNames(property.initializer).map((className) => ({ className,
            ...(this.dynamicImportSpecifier(property.initializer) ? { moduleSpecifier: this.dynamicImportSpecifier(property.initializer)! } : {}) }))
            : [];
        return references.flatMap((reference) => {
          const target = this.resolveClass({ file, ...reference }, 'component', sourceFiles, recordsByName, recordsByFile);
          return target && routedComponents.has(target.key) ? [target.key] : [];
        });
      }),
    });
    return { components, directives, routedComponents, shellComponents, routeChains: routeTree.chains, routeInputBinding: routeTree.inputBinding, unresolvedRoutes: routeTree.unresolved, displayTexts, ambiguousRoutes, opens, services, actionImports, providerCalls, surfaces, surfaceErrors, trackingFiles, overlayComponents, overlaySites,
      dynamicMethodValues, eagerServices };
  }

  private addServiceOpen(
    opens: Map<string, Map<string, Set<string>>>,
    serviceKey: string,
    method: string,
    componentKey: string,
  ): void {
    const methods = opens.get(serviceKey) ?? new Map<string, Set<string>>();
    const components = methods.get(method) ?? new Set<string>();
    components.add(componentKey);
    methods.set(method, components);
    opens.set(serviceKey, methods);
  }

  private dynamicImportSpecifier(node: ts.Node): string | null {
    let specifier: string | null = null;
    const visit = (current: ts.Node): void => {
      if (ts.isCallExpression(current) && current.expression.kind === ts.SyntaxKind.ImportKeyword) {
        specifier = this.literal(current.arguments[0]);
      }
      ts.forEachChild(current, visit);
    };
    visit(node);
    return specifier;
  }

  private propertyNames(node: ts.Node): string[] {
    const names = new Set<string>();
    const visit = (current: ts.Node): void => {
      if (ts.isPropertyAccessExpression(current) && (/^[A-Z]/.test(current.name.text) || current.name.text === 'default')) names.add(current.name.text);
      ts.forEachChild(current, visit);
    };
    visit(node);
    return [...names];
  }
}

const projectIndexer = new AngularProjectIndexer();
export const listTsFiles = (dir: string): string[] => projectIndexer.listTsFiles(dir);
export const buildProjectIndex = (scanRoot: string): ProjectIndex => projectIndexer.buildProjectIndex(scanRoot);
