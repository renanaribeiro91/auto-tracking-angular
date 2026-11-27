# Changelog

## 2.6.1 — 2026-11-27

- Página com rota montada por seletor em outra tela e aberta como modal (overlay de web component ou Ionic com `<prefixo>ModalDidPresent`, cujo marcador de tela é o próprio overlay) envia o `screen_view` da sua tela a cada apresentação, como a planilha já lista. Quando essa página é a da rota ativa, o evento continua saindo só pela navegação, sem duplicar; a tela global segue sendo a de baixo.

## 2.6.0 — 2026-11-11

- Gesto reconhecido em código por diretiva de atributo (de pacote ou do projeto, qualquer nome: o motor lê o seletor e o `emit` da própria classe) é um clique igual ao do controle da mesma ação: `<ion-content [gesto] (esquerda)="voltar()">` envia `voltar`/`botao`/`clique`, como o botão voltar. O runtime se inscreve no `@Output` real da diretiva do host (pelo metadado `ɵdir.outputs`), sem imitar a regra do gesto; sem diretiva no host, nada é enviado. Na planilha, o mesmo evento vindo do botão e do gesto é uma linha só.
- Handler que só descreve o gesto (`ajustaSwipe`, `handleTouch`) e apenas chama outro método da classe é nomeado pelo método chamado.
- `voltar` sem redundância: `voltarPaginaAnterior`, `voltarPagina` e `voltarParaTelaAnterior` são `voltar`; destino real (`voltar-inicio`) continua.
- Pessoa ou coisa sem tipo anotado, decidido pela evidência do código, nesta ordem: tipo declarado; tipo pela origem do valor (`this.x = …` vindo de `subscribe`/`then` de método de serviço injetado com retorno declarado ou `http.get<T>`, `as T`, parâmetro anotado; `pipe` com `map` deixa de ser prova); campo de pessoa física acessado na mesma variável no template (`x.cpf`, `x.dataNascimento`); handler do gesto (`selecionarBeneficiario(x)`); núcleo do nome do dono e da lista do laço. Pessoa, registro dela (`dados`, `anamnese`, respostas), saúde, deficiência e localização nunca saem; substantivo de domínio (`clinica.nome`, `especialidade.nome`) sai; só nomes genéricos (`item`, `select.model.id`) sem nenhuma origem tipada não provam que é coisa, e o rótulo é a ação.

## 2.5.0 — 2026-11-11

- Texto vindo de input ligado a dado de runtime (`[textoLabel]="documento.nomeTipoDocumento"`, `[title]="item.titulo"`) é rótulo dinâmico: o runtime envia o valor exato da expressão (`[attr.data-at-label]`), sem depender de como o componente monta o DOM; a planilha mostra o nome do dado (`[nome-tipo-documento]`) ou `[rotulo-do-botao-exibido]` quando o campo é genérico.
- Dado pessoal pelo significado do campo e do dono, não pela palavra: `nomeTipoDocumento`/`nomePlano` são nomes de coisas; nome sem qualificador, campo de entidade pessoa, endereço, valor, medida e arquivo enviado nunca viram rótulo.
- Em componente com várias ações, o texto do host só nomeia a ação cujo gatilho o exibe (o input no template do componente ou o `<ng-content>`); lixeira, visualizar e editar mantêm o próprio nome.
- Controle de escolha (`(onChange)`, `selectedText`, `placeholderText`) e literal sem texto (`null`) não viram rótulo dinâmico.
- Componentes Ionic que agem sem handler são cliques: `ion-tab-button tab` (texto da aba), `ion-back-button` (`voltar`), `ion-menu-button`/`ion-menu-toggle` (`abrir-menu`). `ionTabsDidChange` continua fora: dispara também no carregamento e na troca por código.
- Condicional sem texto dentro do elemento (borda da aba selecionada) não tira o texto fixo do rótulo.
- `data-testid` que começa com o nome do próprio componente/página não vira objeto da ação; prefixo `acao`/`action` de output sai do rótulo.
- Dado pessoal decidido pelo **tipo declarado** do dono (interface, `type`, classe, `extends`, `signal<T>`/`input<T>`/`Observable<T>`, arrays, imports relativos, variável de laço resolvida pela lista): entidade com documento, nascimento ou contato é pessoa; o resto é coisa (`select.model.model.id.name` de um tipo sem esses campos é texto do produto). Sem tipo declarado, vale o significado das palavras.
- Escolha em laço (`*ngFor` no elemento ou no pai, `@for`, aninhados, lidos de signal ou com pipe): com verbo de escolha (`selecionar`, `escolher`, `marcar`, `filtrar`…), o rótulo é a ação e o item vai em `opcao_selecionada_1` (`selecionar-agenda` + horário); um menu (`abrir(item)`) continua com o texto do item no rótulo. Caminho aninhado do item (`item.value.descricao`) é aceito; item com dado pessoal é decidido (sem opção, sem aviso).
- A planilha nomeia a opção pelo objeto do handler ou pelo item da lista no singular, sem palavra de código ou de UI (`[nome-unidade-selecionado]`).
- Gesto sem evento comprovado nunca grava opção ou valor exibido órfão (antes podia gerar contrato vazio).

## 2.4.0 — 2026-11-10

- Escadinha pela rota em qualquer arquitetura Angular/Ionic (NgModule, standalone, lazy, constantes, barrel): `funcionalidade` é o 1º nível, `subfuncionalidade` o 2º e `tela` o caminho inteiro, com nome de produto (sem versão do código, tecnologia, estrutura de UI ou prefixo repetido do pai).
- Página usada em várias rotas sai com a tela da rota ativa; rota filha com outro componente nunca vira a tela do pai; layout que só embrulha o outlet não é tela e o clique dele sai na tela filha onde a pessoa está.
- Rótulos sem termo técnico: estrutura de UI, inglês do código, navegação no começo do método e sufixo `Action` saem; ação de modal soma o título sem repetir; ações iguais em blocos diferentes levam o nome do bloco.
- Rótulos provados pelo código em mais casos: `data` da rota (com a herança e o padrão da versão do Angular, resolvers e input binding) e listas constantes transformadas por `map`/`filter`/spread em laço aninhado. Cada tela lista só o que pode aparecer.
- Cliques dentro de modais com template (inline ou abertos por código) e de modais de design system em web component saem com a tela de onde o modal foi aberto; texto de card de web component em slot é lido no clique.
- Planilha: resumo centralizado e legível fora do Numbers; o mesmo evento vindo de vários pontos do código é uma linha com todas as origens.
- Hooks git com 3 linhas no app: o bloco só chama `hooks/hook.sh` da lib, que acha o Node e faz o resto; `hooks install` recusa diretório de hooks global.

## 2.3.8 — 2026-11-09

- A planilha não tem coluna Tab bar: o clique na tab bar é uma linha da sua tela, como qualquer outro. O evento não muda.
- Serviço ou componente não vira aba: o que dispara na tela em que a pessoa está fica em **Tela de origem**.
- Método de serviço que nada chama não lista modal: a abertura nunca acontece.
- Versão do código sai do nome do módulo e da tela (`login-v2` → `login`), salvo quando as duas gerações convivem no projeto.
- Prefixo `item-` ou `card-` de id de teste não entra no rótulo.
- Componente roteado que só embrulha o outlet não vira módulo nem tela.

## 2.3.7 — 2026-11-09

- `relatorio.json` traz em `eventos[]` os parâmetros de cada disparo, da mesma fonte da planilha, inclusive `subfuncionalidade`; saem `funcionalidade` e `tela` do componente dono, que divergiam do enviado.
- Coluna **Tab bar** na planilha com o nome da aba clicada; cliques de tab bar passam a enviar `elemento: tab-bar` em vez de `filtro`.
- O total de Interações do Resumo é a soma das abas.
- Rota-casca com filho de caminho vazio não lista `screen_view`, que nunca dispara: o evento é o da tela filha.
- Saída cujo gesto já pertence a outra saída do mesmo elemento sai da evidência: o runtime envia só a primeira.
- Texto de botão vindo de constante, objeto, getter, ternário, `this.membro` ou `@Input` com todos os usos comprovados aparece com o nome real; valor alterado fora do que o código comprova (por exemplo, `queryParams`) segue como marcador.
- Identificador de teste ligado em `aria-label` não esconde o texto real; formulário usa o texto do botão de envio; método em inglês vira o verbo do rótulo; aba de página é `elemento: aba`; card com vários textos é nomeado pela ação.

## 2.3.6 — 2026-11-09

- `subfuncionalidade` só é enviada e preenchida na planilha quando a tela é um submódulo; na tela raiz do módulo não vai nada.

## 2.3.5 — 2026-11-09

- Texto de modal, alerta e menu passado por parâmetro, constante, arquivo de mensagens ou método auxiliar aparece com o nome real na planilha, nas telas de cada chamada; marcador fica só para o que é conhecido apenas em runtime.
- Componente de biblioteca sem título usa o cabeçalho ou o próprio nome, igual ao runtime.
- A planilha ganha as colunas Funcionalidade e Ambiente; `screen_view` deixa de mostrar Ação, parâmetro que esse evento não envia.

## 2.3.4 — 2026-11-09

- Cliques de modal, alerta e menu abertos por código entram no relatório e na planilha, com o mesmo rótulo enviado em runtime: texto real dos botões declarados na abertura e dos gestos do componente de biblioteca apresentado; o que só existe em runtime aparece com marcador.
- Ações distintas do mesmo componente levam o verbo no rótulo (`visualizar-…`, `deletar-…`).
- A planilha tem uma linha por evento e tela; todos os pontos do código continuam no `relatorio.json`.
- Links dentro de overlay são rastreados; "botão" e "da modal" saem do rótulo do clique.

## 2.3.3 — 2026-11-08

- Toda abertura de modal, alerta, menu ou dialog por código alcançada em produção entra no relatório e na planilha, nas telas que a alcançam: com o título real quando é fixo e `[titulo-do-modal-exibido]` quando é dinâmico.

## 2.3.2 — 2026-11-08

- Componente já tagueado que não existe nas dependências instaladas (instalação incompleta) mantém a marcação e gera o aviso `COMPONENT_DEFINITION_MISSING`, em vez de perder eventos.
- `verify` reprova só fontes sem tagueamento; relatório ou planilha local desatualizada vira aviso.
- Identificador técnico (`tab-home-inicio`, `btn-…`) nunca vira rótulo. Inputs compostos de texto (`tabTitle`, `textoLabel`) são o rótulo quando o elemento tem um único gesto.

## 2.3.1 — 2026-11-08

### CLI

- `tracking` e `verify` conferem, antes de analisar, se a lib instalada atende à versão do `package.json` (`x.y.z`, `^`, `~`, `>=`). Ao trocar de branch sem `npm install`, o comando para com "execute npm install" em vez de um erro de token. Os hooks passam a usar a mesma conferência com faixas.
- `TRACKING_REFERENCE_UNKNOWN` lista arquivo e linha de cada `data-at-ref` ilegível, informa a versão instalada e a causa provável; nada é gravado.

## 2.3.0 — 2026-11-08

### Eventos

- `subfuncionalidade` passa a ser enviada (nome da tela) em `click`, `screen_view`, `visualizacao` e eventos do `TRACKING_DISPATCHER`, sempre que o schema do consumidor a aceita; sem ela no schema, é omitida em vez de derrubar o evento. A planilha ganha a coluna **Subfuncionalidade**.
- `tela` não repete o nome quando a tela é a própria funcionalidade (`app:saude:menu:menu` → `app:saude:menu`), no runtime e na planilha.
- Novo evento `visualizacao` na abertura de overlays: modal, alerta, menu de opções e popover do Ionic (`ion*DidPresent`), `<dialog>`, Angular Material/CDK e `role=dialog` modal. `elemento` é o tipo do overlay e `rotulo` é o nome do overlay. O overlay interno de `ion-select` não gera visualização.
- O CLI identifica os componentes abertos por API de overlay (`modalController.create`, `dialog.open`, services do projeto) e os overlays declarados no template. Grava neles o contrato da visualização e os lista na planilha: o rótulo enviado é o da planilha. Overlay sem nome provado gera `OVERLAY_NAME_UNPROVEN` (aviso) e não é instrumentado.

### Rótulos

- Inputs de texto de componentes (`texto`, `text`, `titulo`, `rotulo`), estáticos ou ligados a item de lista literal (inclusive lista importada de outro arquivo), são o rótulo.
- Nome derivado do handler que só repete o tipo do controle (`clickLink` → `link`) não é usado como rótulo.
- O texto das opções de `ion-segment`/`select`/`ion-radio-group` não vira rótulo do controle; a escolha segue em `opcao_selecionada_1`.

### Hooks

- `pre-push` verifica exatamente os commits enviados, numa cópia temporária quando o disco difere deles. Arquivos locais staged, não preparados ou novos nunca bloqueiam o push.
- `pre-commit` aplica o tagueamento no projeto inteiro. Com staging parcial ou trabalho não preparado, taguea o conteúdo exato do índice e grava só nele, sem bloquear e sem levar o trabalho local para o commit.
- O bloco instalado nos hooks não mudou: basta atualizar a lib.

## 2.2.3 — 2026-11-06

### Hooks

- A trava de versão confere só o `package.json`; lockfile não é versionado em todo app.
- `package-lock.json` deixa de ser fonte do tagueamento: lock alterado e não commitado não bloqueia mais o push.

## 2.2.2 — 2026-11-06

### Hooks

- `pre-commit` e `pre-push` bloqueiam quando a lib em `node_modules` não é a travada no `package-lock.json` ou não satisfaz o `package.json` (inclusive build local `-dev`): o tagueamento nunca é gerado nem verificado por outra versão. A conferência fica no próprio bloco do hook, então vale mesmo com uma lib antiga instalada. Atualize o bloco com `npx auto-tracking hooks install`.

## 2.2.1 — 2026-11-06

### Overlays criados por código

- Botão Ionic (`ion-button`) em modal/alert sem marcação passa a gerar `click`: o alvo é o host com o texto projetado, não o `<button>` interno do shadow DOM (que só contém `<slot>`).
- `elemento` informa o tipo do overlay (`modal`, `alerta`, `menu-de-opcoes`, `popover`) e o `rotulo` leva o contexto: `<acao>-<titulo-do-overlay>` (ex.: `ok-desculpe`), lido de `aria-labelledby`, `aria-label` ou do cabeçalho visível. Sem título público (ou título com dado pessoal), o contexto é o tipo do overlay.

## 2.2.0 — 2026-11-06

### Segurança (SCA)

- `exceljs` 4.4.0 substituído por `exceljs-hardened@5.1.0` (MIT), somente no CLI. A árvore distribuída não contém mais `exceljs@4.4.0`, `unzipper@0.10.14` nem `bluebird@3.4.7`.
- Leitura e escrita de XLSX com limites de ZIP/descompressão/PNG, validação de caminhos e links, e branding restrito à raiz real do consumidor (inclusive symlink).

### Tagueamento

- Só interações efetivamente usadas recebem eventos; metadados de componentes, métodos e superfícies sem uso são removidos sem tocar em código de negócio.
- Superfícies criadas por TypeScript (`defineTrackingSurface`/`AutoTrackingSurfaces`) usam a tela visível que apresenta o gesto; portal sem origem verificável não recebe tela inventada.
- Opção selecionada de item de lista: um campo `nome<X>`/`descricao<X>` só é enviado quando o tipo declarado do item prova que a pessoa física é outro sujeito (`{ nomeX, nomeY, cpfX }` envia apenas `nomeY`). Sem prova, nada é enviado e o CLI emite diagnóstico.
- Planilha nomeia o valor escolhido pelo campo comprovado (`[nome-especialidade-selecionado]`); campo genérico usa o objeto do handler (`selecionarSala` + `name` → `[nome-sala-selecionado]`).
- `tela` passa a ser `ambiente:produto:funcionalidade:page` (click, screen_view e planilha); `categoria` acompanha a tela.
- Item de lista com interação que recebe o item envia o campo público exibido em `opcao_selecionada_1`, sem regra por tipo de componente; nome de pessoa, documento, endereço e bairro nunca são enviados.
- Controle de escolha que abre overlay próprio (sheet/modal/popover/alert) e aplica o valor por código ao fechar envia a opção escolhida; abertura por output de clique do mesmo `onChange` também arma a escolha, sem duplicar com `ionChange`.
- Overlays criados por código: serviço `providedIn: 'root'` (inclusive de MFE no host) recebe `AutoTrackingSurfaces` e o owner é resolvido pela ref; a página sob o overlay (`aria-hidden`/`inert` do Ionic) continua sendo a tela de origem.
- Ação acionável em overlay sem contrato da lib (action-sheet, alert, modal de biblioteca) gera `click` com a tela visível do owner que o apresentou e o rótulo exibido; só o owner dono da página emite.
- `verify` compara o JSON e as células reais do XLSX. Regere com `npx auto-tracking` após atualizar.

## 2.1.1 — 2026-11-04

- `verify` e `pre-push` analisam o código atual sem depender de relatório, planilha ou cache anteriores; o push bloqueia fontes relevantes ainda não commitadas, incluindo templates novos.
- `pre-commit` continua aplicando e preparando automaticamente o tagueamento no mesmo commit, protegendo o índice e os arquivos locais contra edições não preparadas ou parcialmente preparadas.
- Consumidores podem ignorar `.auto-tracking/` por completo, mantendo planilha, JSON e cache locais sem conflito entre desenvolvedores.

## 2.1.0 — 2026-10-31

### Rótulo correto para texto dinâmico e ações de navegação

- Texto visível vindo de interpolação ou de `[label]`/`[title]`/`[aria-label]` ligado a variável (menu do serviço, nome que muda sem novo build) é lido no clique. O token marca `rotuloDinamico` e mantém o rótulo semântico da ação como fallback. Na planilha o rótulo aparece como `[texto-exibido-no-elemento]`.
- Leitura no clique, sem observer: atributo acessível atual ou o primeiro texto do elemento, ignorando slots nomeados (badge, ícone) e conteúdo `aria-hidden`. Número longo (CPF, cartão, protocolo) ou e-mail nunca é enviado; vale o fallback.
- Expressões com indício de dado pessoal ou de negócio (`nome`, `cpf`, `endereco`, `cartao`, `valor`, `data`…) nunca são lidas do DOM.
- Prefixo da biblioteca do componente (`bsdsClick` em `<bsds-…>`) nunca vira rótulo.
- Voltar/fechar/cancelar de header e modal usam a ação, nunca o título da tela.
- `data-testid` concatenado (`'icon-star-ranking-' + index`) usa a parte fixa; o conectivo `ao` do handler não entra no rótulo.
- Compatível: tokens existentes continuam válidos; só elementos de rótulo dinâmico ganham o slot opcional novo. Regere com `npx auto-tracking` após atualizar.

## 2.0.0 — 2026-10-30

### Eventos coerentes com a planilha e sem `(not set)`

- O `rotulo` enviado é o mesmo da planilha; texto variável da tela (nomes, valores) não é enviado. Itens de `*ngFor`/`@for` sobre lista literal da classe enviam o valor provado do item clicado.
- Rótulos legíveis: ids de teste (`btn-…`, `icon-…`) e palavras de código (`on`, `handle`, `click`, `clique`) não viram rótulo; `title`/`label` ligados a literal são considerados; código de atributos (`n > 0`) não vaza para o texto; URLs em argumentos são ignoradas.
- Schema rejeita parâmetro obrigatório vazio; opção selecionada vazia não é enviada.
- Runtime carrega só a descompressão do pako: bundle do app de 69 KB para 43 KB minificado (23 KB → 15,5 KB gzip).

### Hooks git

- `auto-tracking hooks install` instala hooks git nativos (respeita `core.hooksPath`/Husky, idempotente, LF garantido via `.gitattributes`); `hooks status` mostra o estado e o propósito de cada hook.
- `hook pre-commit` atualiza o tagueamento e inclui no próprio commit o que mudou; `hook pre-push` só verifica. Toda a lógica fica na lib.
- Pasta de saída apagada é regenerada idêntica a partir dos templates.

### Compatibilidade

- Angular 19 ou posterior: o provider usa `provideEnvironmentInitializer` (sem API depreciada).
- Runtime não importa mais `@capacitor/*`: a identidade nativa usa a ponte `window.Capacitor`. Nenhum módulo do app é carregado ou avaliado durante um gesto (em microfrontends cada bundle teria a própria cópia do Capacitor). `@capacitor/*` e `@ionic/angular` deixam de ser peerDependencies.
- Regerar o tagueamento (`npm run tracking`) após atualizar; versões do motor e da planilha mudaram e o cache é invalidado.

## 1.0.7 — 2026-10-29

### Estabilidade e desempenho do runtime Angular/Ionic

- Descoberta de marcadores incremental e cancelável, com limite de nós/tempo por rodada, agendamento cooperativo e recuperação após pico de mutações.
- Listener, observação de DOM e tarefas de analytics isolados da detecção de mudanças Angular sempre que a `NgZone` está disponível.
- Destruição segura de listeners, observers e timers; impede envio depois do teardown e cancela `screen_view` atrasado após mudança de rota.
- Coordenação por `Document` e `owner` entre instâncias Angular, com transferência segura ao desmontar um injector, sem duplicar emissões.
- Cache de tokens limitado por tamanho e quantidade; consultas de identidade Capacitor agrupadas e ID do bundle nativo reutilizado, com diagnóstico e controle de novas tentativas após falhas.
- Compatibilidade com Angular Web sem instalar `@capacitor/core` ou `@capacitor/app`, que continuam necessários para identidade nativa quando o consumidor usa Capacitor. Falha de plugin no ambiente nativo não é mascarada como Web.

### Gerador e evidências

- Reconciliação de marcadores e tokens existentes, evitando referências concorrentes e duplicidades, preservando identidades apenas quando comprovadas.
- Verificação rigorosa de cache, assinatura e artefatos; execução sem mudanças não altera HTML, JSON, XLSX ou estado do cache.
- Relatório Excel só é regravado quando sua própria entrada/assinatura muda; testes adicionais de idempotência e marcação.

### Operação da publicação npm

- Scripts no `package.json` para login, consulta da conta, listagem, inspeção, download, aprovação e rejeição de estágios npm, sem armazenar credenciais no repositório.

### Validação local

- TypeScript, build, execução de testes, `npm pack` e instalação de pacote `.tgz` em projeto temporário.
- Testes de regressão de runtime para instâncias simultâneas, desmontagem, Web sem Capacitor, falhas do adaptador, mutações intensivas e resolução nativa.
- **Limite:** testes de navegador/JS não substituem a validação de um aplicativo Angular/Ionic completo em Android WebView e iOS WKWebView, com navegação e adaptadores reais.

Esta versão não instala Git hooks, não controla Git e não contém migração de tokens.
