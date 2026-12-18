/** @jest-environment jsdom */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TrackingPipelineFactory } from '../../src/cli/tracking-pipeline-composition.js';
import { AutoTrackingSurfaces, installDomTracker } from '../../src/adapters/runtime/dom-tracker.js';
import { encodeTrackingToken } from '../../src/domain/contract/tracking-token-encoder.js';
import { examplePreset } from '../fixtures/preset/index.js';
import type { TrackingEvent } from '../../src/config.js';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('data escolhida em calendário: planilha e envio com o valor real', () => {
  let root: string;
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'at-date-'));
    write('angular.json', JSON.stringify({ projects: { app: { sourceRoot: 'src' } } }));
    write('tsconfig.app.json', '{}');
    write('package.json', '{"dependencies":{"ds-core":"1.0.0"}}');
    write('node_modules/ds-core/package.json', '{"name":"ds-core"}');
    write('node_modules/ds-core/dist/docs.json', JSON.stringify({ components: [
      { tag: 'ds-calendar', events: [{ event: 'dsChange', bubbles: true, composed: true }] }] }));
    write('auto-tracking.config.ts', `export default defineAutoTrackingProject({
      projects:[{angularProject:'app',tsconfig:'tsconfig.app.json'}],
      runtime:{owner:'app',root:'app-root',product:'saude',mode:'ref',send:()=>{}}});`);
    write('src/routes.ts', `import { ExtratoPage } from './extrato/extrato.page'; export const routes = [{path:'extrato',component:ExtratoPage}];
      const providers = [provideAutoTracking(config.runtime)];`);
    write('src/extrato/extrato.page.ts', `@Component({selector:'app-extrato', templateUrl:'./extrato.page.html'}) export class ExtratoPage {
      onChangeDataInicio(event) {} onChangeNascimento(event) {} onChangeConsulta(event) {} }`);
    write('src/extrato/extrato.page.html', `<ion-content>
      <ds-calendar id="inicio" label="Data inicial" (dsChange)="onChangeDataInicio($event)"></ds-calendar>
      <ds-calendar id="nascimento" label="Data de nascimento" (dsChange)="onChangeNascimento($event)"></ds-calendar>
      <ion-datetime id="consulta" aria-label="Data da consulta" (ionChange)="onChangeConsulta($event)"></ion-datetime>
    </ion-content>`);
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('envia a data que a pessoa escolheu em opcao_selecionada_1; data de nascimento nunca sai', async () => {
    const result = new TrackingPipelineFactory().create().runPipeline(root, path.join(root, 'auto-tracking.config.ts'));
    const inicio = result.entries.find((entry) => entry.origem === '(dsChange) em <ds-calendar>' && entry.rotulo === 'data-inicial')!;
    expect(inicio.opcao_selecionada_1).toBe('[data-selecionada]');
    const nascimento = result.entries.find((entry) => entry.rotulo === 'data-de-nascimento');
    expect(nascimento?.opcao_selecionada_1).toBeUndefined();

    const html = result.changes.find((change) => change.file.endsWith('extrato.page.html'))!.after;
    document.body.innerHTML = html;
    const sent: TrackingEvent[] = [];
    const stop = installDomTracker(document, { owner: 'app', mode: 'ref', product: 'saude', schema: examplePreset.schema,
      surfaces: new AutoTrackingSurfaces('app', () => ({ funcionalidade: 'extrato', tela: 'extrato' })),
      resolveEnvironment: async () => 'app-x', send: (event) => { sent.push(event); }, warn: () => {} });
    try {
      const change = (id: string, type: string, value: unknown) => document.getElementById(id)!
        .dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail: { value } }));
      change('inicio', 'dsChange', '15/12/2026');
      change('inicio', 'dsChange', '01/11/2026');
      change('nascimento', 'dsChange', '10/02/1990');
      change('consulta', 'ionChange', '2026-12-20T14:30:00');
      await flush();
      expect(sent.map((event) => [event.params['rotulo'], event.params['opcao_selecionada_1']])).toEqual([
        ['data-inicial', '15-12-2026'],
        ['data-inicial', '01-11-2026'],
        ['data-de-nascimento', undefined],
        [expect.any(String), '2026-12-20t14-30-00'],
      ]);
    } finally { stop(); }
  });

  it('wrapper de design system com input de data interno envia a data; campo de nascimento não envia a data', async () => {
    const ref = (id: string) => encodeTrackingToken({ owner: 'app', funcionalidade: 'extrato', tela: 'extrato',
      click: { id, event: 'change', elemento: 'dropdown', rotulo: id } });
    document.body.innerHTML = `<ds-form-field data-at-ref="${ref('data-final')}"><input id="fim" type="date" aria-label="Data final"></ds-form-field>`
      + `<ds-form-field data-at-ref="${ref('nascimento')}"><input id="nasc" type="date" formcontrolname="dataNascimento"></ds-form-field>`;
    const sent: TrackingEvent[] = [];
    const stop = installDomTracker(document, { owner: 'app', mode: 'ref', product: 'saude', schema: examplePreset.schema,
      surfaces: new AutoTrackingSurfaces('app', () => ({ funcionalidade: 'extrato', tela: 'extrato' })),
      resolveEnvironment: async () => 'app-x', send: (event) => { sent.push(event); }, warn: () => {} });
    try {
      for (const [id, value] of [['fim', '2026-12-31'], ['nasc', '1990-02-10']] as const) {
        const input = document.getElementById(id) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await flush();
      expect(sent.map((event) => event.params['opcao_selecionada_1'])).toEqual(['2026-12-31']);
      expect(JSON.stringify(sent)).not.toContain('1990');
    } finally { stop(); }
  });
});
