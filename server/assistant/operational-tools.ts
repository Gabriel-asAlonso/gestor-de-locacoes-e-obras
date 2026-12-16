import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ConflictError, ForbiddenError, ValidationError } from '../common/errors.ts';
import { zodIssuesToDetails } from '../common/zod.ts';
import { logger } from '../common/logger.ts';
import { EVENTS } from '../observability/event-codes.ts';
import type { BusinessOperation } from '../modules/business-routes.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { findProperty, listProperties } from '../properties/properties.service.ts';
import { listPortfolios } from '../portfolios/portfolios.service.ts';
import { listTenants } from '../tenants/tenants.service.ts';
import { listUnits } from '../units/units.service.ts';
import { domains } from '../../db/domains.ts';
import { buildRentalIncomeReport, parseReportPeriod } from './reports.service.ts';
import { buildCashflowReport, buildFinancialReport, buildPortfolioPositionReport, buildWorkCostReport, type FinancialReportKind } from './financial-reports.service.ts';
import type { AssistantAnswer } from './assistant.service.ts';
import { createTabularRegistration } from './tabular-registration.ts';
import { createPropertyImageUploads } from './property-image-uploads.ts';
import { createFinancialDocumentUploads } from './financial-document-uploads.ts';

export type AgentSession = {
  userId: string;
  sessionId: string;
  permissions: readonly string[];
  dispatch: (path: string, init: RequestInit) => Promise<Response>;
};

type Fields = Record<string, unknown>;
type RouteInput = { params: Fields; query: Fields; body: Fields };
type PendingOperation = {
  key: string;
  input: RouteInput;
  userId: string;
  sessionId: string;
  expiresAt: number;
};
type PendingRegistration = Omit<PendingOperation, 'input'>;

const routeArgs = z.strictObject({
  operacao: z.string(),
  parametros: z.string(),
  filtros: z.string(),
  dados: z.string(),
});
const operationArg = z.strictObject({ operacao: z.string() });
const incomeArgs = z.strictObject({ imovelId: z.uuid(), inicio: z.string(), fim: z.string() });
const fieldsSchema = z.record(z.string(), z.unknown());
const reportPermissions = [PERMISSIONS.IMOVEIS_LER, PERMISSIONS.COBRANCAS_LER, PERMISSIONS.RECEBIMENTOS_LER];
const templatePermissions = [PERMISSIONS.IMOVEIS_LER, PERMISSIONS.CARTEIRAS_LER, PERMISSIONS.IMOVEIS_CRIAR];

function tool(name: string, description: string, properties: Record<string, { type: 'string'; description?: string; enum?: string[] }>) {
  return {
    type: 'function', name, description, strict: true,
    parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
  };
}

const routeProperties = {
  operacao: { type: 'string', description: 'Método e caminho da operação.' },
  parametros: { type: 'string', description: 'IDs em JSON ou "{}".' },
  filtros: { type: 'string', description: 'Filtros em JSON ou "{}".' },
  dados: { type: 'string', description: 'Campos em JSON ou "{}".' },
} as const;

function allowed(session: AgentSession, permissions: readonly string[]) {
  return permissions.every(permission => session.permissions.includes(permission));
}

function parseFields(json: string) {
  if (json.length > 12_000) throw new ValidationError('A operação excedeu o limite de dados por mensagem.');
  try {
    return fieldsSchema.parse(JSON.parse(json));
  } catch {
    throw new ValidationError('Os parâmetros, filtros e dados devem ser objetos JSON.');
  }
}

function validateRoute(operation: BusinessOperation, input: RouteInput) {
  for (const part of ['params', 'query', 'body'] as const) {
    const schema = operation.schemas[part];
    if (!schema) {
      if (Object.keys(input[part]).length) throw new ValidationError('A operação não aceita estes campos: ' + part);
      continue;
    }
    const values = part === 'query'
      ? Object.fromEntries(Object.entries(input.query).map(([key, value]) => [key, String(value)]))
      : input[part];
    const parsed = schema.safeParse(values);
    if (!parsed.success) throw new ValidationError('Confira os dados da operação.', zodIssuesToDetails(parsed.error));
  }
}

async function callRoute(operation: BusinessOperation, input: RouteInput, session: AgentSession, expectedUpdatedAt?: string) {
  validateRoute(operation, input);
  const path = operation.path.replace(/:([a-zA-Z]\w*)/g, (_, key: string) => encodeURIComponent(String(input.params[key])));
  const query = new URLSearchParams(Object.entries(input.query).map(([key, value]) => [key, String(value)]));
  const response = await session.dispatch(path + (query.size ? '?' + query : ''), {
    method: operation.method,
    ...(operation.schemas.body ? {
      headers: { 'Content-Type': 'application/json', ...(expectedUpdatedAt && { 'If-Match': '"' + expectedUpdatedAt + '"' }) },
      body: JSON.stringify(input.body),
    } : {}),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = z.object({ error: z.object({ message: z.string() }) }).safeParse(data);
    throw new ValidationError(failure.success && response.status < 500 ? failure.data.error.message : 'Não foi possível concluir a operação do sistema.');
  }
  return data;
}

const privateField = /senha|credencial|token|secret|armazenamento|hash|^(titularDocumento|documento|cpf|cnpj)$/i;
function limitResult(value: unknown, depth = 0): unknown {
  if (depth > 8) return null;
  if (typeof value === 'string') return value.slice(0, 600);
  if (Array.isArray(value)) return value.slice(0, 12).map(item => limitResult(item, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !privateField.test(key))
      .map(([key, item]) => [key, limitResult(item, depth + 1)]));
  }
  return value;
}

function visibleResult(value: unknown) {
  const collection = Array.isArray(value) ? value : (value as { data?: unknown } | null)?.data;
  if (!Array.isArray(collection)) return limitResult(value);
  const pagination = (value as { pagination?: { total?: number } } | null)?.pagination;
  return { total: pagination?.total ?? collection.length, mostrados: Math.min(collection.length, 12), dados: limitResult(collection) };
}

const fieldLabels: Record<string, string> = {
  nome: 'Nome', titularNome: 'Titular', titularDocumento: 'CPF ou CNPJ do titular',
  endereco: 'Endereço', enderecoCobranca: 'Endereço de cobrança', carteiraId: 'Carteira',
  imovelId: 'Imóvel', unidadeIds: 'Unidades', locatarioId: 'Locatário', obraId: 'Obra',
  fornecedorId: 'Fornecedor', categoriaId: 'Categoria', cobrancaId: 'Cobrança',
  titular: 'Titular', valor: 'Valor', descricao: 'Descrição', observacoes: 'Observações',
};

const resourceLabels: Record<string, string> = {
  imoveis: 'imóveis', locatarios: 'locatários', imobiliarias: 'imobiliárias', cobrancas: 'cobranças',
  negociacoes: 'negociações', socios: 'sócios', diario: 'diário', contratacoes: 'contratações',
};

function friendlyField(field: string) {
  return fieldLabels[field] ?? field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase());
}

function printValue(value: unknown, names: ReadonlyMap<string, string>): string {
  if (value === null) return 'Em branco';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'string') return names.get(value) ?? value;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(item => printValue(item, names)).join(' | ');
  if (value && typeof value === 'object') {
    return Object.entries(value).map(([key, item]) => friendlyField(key) + ': ' + printValue(item, names)).join(' | ');
  }
  return '';
}

function rememberReferences(value: unknown, names: Map<string, string>) {
  if (!value || typeof value !== 'object') return;
  const item = value as Fields;
  const label = [item['codigo'] ?? item['code'], item['nome'] ?? item['name'] ?? item['titulo'] ?? item['razaoSocial'] ?? item['descricao']]
    .filter(entry => typeof entry === 'string' && entry).join(' · ');
  if (typeof item['id'] === 'string') names.set(item['id'], label || item['id']);
  for (const nested of Object.values(item)) rememberReferences(nested, names);
}

// Referências (IDs já consultados) ficam lembradas por sessão durante alguns minutos,
// para que uma edição possa apontar um registro mostrado em um turno anterior sem
// forçar nova consulta. O limite de tempo e o vínculo à sessão preservam a segurança.
const REFERENCE_TTL_MS = 15 * 60_000;

export function createOperationalTools(operations: ReadonlyMap<string, BusinessOperation>) {
  const pending = new Map<string, PendingOperation>();
  const registrations = new Map<string, PendingRegistration>();
  const sessionReferences = new Map<string, { names: Map<string, string>; expiresAt: number }>();
  const propertyImages = createPropertyImageUploads();
  const financialDocs = createFinancialDocumentUploads();
  const tabular = createTabularRegistration(operations, (operation, params, query, body, session) =>
    callRoute(operation, { params, query, body }, session));
  const schemasByOperation = new Map([...operations].map(([key, operation]) => [
    key, Object.fromEntries(Object.entries(operation.schemas).map(([part, schema]) => [
      part, z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }),
    ])),
  ]));
  const operationFor = (key: string, session: AgentSession) => {
    const operation = operations.get(key);
    if (!operation || !allowed(session, [operation.permission])) {
      throw new ForbiddenError('Esta operação não está disponível para sua conta.');
    }
    return operation;
  };

  function referencesFor(session: AgentSession) {
    const key = session.userId + ':' + session.sessionId;
    const now = Date.now();
    for (const [stored, entry] of sessionReferences) if (entry.expiresAt <= now) sessionReferences.delete(stored);
    const existing = sessionReferences.get(key);
    if (existing && existing.expiresAt > now) {
      existing.expiresAt = now + REFERENCE_TTL_MS;
      return existing.names;
    }
    const names = new Map<string, string>();
    sessionReferences.set(key, { names, expiresAt: now + REFERENCE_TTL_MS });
    return names;
  }

  function take(token: string, session: AgentSession) {
    const plan = pending.get(token);
    if (!plan || plan.expiresAt <= Date.now()) throw new ConflictError('A proposta expirou. Peça ao assistente para preparar novamente.');
    if (plan.userId !== session.userId || plan.sessionId !== session.sessionId) throw new ForbiddenError('A proposta pertence a outra sessão.');
    pending.delete(token);
    return plan;
  }

  function registerProposal(operation: BusinessOperation, input: RouteInput, session: AgentSession, fields: Array<{ label: string; value: string }>, title?: string) {
    const token = randomUUID();
    const durationMs = 5 * 60_000;
    pending.set(token, { key: operation.key, input, userId: session.userId, sessionId: session.sessionId, expiresAt: Date.now() + durationMs });
    setTimeout(() => pending.delete(token), durationMs).unref();
    const resource = operation.path.split('/').filter(part => part && !part.startsWith(':'))
      .map(part => resourceLabels[part] ?? part.replaceAll('-', ' ')).join(' / ');
    return { token, title: title ?? ((operation.method === 'PATCH' ? 'Atualizar registro em ' : 'Salvar em ') + resource), fields };
  }

  function proposalFor(operation: BusinessOperation, input: RouteInput, session: AgentSession, names = new Map<string, string>()) {
    const fields = [
      ...Object.entries(input.params).map(([key, value]) => ({ label: key === 'id' ? 'Registro' : friendlyField(key), value: printValue(value, names) })),
      ...Object.entries(input.body).map(([key, value]) => ({ label: friendlyField(key), value: printValue(value, names) })),
    ];
    return registerProposal(operation, input, session, fields);
  }

  const normalizeName = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  /** 3.2.1 — montador de contrato guiado: a partir de nomes de imóvel e locatário já existentes, resolve as
   * unidades do imóvel, rateia o aluguel e compõe UM corpo de POST /contratos (atômico), devolvido como
   * proposta confirmável. Não cria imóvel nem locatário — usa os existentes. */
  async function prepareContract(session: AgentSession, rawArgs: unknown) {
    const args = z.strictObject({
      imovel: z.string(), locatario: z.string(), aluguel: z.string(),
      diaVencimento: z.string(), inicio: z.string(), termino: z.string(),
    }).parse(rawArgs);
    for (const [permission, label] of [[PERMISSIONS.IMOVEIS_LER, 'imóveis'], [PERMISSIONS.LOCATARIOS_LER, 'locatários'], [PERMISSIONS.UNIDADES_LER, 'unidades']] as const) {
      if (!allowed(session, [permission])) throw new ForbiddenError(`Para montar o contrato preciso consultar ${label}, mas sua conta não tem essa permissão.`);
    }
    const operation = operationFor('POST /contratos', session);

    const properties = (await listProperties({ sortBy: 'nome', sortOrder: 'asc' })).data;
    const propertyMatches = properties.filter(item => normalizeName(item.nome) === normalizeName(args.imovel));
    if (!propertyMatches.length) throw new ValidationError(properties.length ? `Não encontrei um imóvel ativo chamado “${args.imovel}”. Imóveis disponíveis: ${properties.slice(0, 20).map(item => item.nome).join('; ')}.` : 'Não há imóveis ativos cadastrados.');
    if (propertyMatches.length > 1) throw new ValidationError(`Há mais de um imóvel chamado “${args.imovel}”. Especifique qual (por exemplo, pelo código).`);
    const property = propertyMatches[0]!;

    const tenants = (await listTenants({ sortBy: 'nome', sortOrder: 'asc' })).data;
    const tenantMatches = tenants.filter(item => normalizeName(item.nome) === normalizeName(args.locatario));
    if (!tenantMatches.length) throw new ValidationError(tenants.length ? `Não encontrei um locatário ativo chamado “${args.locatario}”. Locatários disponíveis: ${tenants.slice(0, 20).map(item => item.nome).join('; ')}.` : 'Não há locatários ativos cadastrados.');
    if (tenantMatches.length > 1) throw new ValidationError(`Há mais de um locatário chamado “${args.locatario}”. Especifique qual (por exemplo, pelo código).`);
    const tenant = tenantMatches[0]!;

    const units = (await listUnits({ imovelId: property.id, sortBy: 'nome', sortOrder: 'asc' })).data;
    if (!units.length) throw new ValidationError(`O imóvel “${property.nome}” não tem unidades ativas. Cadastre ao menos uma unidade antes de criar o contrato.`);

    if (!/^\d+(\.\d{1,2})?$/.test(args.aluguel.trim())) throw new ValidationError('Informe o aluguel mensal no formato 0.00 (ponto decimal).');
    const totalCents = Math.round(Number(args.aluguel) * 100);
    if (totalCents <= 0) throw new ValidationError('O aluguel mensal deve ser maior que zero.');
    const diaVencimento = Number(args.diaVencimento);
    if (!Number.isInteger(diaVencimento) || diaVencimento < 1 || diaVencimento > 31) throw new ValidationError('Informe o dia de vencimento entre 1 e 31.');
    for (const [value, label] of [[args.inicio, 'início'], [args.termino, 'término']] as const) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) throw new ValidationError(`Informe a data de ${label} no formato AAAA-MM-DD.`);
    }
    if (args.termino.trim() < args.inicio.trim()) throw new ValidationError('O término deve ser posterior ao início.');

    const base = Math.floor(totalCents / units.length);
    const remainder = totalCents - base * units.length;
    const allocation = units.map((unit, index) => ({ unidadeId: unit.id, aluguelMensal: ((base + (index < remainder ? 1 : 0)) / 100).toFixed(2) }));
    const aluguelMensal = (totalCents / 100).toFixed(2);
    const body = {
      imovelId: property.id, locatarioId: tenant.id, unidadeIds: units.map(unit => unit.id),
      alugueisPorUnidade: allocation, encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }],
      inicio: args.inicio.trim(), terminoPrevisto: args.termino.trim(), aluguelMensal, diaVencimento,
    };
    const input: RouteInput = { params: {}, query: {}, body };
    validateRoute(operation, input);

    const brl = (cents: number) => 'R$ ' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    const fields = [
      { label: 'Imóvel', value: property.nome },
      { label: 'Locatário', value: tenant.nome },
      { label: units.length === 1 ? 'Unidade' : 'Unidades', value: units.map(unit => unit.nome).join(', ') },
      { label: 'Aluguel mensal', value: brl(totalCents) },
      { label: 'Vencimento', value: `todo dia ${diaVencimento}` },
      { label: 'Vigência', value: `${args.inicio.trim()} a ${args.termino.trim()}` },
      ...(units.length > 1 ? [{ label: 'Rateio por unidade', value: units.map((unit, index) => `${unit.nome}: ${allocation[index]!.aluguelMensal}`).join(' | ') }] : []),
    ];
    return {
      operationProposal: registerProposal(operation, input, session, fields, `Criar contrato · ${property.nome}`),
      answer: 'Montei o contrato com as unidades do imóvel. Confira o resumo e confirme — nada será salvo até você confirmar.',
    };
  }

  /** 3.2.2 — montador de imóvel: cadastra o imóvel e as suas unidades iniciais numa única confirmação atômica,
   * localizando a carteira pelo nome. Reusa a máquina de proposta para o POST /imoveis/com-unidades. */
  async function prepareProperty(session: AgentSession, rawArgs: unknown) {
    const args = z.strictObject({
      carteira: z.string(), nome: z.string(), endereco: z.string(),
      tipo: z.string().optional(), unidades: z.string(),
    }).parse(rawArgs);
    if (!allowed(session, [PERMISSIONS.UNIDADES_CRIAR])) throw new ForbiddenError('Para cadastrar o imóvel com unidades você também precisa da permissão de criar unidades.');
    if (!allowed(session, [PERMISSIONS.CARTEIRAS_LER])) throw new ForbiddenError('Para localizar a carteira preciso da permissão de leitura de carteiras.');
    const operation = operationFor('POST /imoveis/com-unidades', session);

    const portfolios = (await listPortfolios({ sortBy: 'nome', sortOrder: 'asc' })).data;
    const matches = portfolios.filter(item => normalizeName(item.nome) === normalizeName(args.carteira));
    if (!matches.length) throw new ValidationError(portfolios.length ? `Não encontrei uma carteira ativa chamada “${args.carteira}”. Carteiras disponíveis: ${portfolios.slice(0, 20).map(item => item.nome).join('; ')}.` : 'Não há carteiras ativas cadastradas.');
    if (matches.length > 1) throw new ValidationError(`Há mais de uma carteira chamada “${args.carteira}”. Especifique qual (por exemplo, pelo código).`);
    const portfolio = matches[0]!;

    let parsedUnits: unknown;
    try { parsedUnits = JSON.parse(args.unidades); }
    catch { throw new ValidationError('Envie as unidades como uma lista JSON, por exemplo: [{"nome":"Sala 1","areaPrivativa":"30.00"}].'); }
    if (!Array.isArray(parsedUnits) || !parsedUnits.length) throw new ValidationError('Informe ao menos uma unidade na lista.');

    const body: Record<string, unknown> = {
      carteiraId: portfolio.id, nome: args.nome, endereco: args.endereco, unidades: parsedUnits,
      ...(args.tipo ? { tipo: args.tipo } : {}),
    };
    const input: RouteInput = { params: {}, query: {}, body };
    validateRoute(operation, input);

    const unitList = parsedUnits as Array<{ nome: string; areaPrivativa: string; tipo?: string }>;
    const fields = [
      { label: 'Carteira', value: portfolio.nome },
      { label: 'Imóvel', value: args.nome },
      { label: 'Endereço', value: args.endereco },
      ...(args.tipo ? [{ label: 'Tipo', value: args.tipo }] : []),
      { label: unitList.length === 1 ? 'Unidade' : `Unidades (${unitList.length})`, value: unitList.map(unit => `${unit.nome} · ${unit.areaPrivativa} m²`).join(' | ') },
    ];
    return {
      operationProposal: registerProposal(operation, input, session, fields, `Criar imóvel · ${args.nome}`),
      answer: 'Montei o imóvel com as unidades. Confira o resumo e confirme — nada será salvo até você confirmar.',
    };
  }

  /** 3.2.3 — implantação completa: cria o imóvel, as suas unidades e o contrato de locação (com o aluguel
   * rateado pelas unidades) numa ÚNICA confirmação atômica. Carteira e locatário devem já existir (resolvidos
   * pelo nome). Reusa a máquina de proposta para o POST /contratos/com-imovel. */
  async function prepareDeployment(session: AgentSession, rawArgs: unknown) {
    const args = z.strictObject({
      carteira: z.string(), nome: z.string(), endereco: z.string(), tipo: z.string().optional(), unidades: z.string(),
      locatario: z.string(), aluguel: z.string(), diaVencimento: z.string(), inicio: z.string(), termino: z.string(),
    }).parse(rawArgs);
    for (const [permission, label] of [[PERMISSIONS.UNIDADES_CRIAR, 'unidades'], [PERMISSIONS.CARTEIRAS_LER, 'carteiras'], [PERMISSIONS.LOCATARIOS_LER, 'locatários']] as const) {
      if (!allowed(session, [permission])) throw new ForbiddenError(`Para a implantação completa preciso da permissão de ${label}, mas sua conta não a possui.`);
    }
    const operation = operationFor('POST /contratos/com-imovel', session);

    const portfolios = (await listPortfolios({ sortBy: 'nome', sortOrder: 'asc' })).data;
    const portfolioMatches = portfolios.filter(item => normalizeName(item.nome) === normalizeName(args.carteira));
    if (!portfolioMatches.length) throw new ValidationError(portfolios.length ? `Não encontrei uma carteira ativa chamada “${args.carteira}”. Carteiras disponíveis: ${portfolios.slice(0, 20).map(item => item.nome).join('; ')}.` : 'Não há carteiras ativas cadastradas.');
    if (portfolioMatches.length > 1) throw new ValidationError(`Há mais de uma carteira chamada “${args.carteira}”. Especifique qual (por exemplo, pelo código).`);
    const portfolio = portfolioMatches[0]!;

    const tenants = (await listTenants({ sortBy: 'nome', sortOrder: 'asc' })).data;
    const tenantMatches = tenants.filter(item => normalizeName(item.nome) === normalizeName(args.locatario));
    if (!tenantMatches.length) throw new ValidationError(tenants.length ? `Não encontrei um locatário ativo chamado “${args.locatario}”. Locatários disponíveis: ${tenants.slice(0, 20).map(item => item.nome).join('; ')}.` : 'Não há locatários ativos cadastrados.');
    if (tenantMatches.length > 1) throw new ValidationError(`Há mais de um locatário chamado “${args.locatario}”. Especifique qual (por exemplo, pelo código).`);
    const tenant = tenantMatches[0]!;

    let parsedUnits: unknown;
    try { parsedUnits = JSON.parse(args.unidades); }
    catch { throw new ValidationError('Envie as unidades como uma lista JSON, por exemplo: [{"nome":"Sala 1","areaPrivativa":"30.00"}].'); }
    if (!Array.isArray(parsedUnits) || !parsedUnits.length) throw new ValidationError('Informe ao menos uma unidade na lista.');

    if (!/^\d+(\.\d{1,2})?$/.test(args.aluguel.trim())) throw new ValidationError('Informe o aluguel mensal no formato 0.00 (ponto decimal).');
    const diaVencimento = Number(args.diaVencimento);
    if (!Number.isInteger(diaVencimento) || diaVencimento < 1 || diaVencimento > 31) throw new ValidationError('Informe o dia de vencimento entre 1 e 31.');

    const body: Record<string, unknown> = {
      carteiraId: portfolio.id, nome: args.nome, endereco: args.endereco, unidades: parsedUnits,
      ...(args.tipo ? { tipo: args.tipo } : {}),
      locatarioId: tenant.id, inicio: args.inicio.trim(), terminoPrevisto: args.termino.trim(),
      aluguelMensal: args.aluguel.trim(), diaVencimento,
    };
    const input: RouteInput = { params: {}, query: {}, body };
    validateRoute(operation, input);

    const unitList = parsedUnits as Array<{ nome: string; areaPrivativa: string }>;
    const totalCents = Math.round(Number(args.aluguel) * 100);
    const base = Math.floor(totalCents / unitList.length);
    const remainder = totalCents - base * unitList.length;
    const brl = (value: number) => 'R$ ' + (value / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    const fields = [
      { label: 'Carteira', value: portfolio.nome },
      { label: 'Imóvel', value: args.nome },
      { label: 'Endereço', value: args.endereco },
      ...(args.tipo ? [{ label: 'Tipo', value: args.tipo }] : []),
      { label: unitList.length === 1 ? 'Unidade' : `Unidades (${unitList.length})`, value: unitList.map(unit => `${unit.nome} · ${unit.areaPrivativa} m²`).join(' | ') },
      { label: 'Locatário', value: tenant.nome },
      { label: 'Aluguel mensal', value: brl(totalCents) },
      { label: 'Vencimento', value: `todo dia ${diaVencimento}` },
      { label: 'Vigência', value: `${args.inicio.trim()} a ${args.termino.trim()}` },
      ...(unitList.length > 1 ? [{ label: 'Rateio por unidade', value: unitList.map((unit, index) => `${unit.nome}: ${((base + (index < remainder ? 1 : 0)) / 100).toFixed(2)}`).join(' | ') }] : []),
    ];
    return {
      operationProposal: registerProposal(operation, input, session, fields, `Implantar imóvel · ${args.nome}`),
      answer: 'Montei a implantação completa: imóvel, unidades e contrato, tudo numa única gravação. Confira o resumo e confirme — nada será salvo até você confirmar.',
    };
  }

  return {
    tabular,
    prepareRegistration(token: string, body: Fields, session: AgentSession) {
      const registration = registrations.get(token);
      if (!registration || registration.expiresAt <= Date.now()) {
        throw new ConflictError('O formulário expirou. Peça novamente o cadastro no chat.');
      }
      if (registration.userId !== session.userId || registration.sessionId !== session.sessionId) {
        throw new ForbiddenError('O formulário pertence a outra sessão.');
      }
      const operation = operationFor(registration.key, session);
      const input = { params: {}, query: {}, body };
      validateRoute(operation, input);
      registrations.delete(token);
      return { operationProposal: proposalFor(operation, input, session), answer: 'Confira os dados antes de confirmar o cadastro.' };
    },
    async confirm(token: string, session: AgentSession) {
      const plan = take(token, session);
      const operation = operationFor(plan.key, session);
      await callRoute(operation, plan.input, session);
      logger.event('info', 'business', EVENTS.ASSISTANT_OPERATION_CONFIRMED, 'Proposta do assistente confirmada e salva.', { operacao: plan.key });
      return { answer: 'Alteração salva no sistema.' };
    },
    cancel(token: string, session: AgentSession) {
      const plan = take(token, session);
      logger.event('info', 'business', EVENTS.ASSISTANT_OPERATION_CANCELLED, 'Proposta do assistente cancelada pelo usuário.', { operacao: plan.key });
    },
    stagePropertyImage(file: File, session: AgentSession) {
      return propertyImages.stage(file, session);
    },
    async confirmPropertyImage(token: string, session: AgentSession) {
      const result = await propertyImages.confirm(token, session);
      return { answer: `Imagem anexada ao imóvel ${result.propertyName}.`, document: result.document };
    },
    cancelPropertyImage(token: string, session: AgentSession) {
      propertyImages.cancel(token, session);
      return { cancelled: true };
    },
    stageFinancialDocument(file: File, session: AgentSession) {
      return financialDocs.stage(file, session);
    },
    readFinancialDocument(token: string, session: AgentSession) {
      return financialDocs.read(token, session);
    },
    cancelFinancialDocument(token: string, session: AgentSession) {
      financialDocs.cancel(token, session);
      return { cancelled: true };
    },
    /** Turns reviewed expense fields into a standard confirmable proposal (POST /despesas),
     * re-checking the writer's permission; nothing is saved until /operations/confirm. */
    prepareExpense(body: Fields, session: AgentSession) {
      const operation = operationFor('POST /despesas', session);
      const input: RouteInput = { params: {}, query: {}, body };
      validateRoute(operation, input);
      return { operationProposal: proposalFor(operation, input, session), answer: 'Confira os dados da despesa antes de confirmar. Nada foi lançado ainda.' };
    },
    forTurn(session: AgentSession, previousToken?: string, imageAttachmentToken?: string) {
      const names = referencesFor(session);
      const imageAttachment = imageAttachmentToken ? propertyImages.describe(imageAttachmentToken, session) : undefined;
      const permitted = [...operations.values()].filter(op => allowed(session, [op.permission]));
      const catalog = permitted.map(op => op.key);
      const resources = [...new Set(catalog.map(key => key.split('/')[1]!).filter(Boolean))];
      const templateCatalog = tabular.catalog(session);
      const updateCatalog = tabular.updateCatalog(session).map(item => item.resource);
      const financialKinds: FinancialReportKind[] = [
        ...(allowed(session, [PERMISSIONS.COBRANCAS_LER]) ? ['recebiveis' as const] : []),
        ...(allowed(session, [PERMISSIONS.DESPESAS_LER]) ? ['pagaveis' as const] : []),
      ];
      const previous = previousToken ? pending.get(previousToken) : undefined;
      const previousProposal = previous && previous.userId === session.userId && previous.sessionId === session.sessionId
        && previous.expiresAt > Date.now()
        ? { operacao: previous.key, parametros: previous.input.params, dados: previous.input.body }
        : null;
      return {
        registrationForm(key: string) {
          if (!templateCatalog.includes(key)) return undefined;
          const { resource, title, columns } = tabular.require(key.slice('POST /'.length), session);
          const token = randomUUID();
          const durationMs = 15 * 60_000;
          registrations.set(token, { key, userId: session.userId, sessionId: session.sessionId, expiresAt: Date.now() + durationMs });
          setTimeout(() => registrations.delete(token), durationMs).unref();
          return { token, title, resource, fields: columns };
        },
        resources,
        templateCatalog,
        updateCatalog,
        imageAttachment,
        previousProposal,
        tools: [
          tool('explorar_operacoes', 'Lista as operações atuais do sistema permitidas para esta conta. Use para descobrir como atender pedidos de consulta, criação ou edição.', {}),
          tool('descrever_operacao', 'Mostra o contrato completo da operação.', { operacao: routeProperties.operacao }),
          tool('consultar_sistema', 'Consulta registros reais por GET.', routeProperties),
          tool('preparar_alteracao', 'Prepara uma gravação para confirmação humana.', routeProperties),
          ...(templateCatalog.length ? [tool('montar_planilha', 'Gera um Excel em branco quando o usuário pede um modelo para criar novos registros.', { operacao: routeProperties.operacao })] : []),
          ...(updateCatalog.length ? [tool('anexar_planilha_para_atualizar', 'Pede o envio de uma planilha existente para atualizar registros e preparar a confirmação.', {
            recurso: { type: 'string', enum: updateCatalog },
          })] : []),
          ...(allowed(session, reportPermissions) ? [tool('relatorio_aluguel', 'Calcula aluguel e recebimentos de um imóvel no período.', {
            imovelId: { type: 'string' }, inicio: { type: 'string', description: 'Mês inicial no formato AAAA-MM.' }, fim: { type: 'string', description: 'Mês final, inclusive, no formato AAAA-MM.' },
          })] : []),
          ...(financialKinds.length ? [tool('relatorio_financeiro', 'Resume valores em aberto: recebíveis (cobranças a receber) ou pagáveis (contas a pagar), com total, vencido, a vencer e os maiores saldos.', {
            tipo: { type: 'string', enum: financialKinds },
          })] : []),
          ...(allowed(session, [PERMISSIONS.COBRANCAS_LER]) ? [tool('relatorio_carteiras', 'Posição de recebíveis em aberto agrupada por carteira, com total e vencido de cada uma.', {})] : []),
          ...(allowed(session, [PERMISSIONS.RECEBIMENTOS_LER, PERMISSIONS.DESPESAS_LER]) ? [tool('relatorio_fluxo_caixa', 'Fluxo de caixa realizado no período: entradas (recebimentos) e saídas (pagamentos), mês a mês.', {
            inicio: { type: 'string', description: 'Mês inicial no formato AAAA-MM.' }, fim: { type: 'string', description: 'Mês final, inclusive, no formato AAAA-MM.' },
          })] : []),
          ...(allowed(session, [PERMISSIONS.OBRAS_LER]) ? [tool('relatorio_custo_obra', 'Custo e caixa de uma obra: equipe, contratado, pago, pendente, aportes e caixa disponível. Consulte as obras primeiro para obter o ID.', {
            obraId: { type: 'string', description: 'ID da obra identificada na consulta ao sistema.' },
          })] : []),
          ...(allowed(session, [PERMISSIONS.CONTRATOS_CRIAR]) ? [tool('preparar_contrato', 'Monta um contrato de locação a partir de um imóvel e um locatário JÁ cadastrados (pelo nome), rateando o aluguel pelas unidades do imóvel e gerando uma única confirmação. Pergunte ao usuário imóvel, locatário, aluguel mensal, dia de vencimento, início e término antes de usar; não cria imóvel nem locatário novos.', {
            imovel: { type: 'string', description: 'Nome do imóvel já cadastrado.' },
            locatario: { type: 'string', description: 'Nome do locatário já cadastrado.' },
            aluguel: { type: 'string', description: 'Aluguel mensal total no formato 0.00.' },
            diaVencimento: { type: 'string', description: 'Dia de vencimento, de 1 a 31.' },
            inicio: { type: 'string', description: 'Início da vigência em AAAA-MM-DD.' },
            termino: { type: 'string', description: 'Término previsto em AAAA-MM-DD.' },
          })] : []),
          ...(allowed(session, [PERMISSIONS.IMOVEIS_CRIAR, PERMISSIONS.UNIDADES_CRIAR]) ? [tool('preparar_imovel', 'Cadastra um imóvel novo junto com as suas unidades iniciais, numa única confirmação atômica (sem imóvel órfão). Pergunte ao usuário a carteira (já cadastrada), o nome e o endereço do imóvel e a lista de unidades (nome e área privativa de cada uma) antes de usar.', {
            carteira: { type: 'string', description: 'Nome da carteira já cadastrada que vai conter o imóvel.' },
            nome: { type: 'string', description: 'Nome do imóvel.' },
            endereco: { type: 'string', description: 'Endereço do imóvel.' },
            tipo: { type: 'string', enum: [...domains.imovel], description: 'Tipo do imóvel (opcional).' },
            unidades: { type: 'string', description: 'Lista JSON das unidades, por exemplo: [{"nome":"Sala 1","areaPrivativa":"30.00","tipo":"sala_comercial"}]. A área privativa usa ponto decimal.' },
          })] : []),
          ...(allowed(session, [PERMISSIONS.CONTRATOS_CRIAR, PERMISSIONS.IMOVEIS_CRIAR, PERMISSIONS.UNIDADES_CRIAR]) ? [tool('preparar_implantacao', 'Implantação completa: cadastra um imóvel novo, as suas unidades e o contrato de locação para um locatário já existente, tudo numa única confirmação atômica. Pergunte a carteira e o locatário (ambos já cadastrados), o nome e o endereço do imóvel, a lista de unidades (nome e área de cada uma), o aluguel mensal total, o dia de vencimento e as datas de início e término antes de usar.', {
            carteira: { type: 'string', description: 'Nome da carteira já cadastrada que vai conter o imóvel.' },
            nome: { type: 'string', description: 'Nome do imóvel.' },
            endereco: { type: 'string', description: 'Endereço do imóvel.' },
            tipo: { type: 'string', enum: [...domains.imovel], description: 'Tipo do imóvel (opcional).' },
            unidades: { type: 'string', description: 'Lista JSON das unidades, por exemplo: [{"nome":"Sala 1","areaPrivativa":"30.00"}].' },
            locatario: { type: 'string', description: 'Nome do locatário já cadastrado.' },
            aluguel: { type: 'string', description: 'Aluguel mensal total do contrato, no formato 0.00.' },
            diaVencimento: { type: 'string', description: 'Dia de vencimento, de 1 a 31.' },
            inicio: { type: 'string', description: 'Início da vigência em AAAA-MM-DD.' },
            termino: { type: 'string', description: 'Término previsto em AAAA-MM-DD.' },
          })] : []),
          ...(allowed(session, templatePermissions) ? [tool('modelo_imoveis', 'Oferece um arquivo Excel para cadastrar vários imóveis.', {})] : []),
          ...(imageAttachment ? [tool('preparar_anexo_imagem_imovel', 'Prepara, sem gravar, o anexo da imagem enviada ao imóvel consultado. Só use após consultar e identificar o imóvel; o sistema pedirá confirmação antes de salvar.', {
            imovelId: { type: 'string', description: 'ID do imóvel identificado na consulta ao sistema.' },
          })] : []),
        ],
        async run(name: string, args: unknown): Promise<{ result?: unknown; answer?: Partial<AssistantAnswer> }> {
          if (name === 'preparar_anexo_imagem_imovel') {
            if (!imageAttachmentToken || !imageAttachment) throw new ValidationError('Anexe uma imagem antes de preparar o vínculo.');
            const { imovelId } = z.strictObject({ imovelId: z.uuid() }).parse(args);
            if (!names.has(imovelId)) throw new ValidationError('Consulte primeiro os imóveis para identificar o destino da imagem.');
            return { answer: {
              answer: 'Preparei o anexo. Confira o imóvel e confirme antes de salvar.',
              propertyImageProposal: await propertyImages.prepare(imageAttachmentToken, imovelId, session),
            } };
          }
          if (name === 'montar_planilha') {
            const key = operationArg.parse(args).operacao;
            if (!templateCatalog.includes(key)) throw new ValidationError('Escolha um cadastro da lista cadastros_com_planilha.');
            const registration = tabular.require(key.slice('POST /'.length), session);
            return { answer: {
              registrationTemplate: { resource: registration.resource, title: registration.title },
            } };
          }
          if (name === 'anexar_planilha_para_atualizar') {
            const { recurso } = z.object({ recurso: z.string() }).parse(args);
            if (!updateCatalog.includes(recurso)) throw new ForbiddenError('A edição deste cadastro por planilha não está disponível para sua conta.');
            return { answer: {
              spreadsheetUpdate: { resource: recurso },
            } };
          }
          if (name === 'modelo_imoveis' && allowed(session, templatePermissions)) {
            return { answer: { propertyTemplateRequested: true } };
          }
          if (name === 'relatorio_aluguel' && allowed(session, reportPermissions)) {
            const request = incomeArgs.parse(args);
            if (![request.inicio, request.fim].every(month => /^\d{4}-(0[1-9]|1[0-2])$/.test(month))) {
              throw new ValidationError('Informe o início e o fim no formato AAAA-MM.');
            }
            const range = parseReportPeriod(request.inicio + ' a ' + request.fim);
            if (!range || range.startMonth > range.endMonth) throw new ValidationError('Confira a ordem das datas do relatório.');
            const property = await findProperty(request.imovelId);
            if (!property) throw new ValidationError('Consulte o cadastro para localizar o imóvel.');
            const report = await buildRentalIncomeReport(property.id, property.nome, range.startMonth, range.endMonth);
            return { answer: { incomeReport: report } };
          }
          if (name === 'relatorio_financeiro' && financialKinds.length) {
            const { tipo } = z.strictObject({ tipo: z.enum(['recebiveis', 'pagaveis']) }).parse(args);
            if (!financialKinds.includes(tipo)) throw new ForbiddenError('Este relatório não está disponível para sua conta.');
            return { answer: { financialReport: await buildFinancialReport(tipo) } };
          }
          if (name === 'relatorio_carteiras' && allowed(session, [PERMISSIONS.COBRANCAS_LER])) {
            return { answer: { portfolioPositionReport: await buildPortfolioPositionReport() } };
          }
          if (name === 'relatorio_fluxo_caixa' && allowed(session, [PERMISSIONS.RECEBIMENTOS_LER, PERMISSIONS.DESPESAS_LER])) {
            const { inicio, fim } = z.strictObject({ inicio: z.string(), fim: z.string() }).parse(args);
            if (![inicio, fim].every(month => /^\d{4}-(0[1-9]|1[0-2])$/.test(month))) {
              throw new ValidationError('Informe o início e o fim no formato AAAA-MM.');
            }
            if (inicio > fim) throw new ValidationError('Confira a ordem das datas do relatório.');
            return { answer: { cashflowReport: await buildCashflowReport(inicio, fim) } };
          }
          if (name === 'relatorio_custo_obra' && allowed(session, [PERMISSIONS.OBRAS_LER])) {
            const { obraId } = z.strictObject({ obraId: z.uuid() }).parse(args);
            if (!names.has(obraId)) throw new ValidationError('Consulte primeiro as obras para identificar o ID da obra.');
            return { answer: { workCostReport: await buildWorkCostReport(obraId) } };
          }
          if (name === 'preparar_contrato' && allowed(session, [PERMISSIONS.CONTRATOS_CRIAR])) {
            const prepared = await prepareContract(session, args);
            return { answer: { answer: prepared.answer, operationProposal: prepared.operationProposal } };
          }
          if (name === 'preparar_imovel' && allowed(session, [PERMISSIONS.IMOVEIS_CRIAR, PERMISSIONS.UNIDADES_CRIAR])) {
            const prepared = await prepareProperty(session, args);
            return { answer: { answer: prepared.answer, operationProposal: prepared.operationProposal } };
          }
          if (name === 'preparar_implantacao' && allowed(session, [PERMISSIONS.CONTRATOS_CRIAR, PERMISSIONS.IMOVEIS_CRIAR, PERMISSIONS.UNIDADES_CRIAR])) {
            const prepared = await prepareDeployment(session, args);
            return { answer: { answer: prepared.answer, operationProposal: prepared.operationProposal } };
          }
          if (name === 'explorar_operacoes') {
            return { result: permitted.map(operation => operation.key) };
          }
          if (name === 'descrever_operacao') {
            const operation = operationFor(operationArg.parse(args).operacao, session);
            return { result: schemasByOperation.get(operation.key) };
          }
          const request = routeArgs.parse(args);
          const operation = operationFor(request.operacao, session);
          const input = { params: parseFields(request.parametros), query: parseFields(request.filtros), body: parseFields(request.dados) };
          if (name === 'consultar_sistema' && operation.method === 'GET') {
            const data = await callRoute(operation, input, session);
            const result = visibleResult(data);
            if (JSON.stringify(result).length > 24_000) throw new ValidationError('A consulta trouxe muitos detalhes. Use filtros mais específicos.');
            rememberReferences(result, names);
            return { result };
          }
          if (name !== 'preparar_alteracao' || operation.method === 'GET') throw new ForbiddenError('Ferramenta incompatível com a operação solicitada.');
          validateRoute(operation, input);
          for (const id of Object.values(input.params)) {
            if (typeof id !== 'string' || !names.has(id)) {
              throw new ValidationError('Consulte primeiro o registro para identificar o alvo com segurança.');
            }
          }
          if (previousToken && previousProposal) pending.delete(previousToken);
          return { answer: {
            answer: 'Confira o que será salvo. Você pode confirmar, corrigir ou cancelar.',
            operationProposal: proposalFor(operation, input, session, names),
          } };
        },
      };
    },
  };
}

export type OperationalTools = ReturnType<typeof createOperationalTools>;
export type OperationalTurn = ReturnType<OperationalTools['forTurn']>;
