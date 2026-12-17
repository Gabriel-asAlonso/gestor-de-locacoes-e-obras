import { Hono } from 'hono';
import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { AppEnv } from '../common/types.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { ok, created, collection } from '../common/http.ts';
import { ForbiddenError, TooManyRequestsError } from '../common/errors.ts';
import { readJson, readParams } from '../common/validation.ts';
import { isMasterRole } from '../roles/roles.ts';
import { assistantChatSchema, documentExpenseSchema, escalationCreateSchema, escalationIdSchema, escalationReplySchema, escalationStatusSchema, operationConfirmationSchema, registrationFormSchema, type AssistantChatInput } from './assistant.dto.ts';
import { buildExpenseSuggestion, extractExpenseDocument } from './document-extraction.service.ts';
import { answerAssistant, changeEscalationStatus, createEscalation, listEscalations, listMyEscalations, markEscalationRead, replyEscalation, unreadEscalationCount } from './assistant.service.ts';
import { portfolioCreateActionSchema, propertyCreateActionSchema } from './actions.dto.ts';
import { createProperty } from '../properties/properties.service.ts';
import { createPortfolio } from '../portfolios/portfolios.service.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { applyPropertyBatchImport, applySpreadsheetImport, previewPropertyBatchImport, previewSpreadsheetImport, recognizeSpecialImports } from './imports.service.ts';
import { readAssistantWorkbook } from './spreadsheet-workbook.ts';
import { ValidationError } from '../common/errors.ts';
import { verifyPortfolioCreateConfirmation, verifyPropertyCreateConfirmation } from './action-confirmation.ts';
import { loadConfig } from '../config/env.ts';
import { runOperationalAgent, type AgentProgress } from './operational-agent.ts';
import { type AgentSession, type OperationalTools } from './operational-tools.ts';
import { providerIssueMessage } from './provider-issues.ts';
import { assistantMetrics } from './assistant-metrics.ts';
import { createOpenAIClient } from './provider-client.ts';
import { registrationWorkbook } from './tabular-registration.ts';
import { inferRegistrationMapping } from './spreadsheet-mapping.ts';

const requestBuckets = new Map<string,{ count:number; resetAt:number }>();
let requestChecks = 0;
function limitRequests(userId: string, action: 'chat'|'escalation'|'import'|'image', maximum: number, windowMs: number, message: string) {
  const now=Date.now();
  if (++requestChecks % 100 === 0) for (const [key,value] of requestBuckets) if (value.resetAt<=now) requestBuckets.delete(key);
  const key=`${action}:${userId}`;
  const bucket=requestBuckets.get(key);
  if (!bucket || bucket.resetAt<=now) { requestBuckets.set(key,{count:1,resetAt:now+windowMs}); return; }
  bucket.count++;
  if (bucket.count>maximum) throw new TooManyRequestsError(message);
}
const limitChat = (userId:string) => limitRequests(userId,'chat',12,60_000,'Você enviou várias perguntas em pouco tempo. Aguarde um minuto e tente novamente.');
const limitEscalation = (userId:string) => limitRequests(userId,'escalation',5,10*60_000,'Você enviou vários pedidos de ajuda. Aguarde alguns minutos antes de enviar outro.');
const limitImport = (userId:string) => limitRequests(userId,'import',5,10*60_000,'Você enviou várias planilhas em pouco tempo. Aguarde alguns minutos e tente novamente.');
const limitImage = (userId:string) => limitRequests(userId,'image',20,10*60_000,'Você enviou várias imagens em pouco tempo. Aguarde alguns minutos e tente novamente.');
function requireMaster(c: Context<AppEnv>) {
  if (!isMasterRole(c.get('user').perfilCodigo)) throw new ForbiddenError('Somente a conta Master pode consultar pedidos de ajuda.');
}

export function createAssistantRoutes(tools: OperationalTools, dispatch: (request: Request) => Response | Promise<Response>) {
  const assistantRoutes = new Hono<AppEnv>();
  const openAI = createOpenAIClient();
  assistantRoutes.use('*', requireAuth);

  function sessionFor(c: Context<AppEnv>): AgentSession {
    return {
      userId: c.get('user').id,
      sessionId: c.get('auth').sid,
      permissions: c.get('permissions'),
      dispatch: async (path, init) => {
        const headers = new Headers(init.headers);
        headers.set('Authorization', c.req.header('Authorization') ?? '');
        return dispatch(new Request('http://localhost/api' + path, { ...init, headers }));
      },
    };
  }

  // Shared chat resolution used by the plain JSON route and the streaming route,
  // so both answer identically; only the transport differs.
  async function resolveChat(input: AssistantChatInput, session: AgentSession, signal: AbortSignal, onProgress?: AgentProgress) {
    const configured = Boolean(loadConfig().OPENAI_API_KEY);
    const answer = configured ? await runOperationalAgent(input, session, tools, openAI, signal, onProgress) : null;
    if (answer && !('providerIssue' in answer)) return answer;
    if (input.pendingOperationToken && configured) {
      return {
        answer: (answer ? providerIssueMessage(answer.providerIssue, answer.retryAt) : 'A IA ficou indisponível.') +
          ' A proposta continua disponível até o prazo de confirmação.',
        destination: null, sourceTitle: null, offerHumanHelp: false, keepPendingProposal: true,
      } as const;
    }
    return answerAssistant(input, session.permissions, {
      providerUnavailable: configured, providerIssue: answer?.providerIssue, providerRetryAt: answer?.retryAt,
    });
  }

  assistantRoutes.post('/chat',async c=>{
    limitChat(c.get('user').id);
    const input=await readJson(c,assistantChatSchema);
    return ok(c, await resolveChat(input, sessionFor(c), c.req.raw.signal));
  });

  // Same answer as /chat, delivered over Server-Sent Events: `progress` events show
  // what the agent is doing, a final `result` event carries the structured answer,
  // and the client can cancel by aborting the request.
  assistantRoutes.post('/chat/stream', async c => {
    limitChat(c.get('user').id);
    const input = await readJson(c, assistantChatSchema);
    const session = sessionFor(c);
    const signal = c.req.raw.signal;
    return streamSSE(c, async stream => {
      try {
        const answer = await resolveChat(input, session, signal, step => stream.writeSSE({ event: 'progress', data: JSON.stringify(step) }));
        if (signal.aborted) return;
        await stream.writeSSE({ event: 'result', data: JSON.stringify(answer) });
      } catch {
        if (signal.aborted) return;
        await stream.writeSSE({ event: 'error', data: JSON.stringify({ message: 'Não consegui concluir o atendimento agora. Tente novamente.' }) });
      }
    });
  });

  assistantRoutes.post('/operations/confirm', async c => {
    const { token } = await readJson(c, operationConfirmationSchema);
    return ok(c, await tools.confirm(token, sessionFor(c)));
  });

  assistantRoutes.post('/registrations/prepare', async c => {
    const { token, data } = await readJson(c, registrationFormSchema);
    return ok(c, tools.prepareRegistration(token, data, sessionFor(c)));
  });

  assistantRoutes.post('/operations/cancel', async c => {
    const { token } = await readJson(c, operationConfirmationSchema);
    tools.cancel(token, sessionFor(c));
    return ok(c, { cancelled: true });
  });

  assistantRoutes.post('/property-images/stage',
    requirePermission(PERMISSIONS.IMOVEIS_LER),
    requirePermission(PERMISSIONS.IMOVEIS_EDITAR),
    async c => {
      limitImage(c.get('user').id);
      const { arquivo } = await c.req.parseBody();
      if (!(arquivo instanceof File)) throw new ValidationError('Selecione uma imagem JPG ou PNG para anexar.');
      return created(c, await tools.stagePropertyImage(arquivo, sessionFor(c)));
    });

  assistantRoutes.post('/property-images/confirm',
    requirePermission(PERMISSIONS.IMOVEIS_LER),
    requirePermission(PERMISSIONS.IMOVEIS_EDITAR),
    async c => {
      const { token } = await readJson(c, operationConfirmationSchema);
      return ok(c, await tools.confirmPropertyImage(token, sessionFor(c)));
    });

  assistantRoutes.post('/property-images/cancel',
    requirePermission(PERMISSIONS.IMOVEIS_LER),
    requirePermission(PERMISSIONS.IMOVEIS_EDITAR),
    async c => {
      const { token } = await readJson(c, operationConfirmationSchema);
      return ok(c, tools.cancelPropertyImage(token, sessionFor(c)));
    });

  // 3.1 — análise de nota/recibo com visão: anexa, extrai, revisa e vira proposta de despesa confirmável.
  assistantRoutes.post('/documents/stage', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async c => {
    limitImage(c.get('user').id);
    const { arquivo } = await c.req.parseBody();
    if (!(arquivo instanceof File)) throw new ValidationError('Selecione uma imagem (JPG/PNG) ou PDF da nota ou recibo.');
    return created(c, await tools.stageFinancialDocument(arquivo, sessionFor(c)));
  });

  assistantRoutes.post('/documents/extract', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async c => {
    const session = sessionFor(c);
    limitImage(session.userId);
    const { token } = await readJson(c, operationConfirmationSchema);
    const config = loadConfig();
    if (!config.OPENAI_API_KEY) {
      return ok(c, { ok: false, message: 'A análise de documentos por IA ainda não está configurada neste servidor.' });
    }
    const document = tools.readFinancialDocument(token, session);
    const result = await extractExpenseDocument(openAI, config.OPENAI_MODEL, config.OPENAI_API_KEY, document, c.req.raw.signal);
    if (!result) return ok(c, { ok: false, message: 'Não consegui ler os dados deste documento. Tente uma imagem mais nítida ou lance a despesa manualmente.' });
    if ('providerIssue' in result) return ok(c, { ok: false, message: providerIssueMessage(result.providerIssue, result.retryAt) });
    const suggestion = await buildExpenseSuggestion(result.extraction, session.permissions);
    return ok(c, { ok: true, extraction: result.extraction, ...suggestion });
  });

  assistantRoutes.post('/documents/prepare', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async c => {
    const input = await readJson(c, documentExpenseSchema);
    const body = {
      fornecedorId: input.fornecedorId, categoriaId: input.categoriaId, descricao: input.descricao,
      valor: input.valor, vencimento: input.vencimento,
      ...(input.competencia ? { competencia: input.competencia } : {}),
      ...(input.numeroDocumento ? { numeroDocumento: input.numeroDocumento } : {}),
    };
    return ok(c, tools.prepareExpense(body, sessionFor(c)));
  });

  assistantRoutes.post('/documents/cancel', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async c => {
    const { token } = await readJson(c, operationConfirmationSchema);
    return ok(c, tools.cancelFinancialDocument(token, sessionFor(c)));
  });

  assistantRoutes.get('/templates/:resource', async c => {
    const registration = tools.tabular.require(c.req.param('resource'), sessionFor(c));
    const bytes = await registrationWorkbook(registration);
    return c.body(bytes, 200, {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="modelo-' + registration.resource + '.xlsx"',
    });
  });

  assistantRoutes.post('/templates/:resource/preview', async c => {
    limitImport(c.get('user').id);
    const session = sessionFor(c);
    const resource = c.req.param('resource');
    tools.tabular.require(resource, session);
    const { arquivo } = await c.req.parseBody();
    if (!(arquivo instanceof File)) throw new ValidationError('Selecione a planilha preenchida para revisar.');
    return ok(c, await tools.tabular.preview(resource, arquivo, session));
  });

  assistantRoutes.post('/templates/:resource/confirm', async c => {
    const { token } = await readJson(c, operationConfirmationSchema);
    const session = sessionFor(c);
    return ok(c, await tools.tabular.confirm(c.req.param('resource'), token, session));
  });

  assistantRoutes.post('/actions/property/create',requirePermission(PERMISSIONS.IMOVEIS_CRIAR),async c=>{
    const input=await readJson(c,propertyCreateActionSchema);
    const payload=verifyPropertyCreateConfirmation(input.confirmationToken,c.get('user').id);
    return created(c,await createProperty(payload,{actorId:c.get('user').id}));
  });

  assistantRoutes.post('/actions/portfolio/create',requirePermission(PERMISSIONS.CARTEIRAS_CRIAR),async c=>{
    const input=await readJson(c,portfolioCreateActionSchema);
    const payload=verifyPortfolioCreateConfirmation(input.confirmationToken,c.get('user').id);
    return created(c,await createPortfolio(payload,{actorId:c.get('user').id}));
  });

  assistantRoutes.post('/imports/preview',requirePermission(PERMISSIONS.OBRAS_LER),async c=>{
    limitImport(c.get('user').id);
    const body=await c.req.parseBody();
    const file=body.arquivo;
    if (!(file instanceof File)) throw new ValidationError('Selecione uma planilha .xlsx para analisar.');
    const targetWorkTitle=typeof body.targetWorkTitle==='string'&&body.targetWorkTitle.trim()?body.targetWorkTitle.trim():undefined;
    if (targetWorkTitle&&targetWorkTitle.length>200) throw new ValidationError('O nome da obra é muito longo.');
    const result=await previewSpreadsheetImport(file,targetWorkTitle);
    return ok(c,result.preview);
  });

  assistantRoutes.post('/imports/auto-preview', async c => {
    const session = sessionFor(c);
    limitImport(session.userId);
    const { arquivo, destino, contexto, acao } = await c.req.parseBody();
    if (!(arquivo instanceof File)) throw new ValidationError('Selecione uma planilha .xlsx para analisar.');
    if (destino !== undefined && (typeof destino !== 'string' || !/^[a-z-]{1,40}$/.test(destino))) {
      throw new ValidationError('O tipo de planilha é inválido.');
    }
    if (acao !== undefined && (acao !== 'update' || !destino)) {
      throw new ValidationError('Informe o cadastro que você quer atualizar por planilha.');
    }
    const updating = acao === 'update';
    const workbook = await readAssistantWorkbook(new Uint8Array(await arquivo.arrayBuffer()), arquivo.name);
    const context = typeof contexto === 'string' ? contexto.trim().slice(0, 1200) : undefined;
    const special = recognizeSpecialImports(workbook);
    const registrations = tools.tabular.detect(workbook);
    if (!destino && registrations.length + Number(special.properties) + Number(special.payments) > 1) {
      throw new ValidationError('A planilha contém mais de um tipo de importação. Envie uma planilha por tipo.');
    }
    const resource = destino ?? registrations[0];
    if (!updating && (resource === 'imoveis' || (!resource && special.properties))) {
      if (![PERMISSIONS.IMOVEIS_LER, PERMISSIONS.IMOVEIS_CRIAR, PERMISSIONS.CARTEIRAS_LER].every(permission => session.permissions.includes(permission))) {
        throw new ForbiddenError('Sua conta não tem permissão para cadastrar imóveis por planilha.');
      }
      return ok(c, { kind: 'properties', preview: await previewPropertyBatchImport(arquivo, workbook) });
    }
    if (!updating && resource && registrations.includes(resource) && (destino || !context)) {
      const preview = await tools.tabular.preview(resource, arquivo, session, workbook);
      return ok(c, { kind: 'registration', preview: { ...preview, resource } });
    }
    if (!updating && !resource && special.payments) {
      if (!session.permissions.includes(PERMISSIONS.OBRAS_LER)) throw new ForbiddenError('Sua conta não tem permissão para consultar obras.');
      const { preview } = await previewSpreadsheetImport(arquivo, undefined, workbook);
      return ok(c, { kind: 'payments', preview });
    }
    if (destino && !updating) tools.tabular.require(destino, session);
    const catalog = (await tools.tabular.mappingCatalog(session, updating || !destino, resource))
      .filter(item => (!updating || item.mode === 'update'));
    if (updating && !catalog.length) throw new ForbiddenError('A edição deste cadastro por planilha não está disponível para sua conta.');
    const mapping = await inferRegistrationMapping(workbook, catalog, context, openAI, c.req.raw.signal);
    if (mapping) {
      const preview = await tools.tabular.preview(mapping.resource, arquivo, session, workbook, mapping);
      return ok(c, { kind: 'registration', preview: { ...preview, resource: mapping.resource } });
    }
    throw new ValidationError(updating
      ? 'Não consegui relacionar com segurança as linhas aos cadastros e aos campos que você quer alterar. Nenhuma alteração foi preparada.'
      : context ? 'Não consegui identificar o cadastro ou relacionar os cabeçalhos a campos permitidos para sua conta.'
        : 'Não reconheci as colunas. Explique no chat o que deseja fazer com a planilha.');
  });

  assistantRoutes.post('/imports/properties/preview',
    requirePermission(PERMISSIONS.IMOVEIS_LER),
    requirePermission(PERMISSIONS.IMOVEIS_CRIAR),
    requirePermission(PERMISSIONS.CARTEIRAS_LER),
    async c=>{
      limitImport(c.get('user').id);
      const body=await c.req.parseBody();
      if(!(body.arquivo instanceof File))throw new ValidationError('Selecione a planilha preenchida para revisar.');
      return ok(c,await previewPropertyBatchImport(body.arquivo));
    });

  assistantRoutes.post('/imports/properties/apply',
    requirePermission(PERMISSIONS.IMOVEIS_LER),
    requirePermission(PERMISSIONS.IMOVEIS_CRIAR),
    requirePermission(PERMISSIONS.CARTEIRAS_LER),
    async c=>{
      limitImport(c.get('user').id);
      const body=await c.req.parseBody();
      if(!(body.arquivo instanceof File))throw new ValidationError('Envie novamente a planilha para confirmar o cadastro.');
      if(body.confirmar!=='sim')throw new ValidationError('Confirme a prévia antes de cadastrar os imóveis.');
      if(typeof body.previewHash!=='string'||! /^[a-f0-9]{64}$/.test(body.previewHash))throw new ValidationError('A prévia expirou. Analise a planilha novamente.');
      return created(c,await applyPropertyBatchImport(body.arquivo,body.previewHash,{actorId:c.get('user').id}));
    });

  assistantRoutes.post('/imports/apply',
    requirePermission(PERMISSIONS.OBRAS_LER),
    requirePermission(PERMISSIONS.OBRAS_EDITAR),
    requirePermission(PERMISSIONS.DESPESAS_CRIAR),
    requirePermission(PERMISSIONS.DESPESAS_PAGAR),
    requirePermission(PERMISSIONS.FORNECEDORES_CRIAR),
    async c=>{
      limitImport(c.get('user').id);
      const body=await c.req.parseBody();
      const file=body.arquivo;
      if (!(file instanceof File)) throw new ValidationError('A planilha precisa ser enviada novamente para confirmar a importação.');
      if (body.confirmar!=='sim') throw new ValidationError('Confirme a prévia para importar os registros.');
      if (typeof body.targetWorkTitle!=='string'||!body.targetWorkTitle.trim()||body.targetWorkTitle.length>200) throw new ValidationError('Selecione a obra correta antes de confirmar.');
      if (typeof body.previewHash!=='string'||! /^[a-f0-9]{64}$/.test(body.previewHash)) throw new ValidationError('A prévia expirou. Analise a planilha novamente.');
      return created(c,await applySpreadsheetImport(file,body.targetWorkTitle,body.previewHash,{actorId:c.get('user').id}));
    });

  assistantRoutes.post('/escalations',async c=>{
    limitEscalation(c.get('user').id);
    const input=await readJson(c,escalationCreateSchema);
    return created(c,await createEscalation(input,{actorId:c.get('user').id}));
  });

  assistantRoutes.get('/metrics',c=>{
    requireMaster(c);
    return ok(c,assistantMetrics());
  });

  assistantRoutes.get('/escalations/unread-count',async c=>{
    requireMaster(c);
    return ok(c,{count:await unreadEscalationCount()});
  });

  assistantRoutes.get('/escalations/mine',async c=>{
    return collection(c,await listMyEscalations(c.get('user').id));
  });

  assistantRoutes.get('/escalations',async c=>{
    requireMaster(c);
    return collection(c,await listEscalations());
  });

  assistantRoutes.post('/escalations/:id/read',async c=>{
    requireMaster(c);
    const {id}=readParams(c,escalationIdSchema);
    return ok(c,await markEscalationRead(id,{actorId:c.get('user').id}));
  });

  assistantRoutes.patch('/escalations/:id/status',async c=>{
    requireMaster(c);
    const {id}=readParams(c,escalationIdSchema);
    const {status}=await readJson(c,escalationStatusSchema);
    return ok(c,await changeEscalationStatus(id,status,{actorId:c.get('user').id}));
  });

  assistantRoutes.post('/escalations/:id/reply',async c=>{
    requireMaster(c);
    const {id}=readParams(c,escalationIdSchema);
    const {resposta}=await readJson(c,escalationReplySchema);
    return ok(c,await replyEscalation(id,resposta,{actorId:c.get('user').id}));
  });

  return assistantRoutes;
}
