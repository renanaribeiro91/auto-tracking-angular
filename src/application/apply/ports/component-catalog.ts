/** Metadados descobertos pelo adapter Angular e consumidos pelo caso de uso de marcação. */
export interface ComponentDef {
  readonly selectors: readonly string[];
  /** `projeto` ou nome do pacote npm */
  readonly source: string;
  /** nome público do output → propriedade da classe */
  readonly outputs: ReadonlyMap<string, string>;
  readonly inputs: ReadonlySet<string>;
  readonly template: string;
  /** nome do método → texto do corpo */
  readonly methods: ReadonlyMap<string, string>;
  /** listeners no próprio host (@HostListener / host: { '(click)': ... }) */
  readonly hostListeners: readonly { readonly event: string; readonly expr: string }[];
  /** Classe do componente de biblioteca. */
  readonly className?: string;
  /** Propriedades iniciadas com valor verdadeiro na classe. */
  readonly truthyInputs?: ReadonlySet<string>;
  /** Diretiva de atributo: nomes de atributo do seletor (`[bscSwipe]` → `bscswipe`), em minúsculas. */
  readonly attributes?: readonly string[];
  /** Web component publicado (Stencil): o host é o próprio elemento customizado, sem template Angular. */
  readonly customElement?: boolean;
  /** Prop booleana publicada que exibe o botão de fechar do próprio componente (`displayButtonClose`) e seu padrão. */
  readonly closeControl?: { readonly name: string; readonly attr: string; readonly byDefault: boolean };
}

/** Catálogo de componentes disponível durante a marcação. */
export interface ComponentCatalog {
  get(tag: string, output?: string): ComponentDef | undefined;
  ofClass?(className: string): ComponentDef | undefined;
  /** Diretiva de atributo presente no elemento que declara o output. */
  directive?(attributes: readonly string[], output: string): ComponentDef | undefined;
}

/** Gesto DOM observável pelo runtime; `:host` representa o próprio componente. */
export interface OutputTrigger {
  readonly event: ObservableEvent;
  readonly selector: string;
  /** O próprio template do projeto recebe a marcação deste gesto. */
  readonly coveredByChild?: boolean;
  /** Overlay que recebe conteúdo projetado de um componente host. */
  readonly portal?: 'ion-modal';
}

/** Evento DOM publicado pelo componente Angular/Ionic. */
export type ObservableEvent = string;
