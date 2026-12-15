/** Vocabulário usado para distinguir a intenção de avanço e retorno. */
export const FORWARD_ACTION = /\b(avanc|proxim|continu|seguir|next|forward)/;
export const BACKWARD_ACTION = /\b(voltar|anterior|retornar|back|previous)/;

/** Palavras de código (prefixos de teste, verbos de evento) que não descrevem a ação no rótulo. */
export const TECHNICAL_LABEL_WORDS: ReadonlySet<string> = new Set([
  'btn', 'button', 'icon', 'ico', 'img', 'lnk', 'lbl', 'txt', 'chk', 'inp', 'testid', 'test', 'e2e',
  'on', 'ao', 'handle', 'handler', 'action', 'acao', 'click', 'clicked', 'cliked', 'clique', 'clicar', 'evt', 'event', 'emit', 'fn', 'cb',
]);

/** Mesmo vocabulário do runtime: a planilha e o envio limpam igual. */
export { UI_STRUCTURE_WORDS, ENGLISH_ACTIONS as ACTION_VERBS } from '../../domain/contract/slug.js';

/**
 * Expressão de rótulo dinâmico com indício de dado pessoal ou variável de negócio:
 * o texto visível não é enviado e o rótulo semântico da ação é usado.
 */
export const PERSONAL_DATA_EXPRESSION = /(?:^|-)(?:nome|name|cpf|cnpj|rg|email|mail|telefone|celular|phone|fone|endereco|address|logradouro|cep|bairro|cidade|cartao|carteirinha|numero|number|matricula|beneficiario|titular|dependente|usuario|user|paciente|segurado|senha|password|token|protocolo|nascimento|idade|valor|saldo|preco|data|date|documento|placa|conta|agencia)(?:-|$)/;

/** Dado que identifica alguém, é digitado/enviado pela pessoa ou é uma medida (distância, total): nunca vira rótulo. */
export const PERSONAL_FIELD_WORDS: ReadonlySet<string> = new Set(['cpf', 'cnpj', 'rg', 'email', 'mail', 'telefone', 'celular', 'phone', 'fone',
  'endereco', 'address', 'logradouro', 'cep', 'bairro', 'cidade', 'cartao', 'carteirinha', 'numero', 'number', 'matricula', 'senha', 'password',
  'token', 'protocolo', 'nascimento', 'idade', 'valor', 'saldo', 'preco', 'data', 'date', 'documento', 'placa', 'conta', 'agencia',
  'arquivo', 'file', 'anexo', 'foto', 'imagem', 'mensagem', 'comentario', 'observacao', 'apelido',
  'distancia', 'quantidade', 'qtd', 'total', 'percentual', 'contador', 'count',
  // Saúde e respostas da própria pessoa (dado sensível).
  'peso', 'altura', 'imc', 'pressao', 'glicemia', 'colesterol', 'sintoma', 'diagnostico', 'cid', 'alergia', 'gestacao', 'resposta', 'answer', 'field',
  'necessidade', 'deficiencia', 'pne',
  // Localização da pessoa.
  'localizacao', 'location', 'coordenada', 'latitude', 'longitude', 'geolocalizacao',
  // Contato, endereço e financeiro em qualquer domínio (LGPD), também em inglês.
  'phone', 'mobile', 'street', 'rua', 'zip', 'postal', 'salario', 'salary', 'renda', 'income', 'balance', 'iban', 'pix', 'birth', 'birthday', 'dob',
  'ssn', 'passport', 'passaporte', 'health', 'weight', 'height', 'diagnosis']);
/** Entidade pessoa: o nome dela ou um campo dela sem significado de catálogo é dado pessoal. */
export const PERSON_WORDS: ReadonlySet<string> = new Set(['beneficiario', 'titular', 'dependente', 'usuario', 'user', 'paciente', 'segurado',
  'cliente', 'pessoa', 'mae', 'pai', 'conjuge', 'responsavel', 'contato', 'medico', 'profissional', 'prestador', 'social', 'completo', 'profile', 'perfil',
  'solicitante', 'bebe', 'crianca', 'filho', 'filha', 'familiar', 'membro', 'customer', 'person', 'patient', 'member', 'holder', 'employee',
  'funcionario', 'colaborador', 'aluno', 'student', 'motorista', 'driver', 'passageiro', 'passenger', 'hospede', 'guest', 'comprador', 'buyer']);
/** Nomes que só dizem que é um valor ou item, não o que ele é: não provam que o dono é uma coisa. */
export const GENERIC_OWNER_WORDS: ReadonlySet<string> = new Set(['item', 'itens', 'items', 'lista', 'list', 'data', 'obj', 'objeto', 'object', 'value',
  'model', 'element', 'elemento', 'el', 'row', 'entry', 'result', 'resultado', 'response', 'res', 'resp', 'select', 'selected', 'selecionado',
  'selecionada', 'opcao', 'option', 'id', 'current', 'atual', 'info', 'detalhe', 'details', 'vm', 'state', 'payload', 'body', 'retorno', 'ret',
  'it', 'event', 'evento', 'context', 'contexto', 'config', 'param', 'params', 'aux', 'temp', 'tmp', 'novo', 'new']);
/** Registro da própria pessoa (formulário, anamnese, dados enviados): o conteúdo é dela, salvo classificação. */
export const PERSONAL_RECORD_WORDS: ReadonlySet<string> = new Set(['dados', 'dado', 'anamnese', 'questionario', 'formulario', 'form', 'ficha',
  'prontuario', 'cadastro', 'resposta', 'respostas', 'answer', 'answers', 'survey']);
/** Campo que só uma pessoa física tem (estabelecimento também tem telefone e e-mail): quem o declara ou acessa é pessoa. */
export const PERSON_IDENTIFIER_WORDS: ReadonlySet<string> = new Set(['cpf', 'rg', 'nascimento', 'matricula', 'carteirinha', 'sexo', 'genero', 'idade',
  'birth', 'birthday', 'birthdate', 'dob', 'ssn', 'passport', 'passaporte', 'gender', 'sex', 'age']);
/** Nome de handler que só descreve o gesto ou o tratamento (`ajustaSwipe`, `handleTouch`): a ação é o método que ele chama. */
export const GESTURE_HANDLER_WORDS: ReadonlySet<string> = new Set(['swipe', 'gesture', 'gesto', 'touch', 'toque', 'tap', 'pan', 'pinch', 'press',
  'ajusta', 'ajustar', 'trata', 'tratar', 'handle', 'handler', 'callback', 'listener']);
/** Palavras que, depois de `voltar`, só repetem que o destino é a tela anterior. */
export const BACK_REDUNDANT_WORDS: ReadonlySet<string> = new Set(['pagina', 'page', 'tela', 'screen', 'anterior', 'previous', 'para', 'pra', 'a', 'o', 'ao', 'to']);
/** Verbo de escolha de valor: o item escolhido vai na opção e o rótulo é a ação. */
export const CHOICE_VERBS: ReadonlySet<string> = new Set(['selecionar', 'seleciona', 'select', 'escolher', 'escolhe', 'choose', 'marcar', 'marca',
  'filtrar', 'filtra', 'filter', 'definir', 'set']);
/** Palavra que torna o resto do campo uma classificação (`tipoDocumento`, `statusConta`): o valor é do catálogo, não da pessoa. */
export const CLASSIFIER_WORDS: ReadonlySet<string> = new Set(['tipo', 'type', 'categoria', 'category', 'especie', 'modalidade', 'classe', 'status', 'situacao']);

/** Output de navegação do próprio componente (voltar/fechar do header/modal). */
export const COMPONENT_NAVIGATION_OUTPUT = /(?:^|-)(?:back|voltar|retornar|close|fechar|dismiss|cancel|cancelar)(?:-|$)/;

/** Valor de atributo com forma de identificador (data-testid, id de teste), não de texto exibido. */
export const looksLikeIdentifier = (value: string): boolean => {
  const text = value.trim();
  if (/\s/.test(text)) return false;
  return /[_.]|[a-z][A-Z]/.test(text) || /^(?:btn|button|icon|ico|img|lnk|link|lbl|txt|input|inp|list|chk|test|e2e)[-_]/i.test(text)
    || (text.match(/-/g)?.length ?? 0) >= 2;
};

/** Gestos DOM aceitos como interação observável. */
export const DOM_GESTURES = ['(click)', '(ionChange)', '(change)', '(ngSubmit)', '(submit)'] as const;

/** Mesma exclusão na instrumentação e na prova de cobertura do componente filho. */
export const isInputField = (tag: string): boolean => {
  const name = tag.toLowerCase();
  if (/^(?:input|textarea)$/.test(name)) return true;
  // Ionic é um componente de plataforma; prefixos de design systems são livres.
  if (/^ion-(?:input(?:-otp)?|textarea|searchbar)$/.test(name)) return true;
  // Reconhece campo com prefixo único de biblioteca sem confundir componentes
  // compostos, por exemplo <ui-card-input-document>, com inputs de digitação.
  const parts = name.split('-');
  const localName = parts.length > 1 ? parts.slice(1).join('-') : name;
  return /^(?:(?:form-)?(?:input|textarea|searchbar|text-field|text-input))(?:-|$)/.test(localName);
};

/** Eventos técnicos que não representam ação de negócio. */
export const TECHNICAL_EVENT = /(blur|focus|input|keyup|keydown|keypress|paste|copy|cut|drop|scroll|refresh|infinite|dismiss|didenter|willenter|didleave|willleave|load|error|touch|drag|hover|mouse|contextmenu|outputform|valuechange|ngmodelchange|animation|transition|resize|init|destroy|ready|ionselect|formchange|formvalid|onvalid|onmonthchange|(?:opened|closed)modal)/i;

/** Componentes Ionic que agem sozinhos ao toque, sem handler no template, e o nome da ação quando não há texto. */
export const IONIC_OWN_ACTION: Readonly<Record<string, string>> = {
  'ion-back-button': 'voltar', 'ion-menu-button': 'abrir-menu', 'ion-menu-toggle': 'abrir-menu',
};

/** Controles cujo evento de mudança deve ser tratado como seleção. */
export const CHANGE_CONTROL_TAGS: ReadonlySet<string> = new Set([
  'ion-select', 'select', 'ion-checkbox', 'ion-toggle', 'ion-radio-group', 'ion-segment', 'ion-range', 'ion-datetime',
]);

/** Atributos/inputs cujo valor é o texto exibido do controle, em ordem de prioridade (exato: `headerTexto` descreve outro conteúdo). */
export const LABEL_ATTRIBUTES = ['aria-label', 'label', 'title', 'texto', 'text', 'titulo', 'rotulo'] as const;
/** Input composto que nomeia o controle (`tabTitle`, `buttonLabel`); só vale com gesto único; cabeçalho, subtítulo, botões internos (`okText`) e valor escolhido (`selectedText`, `placeholderText`) descrevem outro conteúdo. */
export const COMPOUND_LABEL_INPUT = /^(?!header|cabecalho|sub|ok|cancel|confirm|done|close|clear|err|help|ajuda|selected|selecionad|value|valor|placeholder|search|busca|empty|vazio|hint)[a-z]\w*(?:Title|Titulo|Label|Text|Texto)$/;
/** Os mesmos atributos na forma ligada (`[attr.x]`/`[x]`). */
export const BOUND_LABEL_ATTRIBUTES: readonly string[] = LABEL_ATTRIBUTES.flatMap((name) => [`[attr.${name}]`, `[${name}]`]);

/** Nome que só repete o tipo do controle (`clickLink` → `link`) não descreve a ação. */
/** Verbos que só dizem algo com o objeto: sozinhos (`mostraModal` sem o `modal`) não nomeiam a ação. */
export const OBJECT_VERBS: ReadonlySet<string> = new Set(['abrir', 'abre', 'mostrar', 'mostra', 'exibir', 'exibe', 'ver', 'visualizar', 'apresentar']);

export const GENERIC_ELEMENT_LABEL = /^(?:link|botao|button|item|card|elemento|opcao|option|acao|action|lista|list)$/;

/**
 * Controles cujo conteúdo são as opções (o valor escolhido), nunca o nome do controle: `select` nativo e o grupo de
 * qualquer design system pelo nome (`ion-radio-group`, `ds-select`, `x-segment`, `y-checkbox-group`).
 */
export const OPTION_CONTAINER_TAG = /^(?:select|[a-z][a-z0-9]*(?:-[a-z0-9]+)*-(?:select|radio-group|segment|checkbox-group))$/;

/** Overlays declarados no template e o tipo enviado em `elemento` na `visualizacao` (o mesmo vocabulário do runtime). */
export const INLINE_OVERLAY_KIND: Readonly<Record<string, string>> = {
  'ion-modal': 'modal', 'ion-popover': 'popover', 'ion-alert': 'alerta', 'ion-action-sheet': 'menu-de-opcoes',
};
/** Tipo do overlay de web component declarado no template pelo sufixo do host (o restante é modal). */
export const INLINE_OVERLAY_HOST_KIND: Readonly<Record<string, string>> = { popover: 'popover', alert: 'alerta', 'action-sheet': 'menu-de-opcoes' };
/**
 * Título visível de overlay no template: cabeçalho HTML, `ion-title` ou componente de título/cabeçalho de design system
 * (`ds-heading`, `ds-header`); `ion-header` agrupa a barra inteira e o título nele é o `ion-title`.
 */
export const OVERLAY_HEADING_MARKUP = /<(h[1-6]|ion-title|[a-z][a-z0-9]*(?:-[a-z0-9]+)*-heading|(?!ion-)[a-z][a-z0-9]*(?:-[a-z0-9]+)*-header)\b[^>]*>([\s\S]*?)<\/\1\s*>/i;
/** Palavras de estado/código no gatilho de um overlay inline (`isModalAjudaOpen` → `ajuda`). */
export const OVERLAY_NAME_NOISE: ReadonlySet<string> = new Set([
  'is', 'open', 'opened', 'aberto', 'aberta', 'abrir', 'exibir', 'mostrar', 'show', 'visible', 'visivel', 'modal', 'popover',
  'alert', 'alerta', 'sheet', 'action', 'trigger', 'btn', 'button', 'botao', 'id', 'this',
  // Literal e pipe não nomeiam nada (`[isOpen]="true"`, `aberto$ | async`).
  'true', 'false', 'null', 'undefined', 'async',
]);
