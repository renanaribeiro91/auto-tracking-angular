/** @jest-environment jsdom */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TrackingPipelineFactory } from '../../src/cli/tracking-pipeline-composition.js';
import { AutoTrackingSurfaces, installDomTracker } from '../../src/adapters/runtime/dom-tracker.js';
import { encodeTrackingToken } from '../../src/domain/contract/tracking-token-encoder.js';
import { decodeTrackingToken } from '../../src/domain/contract/tracking-token.js';
import { examplePreset } from '../fixtures/preset/index.js';
import type { TrackingEvent } from '../../src/config.js';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Web component de overlay (Stencil): diálogo no shadow DOM, título e conteúdo no light DOM. */
const DS_MODAL_SHADOW = '<div role="dialog" aria-modal="true"><slot></slot>'
  + '<div class="modal-header"><button class="button-close" aria-label="Fechar modal"><ds-icon aria-hidden="true"></ds-icon></button></div></div>';

describe('overlay de web component (design system) no runtime', () => {
  const start = (sent: TrackingEvent[]) => installDomTracker(document, { owner: 'fed', mode: 'ref', product: 'saude', schema: examplePreset.schema,
    surfaces: new AutoTrackingSurfaces('fed', () => ({ funcionalidade: 'buscar', tela: 'favoritos' })),
    resolveEnvironment: async () => 'app-x', send: (event) => { sent.push(event); }, warn: () => {} });

  it('apresentação do host emite uma visualizacao por apresentação; o fechar do próprio componente sai com o título, nunca "icon"', async () => {
    document.body.innerHTML = '<ds-modal><div><ds-icon></ds-icon><h4>Remover favorito</h4></div><p>Deseja remover?</p></ds-modal>';
    const modal = document.querySelector('ds-modal')!;
    modal.attachShadow({ mode: 'open' }).innerHTML = DS_MODAL_SHADOW;
    const sent: TrackingEvent[] = [];
    const stop = start(sent);
    try {
      // O tracker passa a ouvir o ciclo de vida derivado do nome do host ao descobri-lo.
      modal.dispatchEvent(new CustomEvent('dsModalDidPresent', { bubbles: true, composed: true }));
      modal.dispatchEvent(new CustomEvent('dsModalDidPresent', { bubbles: true, composed: true }));
      // O fechar do design system fica no shadow DOM e é reconhecido pelo nome acessível; o ícone dentro dele não nomeia nada.
      modal.shadowRoot!.querySelector('ds-icon')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      // Outro controle interno sem contrato (sem nome de fechar) não sai.
      modal.shadowRoot!.querySelector('.modal-header')!.insertAdjacentHTML('beforeend', '<button aria-label="Expandir">+</button>');
      modal.shadowRoot!.querySelector('[aria-label="Expandir"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      await flush();
      // Reapresentar o mesmo host conta de novo.
      modal.dispatchEvent(new CustomEvent('dsModalDidPresent', { bubbles: true, composed: true }));
      await flush();
      expect(sent.map((event) => [event.name, event.params['elemento'], event.params['rotulo']])).toEqual([
        ['visualizacao', 'modal', 'remover-favorito'], ['click', 'modal', 'fechar-remover-favorito'], ['visualizacao', 'modal', 'remover-favorito']]);
    } finally { stop(); }
  });

  it('ion-modal com diálogo no shadow DOM usa o título do host no clique (o mesmo da planilha)', async () => {
    document.body.innerHTML = '<ion-modal><h2>Atenção</h2><button>OK</button></ion-modal>';
    document.querySelector('ion-modal')!.attachShadow({ mode: 'open' }).innerHTML = '<div role="dialog" aria-modal="true"><slot></slot></div>';
    const sent: TrackingEvent[] = [];
    const stop = start(sent);
    try {
      document.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      await flush();
      expect(sent.map((event) => event.params['rotulo'])).toEqual(['ok-atencao']);
    } finally { stop(); }
  });

  it('cabeçalho de design system no light DOM nomeia o overlay sem contrato', async () => {
    document.body.innerHTML = '<ds-modal><ds-header>Novidades no App!</ds-header></ds-modal>';
    const modal = document.querySelector('ds-modal')!;
    modal.attachShadow({ mode: 'open' }).innerHTML = DS_MODAL_SHADOW;
    const sent: TrackingEvent[] = [];
    const stop = start(sent);
    try {
      modal.dispatchEvent(new CustomEvent('dsModalDidPresent', { bubbles: true, composed: true }));
      await flush();
      expect(sent.map((event) => event.params['rotulo'])).toEqual(['novidades-no-app']);
    } finally { stop(); }
  });

  it('overlay de opções de um select do design system não gera visualização nem clique próprio', async () => {
    document.body.innerHTML = '<ds-modal><ds-select-modal class="select-modal"><ds-radio role="radio">2024</ds-radio></ds-select-modal></ds-modal>';
    const modal = document.querySelector('ds-modal')!;
    modal.attachShadow({ mode: 'open' }).innerHTML = DS_MODAL_SHADOW;
    const sent: TrackingEvent[] = [];
    const stop = start(sent);
    try {
      modal.dispatchEvent(new CustomEvent('dsModalDidPresent', { bubbles: true, composed: true }));
      document.querySelector('ds-radio')!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      await flush();
      expect(sent).toEqual([]);
    } finally { stop(); }
  });

  it('mudança em grupo de opções do design system envia o rótulo do contrato e só a opção escolhida', async () => {
    const ref = encodeTrackingToken({ owner: 'fed', funcionalidade: 'buscar', tela: 'favoritos',
      outputs: [{ id: 'buscar-favoritos-escolher-categoria', event: 'dsChange', selector: ':host', label: 'escolher-categoria', output: 'dsChange', elemento: 'botao' }] });
    document.body.innerHTML = `<ds-radio-group data-at-ref="${ref}"><ds-radio role="radio">Sem categoria</ds-radio><ds-radio role="radio">Teste</ds-radio></ds-radio-group>`;
    const radios = document.querySelectorAll('ds-radio');
    Object.assign(radios[0]!, { value: '0' });
    Object.assign(radios[1]!, { value: '7' });
    const sent: TrackingEvent[] = [];
    const stop = start(sent);
    try {
      document.querySelector('ds-radio-group')!.dispatchEvent(new CustomEvent('dsChange', { bubbles: true, composed: true, detail: { value: '7' } }));
      await flush();
      expect(sent.map((event) => [event.params['rotulo'], event.params['opcao_selecionada_1']])).toEqual([['escolher-categoria', 'teste']]);
    } finally { stop(); }
  });
});

describe('overlay e grupo de opções de design system no CLI: planilha igual ao runtime', () => {
  let root: string;
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  const run = () => new TrackingPipelineFactory().create().runPipeline(root, path.join(root, 'auto-tracking.config.ts'));
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'at-ds-overlay-'));
    write('angular.json', JSON.stringify({ projects: { app: { sourceRoot: 'src' } } }));
    write('tsconfig.app.json', '{}');
    write('package.json', '{"dependencies":{"ds-core":"1.0.0"}}');
    write('node_modules/ds-core/package.json', '{"name":"ds-core"}');
    write('node_modules/ds-core/dist/docs.json', JSON.stringify({ components: [
      { tag: 'ds-modal', events: [{ event: 'dsModalDidPresent', bubbles: true, composed: true }, { event: 'didDismiss', bubbles: true, composed: true }],
        props: [{ name: 'displayButtonClose', attr: 'display-button-close', type: 'boolean', default: 'true' },
          { name: 'keyboardClose', attr: 'keyboard-close', type: 'boolean', default: 'true' }] },
      { tag: 'ds-radio-group', events: [{ event: 'dsChange', bubbles: true, composed: true }] },
      { tag: 'ds-radio', events: [] }, { tag: 'ds-heading', events: [] }, { tag: 'ds-alert', events: [] }] }));
    write('auto-tracking.config.ts', `export default defineAutoTrackingProject({
      projects:[{angularProject:'app',tsconfig:'tsconfig.app.json'}],
      runtime:{owner:'app',root:'app-root',product:'saude',mode:'ref',send:()=>{}}});`);
    write('src/routes.ts', `import { FavoritosPage } from './favoritos/favoritos.page'; export const routes = [{path:'favoritos',component:FavoritosPage}];
      const providers = [provideAutoTracking(config.runtime)];`);
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('service do projeto que abre modal com título literal gera a visualizacao; wrapper de controller não duplica', () => {
    write('src/shared/modal-dinamico.service.ts', `@Injectable({providedIn:'root'}) export class ModalDinamicoService {
      async abrir(config) { const ref = createComponent(ModalDinamicoComponent, {}); return ref; } }`);
    write('src/shared/modal-wrapper.service.ts', `@Injectable({providedIn:'root'}) export class ModalWrapperService {
      constructor(private modalCtrl: ModalController) {}
      async abrir(config) { return this.mostrar(config); }
      private async mostrar(config) { const m = await this.modalCtrl.create({ componentProps: config }); await m.present(); } }`);
    write('src/favoritos/favoritos.page.ts', `import { ModalDinamicoService } from '../shared/modal-dinamico.service';
      import { ModalWrapperService } from '../shared/modal-wrapper.service';
      @Component({selector:'app-favoritos', templateUrl:'./favoritos.page.html'}) export class FavoritosPage {
        constructor(private modalDinamicoService: ModalDinamicoService, private modalWrapperService: ModalWrapperService) {}
        async remover(item) { await this.modalDinamicoService.abrir({ titulo: 'Remover favorito', acoes: [{ id: 'sim', texto: 'Sim, remover' }] }); }
        async avisar() { await this.modalWrapperService.abrir({ titulo: 'Aviso' }); } }`);
    write('src/favoritos/favoritos.page.html', '<ion-content><button (click)="remover(item)">Remover</button><button (click)="avisar()">Avisar</button></ion-content>');
    const entries = run().entries.filter((entry) => entry.origem?.includes('()'));
    expect(entries.filter((entry) => entry.origem!.startsWith('modalDinamicoService.abrir()')).map((entry) => [entry.evento, entry.rotulo, entry.telas]))
      // Os botões do modal são do componente apresentado pelo service (contrato próprio): nenhum clique sai da abertura.
      .toEqual([['visualizacao', 'remover-favorito', ['favoritos:favoritos']]]);
    expect(entries.some((entry) => entry.origem!.startsWith('modalWrapperService.abrir()'))).toBe(false);
  });

  it('grupo de opções do design system: rótulo da ação, nunca o texto das opções, e a opção escolhida na planilha', () => {
    write('src/favoritos/favoritos.page.ts', `@Component({selector:'app-favoritos', templateUrl:'./favoritos.page.html'}) export class FavoritosPage {
      opcoes = []; aoEscolherCategoria(evento) {} }`);
    write('src/favoritos/favoritos.page.html', `<ion-content>
      <ds-alert color="warning">{{ aviso }}</ds-alert>
      <ds-modal [isOpen]="aberto"><ng-template><ds-heading as="h4">Selecione a categoria</ds-heading>
        <ds-radio-group (dsChange)="aoEscolherCategoria($event)">
          @for (opcao of opcoes; track opcao.value) { <ds-radio [value]="opcao.value">{{ opcao.label }}</ds-radio> }
        </ds-radio-group></ng-template></ds-modal></ion-content>`);
    const result = run();
    // Banner `*-alert` sem evento de apresentação não é overlay: nem visualização nem diagnóstico.
    expect(result.diagnostics.filter((item) => item.code === 'OVERLAY_NAME_UNPROVEN')).toEqual([]);
    const choice = result.entries.find((entry) => entry.origem === '(dsChange) em <ds-radio-group>')!;
    expect([choice.rotulo, choice.opcao_selecionada_1]).toEqual(['escolher-categoria', '[valor-selecionado]']);
    expect(decodeTrackingToken(choice.ref!)?.rotuloDinamico).toBeUndefined();
    const view = result.entries.find((entry) => entry.origem === '<ds-modal>')!;
    // Literal no estado de abertura não nomeia o overlay. Título dinâmico segue o padrão de valor dinâmico: a planilha
    // registra o significado e o runtime envia o título exibido; nenhum contrato fixo (`true`) para todas as aberturas.
    write('src/favoritos/favoritos.page.html', '<ion-content><ds-modal [isOpen]="true"><h4>{{ titulo }}</h4></ds-modal></ion-content>');
    const dynamic = run();
    expect(dynamic.diagnostics.filter((item) => item.code === 'OVERLAY_NAME_UNPROVEN')).toEqual([]);
    expect(dynamic.entries.filter((entry) => entry.origem === '<ds-modal>').map((entry) => [entry.evento, entry.rotulo]))
      .toEqual([['visualizacao', '[titulo-do-modal-exibido]']]);
    expect(dynamic.entries.find((entry) => entry.origem === '<ds-modal>')!.ref).toBeUndefined();
    // Botão de fechar ligado pela prop publicada (padrão true): a planilha traz o mesmo `fechar-<título>` que o runtime envia.
    expect(dynamic.entries.filter((entry) => entry.origem === 'fechar de <ds-modal>').map((entry) => [entry.elemento, entry.rotulo]))
      .toEqual([['modal', 'fechar-[titulo-do-modal-exibido]']]);
    expect(dynamic.diagnostics.filter((item) => item.code === 'TRACKING_SCREEN_BINDING_MISSING')).toEqual([]);
    write('src/favoritos/favoritos.page.html', '<ion-content><ds-modal [isOpen]="aberto" display-button-close="false"><h4>Aviso</h4></ds-modal></ion-content>');
    expect(run().entries.filter((entry) => entry.origem?.startsWith('fechar de')).length).toBe(0);
    // Cabeçalho de design system com texto fixo nomeia o overlay.
    write('src/favoritos/favoritos.page.html', '<ion-content><ds-modal [isOpen]="(aberto$ | async) === true"><ds-header>Novidades no App!</ds-header></ds-modal></ion-content>');
    expect(run().entries.filter((entry) => entry.origem === '<ds-modal>' || entry.origem === 'fechar de <ds-modal>').map((entry) => entry.rotulo))
      .toEqual(['fechar-novidades-no-app', 'novidades-no-app']);
    expect([view.evento, view.elemento, view.rotulo]).toEqual(['visualizacao', 'modal', 'selecione-a-categoria']);
  });

  it('web component descrito pelo Custom Elements Manifest (padrão aberto) e aviso quando não há metadado', () => {
    write('package.json', '{"dependencies":{"ds-core":"1.0.0","wc-lib":"1.0.0"}}');
    write('node_modules/wc-lib/package.json', '{"name":"wc-lib","customElements":"dist/custom-elements.json"}');
    write('node_modules/wc-lib/dist/custom-elements.json', JSON.stringify({ modules: [{ declarations: [{ tagName: 'wc-dialog',
      events: [{ name: 'wcDialogDidPresent' }], attributes: [{ name: 'show-close-button', fieldName: 'showCloseButton', type: { text: 'boolean' }, default: 'true' }] }] }] }));
    write('src/favoritos/favoritos.page.ts', `@Component({selector:'app-favoritos', templateUrl:'./favoritos.page.html'}) export class FavoritosPage { aberto = false; }`);
    write('src/favoritos/favoritos.page.html', '<ion-content><wc-dialog [open]="aberto"><h2>Termos de uso</h2></wc-dialog><xy-modal><h2>Sem metadado</h2></xy-modal></ion-content>');
    const result = run();
    expect(result.entries.filter((entry) => entry.origem?.includes('wc-dialog')).map((entry) => [entry.evento, entry.rotulo]).sort())
      .toEqual([['click', 'fechar-termos-de-uso'], ['visualizacao', 'termos-de-uso']]);
    expect(result.diagnostics.filter((item) => item.code === 'OVERLAY_METADATA_MISSING').map((item) => item.mensagem)).toEqual([
      '<xy-modal> sem metadado publicado (docs.json do Stencil ou custom-elements.json do pacote): visualizacao e fechar não instrumentados']);
  });
});
