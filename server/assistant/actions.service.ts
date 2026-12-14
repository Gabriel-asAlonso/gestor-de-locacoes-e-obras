import { listPortfolios } from '../portfolios/portfolios.service.ts';
import { portfolioCreateSchema } from '../portfolios/dto.ts';
import { propertyCreateSchema } from '../properties/dto.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import type { PortfolioActionDraft, PropertyActionDraft } from './actions.dto.ts';

export interface PropertyCreateProposal {
  operation: 'property.create';
  payload: ReturnType<typeof propertyCreateSchema.parse>;
  confirmationToken: string;
  summary: string;
  draft: PropertyActionDraft;
}

export type PreparedPropertyCreateProposal = Omit<PropertyCreateProposal, 'confirmationToken'>;

export interface PropertyActionResult {
  answer: string;
  actionDraft: PropertyActionDraft | null;
  actionProposal: PreparedPropertyCreateProposal | null;
}

export interface PortfolioCreateProposal {
  operation: 'portfolio.create';
  payload: ReturnType<typeof portfolioCreateSchema.parse>;
  summary: string;
  draft: PortfolioActionDraft;
}

export interface PortfolioActionResult {
  answer: string;
  portfolioActionDraft: PortfolioActionDraft | null;
  portfolioActionProposal: PortfolioCreateProposal | null;
}

const emptyFields = () => ({ nome: null, endereco: null, carteiraNome: null });
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const cancelled = (value: string) => /^(?:cancela(?:r)?|ignora(?:r)?|deixa(?:r)?|pare|desist(?:a|o|ir))(?:\s+(?:a solicitação|o cadastro|isso|o pedido))?[.!?]*$/i.test(value.trim());

function labelledValue(text: string, labels: string) {
  const match = new RegExp(`(?:${labels})\\s*(?:[:=]|\\bé\\b|\\bserá\\b)?\\s*(.+?)(?=\\s*(?:,|;|\\n|\\b(?:endereço|endereco|carteira|nome)\\s*[:=])|$)`, 'i').exec(text);
  return match?.[1]?.trim().replace(/[.!?]+$/, '') || null;
}

function extractLabeledFields(text: string) {
  const name = labelledValue(text, 'nome(?: do imóvel)?|chamad[oa]|identificad[oa] como');
  const address = labelledValue(text, 'endereço|endereco');
  const portfolio = labelledValue(text, 'carteira(?: chamada)?');
  return { nome: name, endereco: address, carteiraNome: portfolio };
}

function startIntent(question: string) {
  const q = normalize(question);
  return /\b(imovel|imoveis)\b/.test(q)
    && /\b(criar|crie|cadastar|cadastrar|cadastre|adicionar|adicione|novo|nova)\b/.test(q)
    && !/\b(como|onde|passo a passo|ensine|explica|explique)\b/.test(q);
}

function firstMissing(fields: PropertyActionDraft['fields']): PropertyActionDraft['step'] | null {
  if (!fields.nome) return 'nome';
  if (!fields.endereco) return 'endereco';
  if (!fields.carteiraNome) return 'carteira';
  return null;
}

function askFor(step: PropertyActionDraft['step']): string {
  if (step === 'nome') return 'Vamos preparar o cadastro. Qual nome devo usar para o imóvel?';
  if (step === 'endereco') return 'Qual é o endereço completo do imóvel?';
  if (step === 'carteira') return 'A qual carteira este imóvel pertence?';
  return 'O que deseja corrigir? Informe o campo e o novo valor, por exemplo: endereço: Rua das Flores, 123.';
}

function assignStep(fields: PropertyActionDraft['fields'], step: PropertyActionDraft['step'], value: string) {
  const labelled = extractLabeledFields(value);
  if (step === 'correcao') {
    if (labelled.nome) return { ...fields, nome: labelled.nome };
    if (labelled.endereco) return { ...fields, endereco: labelled.endereco };
    if (labelled.carteiraNome) return { ...fields, carteiraNome: labelled.carteiraNome };
    return fields;
  }
  const cleaned = value.trim().replace(/^(?:o nome (?:é|será)|nome(?: do imóvel)?\s*[:=]?|endereço\s*[:=]?|endereco\s*[:=]?|carteira\s*[:=]?)\s*/i, '').replace(/[.!?]+$/, '').trim();
  if (!cleaned) return fields;
  if (step === 'nome') return { ...fields, nome: labelled.nome ?? cleaned };
  if (step === 'endereco') return { ...fields, endereco: labelled.endereco ?? cleaned };
  if (step === 'carteira') return { ...fields, carteiraNome: labelled.carteiraNome ?? cleaned };
  return fields;
}

export async function preparePropertyCreate(
  question: string,
  existingDraft: PropertyActionDraft | null | undefined,
  permissions: readonly string[],
): Promise<PropertyActionResult | null> {
  const continuing = existingDraft?.kind === 'property.create';
  if (!continuing && !startIntent(question)) return null;
  if (!permissions.includes(PERMISSIONS.IMOVEIS_CRIAR)) return {
    answer: 'Sua conta não tem permissão para cadastrar imóveis. Nenhum dado foi alterado. Peça acesso à conta Master.',
    actionDraft: null, actionProposal: null,
  };
  if (continuing && cancelled(question)) return {
    answer: 'Certo, cancelei a solicitação. Nenhum imóvel foi cadastrado. Se quiser, podemos começar de novo.',
    actionDraft: null, actionProposal: null,
  };

  let fields = continuing ? existingDraft.fields : emptyFields();
  if (continuing) {
    fields = assignStep(fields, existingDraft.step, question);
  } else {
    fields = { ...fields, ...extractLabeledFields(question) };
    const named = /\b(?:chamad[oa]|nome(?: do imóvel)?\s*(?:é|será)?|identificad[oa] como)\s+([^,;\n]+)/i.exec(question);
    if (!fields.nome && named?.[1]) fields.nome = named[1].trim();
  }

  const missing = firstMissing(fields);
  if (missing) {
    const actionDraft: PropertyActionDraft = { kind: 'property.create', step: missing, fields };
    return { answer: askFor(missing), actionDraft, actionProposal: null };
  }

  if (!permissions.includes(PERMISSIONS.CARTEIRAS_LER)) return {
    answer: 'Para vincular o imóvel, preciso consultar as carteiras, mas sua conta não tem essa permissão. Nenhum dado foi alterado; peça acesso de leitura de carteiras à conta Master.',
    actionDraft: null, actionProposal: null,
  };

  const portfolios = (await listPortfolios({ sortBy: 'nome', sortOrder: 'asc' })).data;
  const selected = portfolios.find(item => normalize(item.nome) === normalize(fields.carteiraNome!));
  if (!selected) {
    const choices = portfolios.map(item => item.nome);
    return {
      answer: choices.length
        ? `Não encontrei uma carteira com o nome “${fields.carteiraNome}”. Carteiras disponíveis: ${choices.join('; ')}. Qual delas devo usar?`
        : 'Não há carteiras ativas disponíveis para vincular o imóvel. Nenhum dado foi alterado.',
      actionDraft: { kind: 'property.create', step: 'carteira', fields }, actionProposal: null,
    };
  }

  const parsed = propertyCreateSchema.safeParse({ carteiraId: selected.id, nome: fields.nome, endereco: fields.endereco });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    const step = field === 'endereco' ? 'endereco' : field === 'carteiraId' ? 'carteira' : 'nome';
    return { answer: `Esse dado precisa ser corrigido: ${issue?.message ?? 'valor inválido.'} ${askFor(step)}`,
      actionDraft: { kind: 'property.create', step, fields }, actionProposal: null };
  }
  const payload = parsed.data;
  return {
    answer: 'Confira os dados abaixo. Só vou cadastrar o imóvel se você confirmar.',
    actionDraft: null,
    actionProposal: {
      operation: 'property.create', payload,
      summary: `Vou criar o imóvel “${payload.nome}”, no endereço ${payload.endereco}, vinculado à carteira “${selected.nome}”. Tipo: edifício comercial.`,
      draft: { kind: 'property.create', step: 'correcao', fields },
    },
  };
}

const emptyPortfolioFields = () => ({ nome: null, titularNome: null, titularDocumento: null });

function startPortfolioIntent(question: string) {
  const q = normalize(question);
  return /\b(carteira|carteiras)\b/.test(q)
    && /\b(criar|crie|cadastar|cadastrar|cadastre|adicionar|adicione|nova|novo|abrir)\b/.test(q)
    && !/\b(imovel|imoveis|unidade|unidades|planilha|modelo|template)\b/.test(q)
    && !/\b(como|onde|passo a passo|ensine|explica|explique)\b/.test(q);
}

function extractPortfolioFields(text: string) {
  const named = /\b(?:nome\s+da\s+carteira|carteira(?:\s+(?:chamada|com\s+nome))?)\s*(?:[:=]|\bé\b|\bserá\b)?\s*(.+?)(?=\s+(?:para|por|titular|documento|cnpj|cpf)\b|[,;\n]|$)/i.exec(text);
  const nome = named?.[1]?.trim().replace(/^de\s+/i,'').replace(/[.!?]+$/, '') || null;
  const titularNome = labelledValue(text, 'titular(?: da carteira)?|titular nome');
  const titularDocumento = labelledValue(text, 'documento(?: do titular)?|cnpj|cpf');
  return { nome, titularNome, titularDocumento };
}

function firstMissingPortfolio(fields: PortfolioActionDraft['fields']): PortfolioActionDraft['step'] | null {
  if (!fields.nome) return 'nome';
  if (!fields.titularNome) return 'titularNome';
  if (!fields.titularDocumento) return 'titularDocumento';
  return null;
}

function askForPortfolio(step: PortfolioActionDraft['step']) {
  if (step === 'nome') return 'Qual nome devo usar para a carteira?';
  if (step === 'titularNome') return 'Quem é o titular desta carteira? Informe o nome da pessoa ou empresa.';
  if (step === 'titularDocumento') return 'Qual é o CPF ou CNPJ do titular?';
  return 'O que deseja corrigir? Diga o campo e o novo valor.';
}

function assignPortfolioStep(fields: PortfolioActionDraft['fields'], step: PortfolioActionDraft['step'], value: string) {
  const labelled = extractPortfolioFields(value);
  if (step === 'correcao') return {
    ...fields,
    nome: labelled.nome ?? fields.nome,
    titularNome: labelled.titularNome ?? fields.titularNome,
    titularDocumento: labelled.titularDocumento ?? fields.titularDocumento,
  };
  const cleaned = value.trim().replace(/^(?:nome(?: da carteira)?|carteira|titular(?: da carteira)?|documento(?: do titular)?|cnpj|cpf)\s*[:=]?\s*/i, '').replace(/[.!?]+$/, '').trim();
  if (!cleaned) return fields;
  if (step === 'nome') return { ...fields, nome: labelled.nome ?? cleaned };
  if (step === 'titularNome') return { ...fields, titularNome: labelled.titularNome ?? cleaned };
  if (step === 'titularDocumento') return { ...fields, titularDocumento: labelled.titularDocumento ?? cleaned };
  return fields;
}

export async function preparePortfolioCreate(
  question: string,
  existingDraft: PortfolioActionDraft | null | undefined,
  permissions: readonly string[],
): Promise<PortfolioActionResult | null> {
  const continuing = existingDraft?.kind === 'portfolio.create';
  if (!continuing && !startPortfolioIntent(question)) return null;
  if (!permissions.includes(PERMISSIONS.CARTEIRAS_CRIAR)) return {
    answer: 'Sua conta não tem permissão para cadastrar carteiras. Nenhum dado foi alterado. Peça acesso à conta Master.',
    portfolioActionDraft: null, portfolioActionProposal: null,
  };
  if (continuing && cancelled(question)) return {
    answer: 'Certo, cancelei o pedido. Nenhuma carteira foi criada.',
    portfolioActionDraft: null, portfolioActionProposal: null,
  };

  let fields = continuing ? existingDraft.fields : { ...emptyPortfolioFields(), ...extractPortfolioFields(question) };
  if (continuing) fields = assignPortfolioStep(fields, existingDraft.step, question);
  if (fields.nome && /^(?:nova|nova carteira|uma nova|uma carteira nova)$/i.test(fields.nome)) fields.nome = null;
  const missing = firstMissingPortfolio(fields);
  if (missing) return { answer: askForPortfolio(missing), portfolioActionDraft: { kind: 'portfolio.create', step: missing, fields }, portfolioActionProposal: null };

  const parsed = portfolioCreateSchema.safeParse({ nome: fields.nome, titularNome: fields.titularNome, titularDocumento: fields.titularDocumento });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    const step = field === 'titularNome' ? 'titularNome' : field === 'titularDocumento' ? 'titularDocumento' : 'nome';
    return { answer: `Esse dado precisa ser corrigido: ${issue?.message ?? 'valor inválido.'} ${askForPortfolio(step)}`,
      portfolioActionDraft: { kind: 'portfolio.create', step, fields }, portfolioActionProposal: null };
  }
  const payload = parsed.data;
  return {
    answer: 'Confira os dados abaixo. Só vou criar a carteira depois da sua confirmação.',
    portfolioActionDraft: null,
    portfolioActionProposal: {
      operation: 'portfolio.create', payload,
      summary: `Vou criar a carteira “${payload.nome}”, em nome de ${payload.titularNome}, documento ${payload.titularDocumento}.`,
      draft: { kind: 'portfolio.create', step: 'correcao', fields },
    },
  };
}
