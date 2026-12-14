import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ConflictError, ForbiddenError, ValidationError } from '../common/errors.ts';
import { zodIssuesToDetails } from '../common/zod.ts';
import type { BusinessOperation } from '../modules/business-routes.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { findProperty } from '../properties/properties.service.ts';
import { buildRentalIncomeReport, parseReportPeriod } from './reports.service.ts';
import type { AssistantAnswer } from './assistant.service.ts';
import { createTabularRegistration } from './tabular-registration.ts';
import { createPropertyImageUploads } from './property-image-uploads.ts';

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

export function createOperationalTools(operations: ReadonlyMap<string, BusinessOperation>) {
  const pending = new Map<string, PendingOperation>();
  const registrations = new Map<string, PendingRegistration>();
  const propertyImages = createPropertyImageUploads();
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

  function take(token: string, session: AgentSession) {
    const plan = pending.get(token);
    if (!plan || plan.expiresAt <= Date.now()) throw new ConflictError('A proposta expirou. Peça ao assistente para preparar novamente.');
    if (plan.userId !== session.userId || plan.sessionId !== session.sessionId) throw new ForbiddenError('A proposta pertence a outra sessão.');
    pending.delete(token);
    return plan;
  }

  function proposalFor(operation: BusinessOperation, input: RouteInput, session: AgentSession, names = new Map<string, string>()) {
    const fields = [
      ...Object.entries(input.params).map(([key, value]) => ({ label: key === 'id' ? 'Registro' : friendlyField(key), value: printValue(value, names) })),
      ...Object.entries(input.body).map(([key, value]) => ({ label: friendlyField(key), value: printValue(value, names) })),
    ];
    const token = randomUUID();
    const durationMs = 5 * 60_000;
    pending.set(token, { key: operation.key, input, userId: session.userId, sessionId: session.sessionId, expiresAt: Date.now() + durationMs });
    setTimeout(() => pending.delete(token), durationMs).unref();
    const resource = operation.path.split('/').filter(part => part && !part.startsWith(':'))
      .map(part => resourceLabels[part] ?? part.replaceAll('-', ' ')).join(' / ');
    const title = (operation.method === 'PATCH' ? 'Atualizar registro em ' : 'Salvar em ') + resource;
    return { token, title, fields };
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
      return { answer: 'Alteração salva no sistema.' };
    },
    cancel(token: string, session: AgentSession) {
      take(token, session);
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
    forTurn(session: AgentSession, previousToken?: string, imageAttachmentToken?: string) {
      const names = new Map<string, string>();
      const imageAttachment = imageAttachmentToken ? propertyImages.describe(imageAttachmentToken, session) : undefined;
      const permitted = [...operations.values()].filter(op => allowed(session, [op.permission]));
      const catalog = permitted.map(op => op.key);
      const resources = [...new Set(catalog.map(key => key.split('/')[1]!).filter(Boolean))];
      const templateCatalog = tabular.catalog(session);
      const updateCatalog = tabular.updateCatalog(session).map(item => item.resource);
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
