import { count, desc, eq, isNull } from 'drizzle-orm';
import { assistente_solicitacoes, usuarios } from '../../db/schema.ts';
import { loadConfig } from '../config/env.ts';
import { ConflictError, InternalError, NotFoundError } from '../common/errors.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import { accessibleDestinations, type AssistantScreen } from './assistant.catalog.ts';
import type { AssistantChatInput, EscalationCreateInput } from './assistant.dto.ts';
import { findHelpArticles, HELP_ARTICLES } from './knowledge-base.ts';
import type { PortfolioActionResult, PropertyActionResult } from './actions.service.ts';
import type { RentalIncomeResult } from './reports.service.ts';
import type { RentalIncomeDraft } from './reports.dto.ts';
import type { CashflowReport, FinancialReport, PortfolioPositionReport, WorkCostReport } from './financial-reports.service.ts';
import { providerIssueMessage, type ProviderIssue } from './provider-issues.ts';

export interface AssistantAnswer {
  answer: string;
  destination: { page: string; module: string } | null;
  sourceTitle: string | null;
  offerHumanHelp: boolean;
  actionDraft?: PropertyActionResult['actionDraft'];
  actionProposal?: (NonNullable<PropertyActionResult['actionProposal']> & { confirmationToken: string }) | null;
  portfolioActionDraft?: PortfolioActionResult['portfolioActionDraft'];
  portfolioActionProposal?: (NonNullable<PortfolioActionResult['portfolioActionProposal']> & { confirmationToken: string }) | null;
  propertyTemplateRequested?: boolean;
  registrationTemplate?: { resource: string; title: string };
  spreadsheetUpdate?: { resource: string };
  propertyImageProposal?: {
    token: string; fileName: string; mimeType: string; size: number;
    propertyId: string; propertyName: string; propertyAddress: string;
  };
  registrationForm?: {
    token: string; title: string; resource: string;
    fields: Array<{ key: string; label: string; required: boolean; kind: 'string' | 'number' | 'boolean' }>;
  };
  reportDraft?: RentalIncomeDraft | null;
  incomeReport?: RentalIncomeResult['incomeReport'];
  financialReport?: FinancialReport | null;
  cashflowReport?: CashflowReport | null;
  portfolioPositionReport?: PortfolioPositionReport | null;
  workCostReport?: WorkCostReport | null;
  operationProposal?: { token: string; title: string; fields: Array<{ label: string; value: string }> };
  keepPendingProposal?: boolean;
}

type FallbackReason = 'not_configured' | 'provider_unavailable' | 'untrusted_answer' | 'no_article';
const fallbackNotices: Record<FallbackReason, string> = {
  not_configured: 'A IA ainda não está configurada nesta instalação.',
  provider_unavailable: 'Não consegui consultar a IA agora.',
  untrusted_answer: 'Não consegui confirmar uma resposta confiável da IA.',
  no_article: 'Não encontrei uma resposta para essa dúvida.',
};

function safeFallback(article: ReturnType<typeof findHelpArticles>[number] | undefined, reason: FallbackReason, permissions: readonly string[]): AssistantAnswer {
  if (article) {
    const destination = accessibleDestinations(permissions).find(item => item.page === article.page);
    return {
      answer: `${fallbackNotices[reason]} Enquanto isso, esta orientação revisada pode ajudar: ${article.content}`,
      destination: destination ? { page: destination.page, module: destination.module } : null,
      sourceTitle: article.title,
      offerHumanHelp: true,
    };
  }
  return {
    answer: 'Não encontrei uma orientação revisada para essa dúvida. Você pode pedir ajuda à equipe; sua solicitação será enviada para a conta Master.',
    destination: null,
    sourceTitle: null,
    offerHumanHelp: true,
  };
}

export async function answerAssistant(
  input: AssistantChatInput,
  permissions: readonly string[],
  options?: { providerUnavailable: boolean; providerIssue?: ProviderIssue; providerRetryAt?: number },
): Promise<AssistantAnswer> {
  const article = findHelpArticles(input.question, input.screen as AssistantScreen | null | undefined)[0] ?? HELP_ARTICLES[0];
  if (options?.providerUnavailable) {
    const fallback = safeFallback(article, 'provider_unavailable', permissions);
    return options.providerIssue
      ? { ...fallback, answer: providerIssueMessage(options.providerIssue, options.providerRetryAt) }
      : fallback;
  }
  if (!loadConfig().OPENAI_API_KEY) return safeFallback(article, 'not_configured', permissions);
  return safeFallback(article, 'untrusted_answer', permissions);
}
const escalationSelection = {
  id: assistente_solicitacoes.id, screen: assistente_solicitacoes.tela, question: assistente_solicitacoes.pergunta,
  summary: assistente_solicitacoes.resumo, answer: assistente_solicitacoes.resposta,
  status: assistente_solicitacoes.situacao, readAt: assistente_solicitacoes.lida_em,
  resolvedAt: assistente_solicitacoes.resolvida_em, createdAt: assistente_solicitacoes.created_at,
  requesterName: usuarios.nome,
};

const myEscalationSelection = {
  id: assistente_solicitacoes.id, screen: assistente_solicitacoes.tela, question: assistente_solicitacoes.pergunta,
  summary: assistente_solicitacoes.resumo, answer: assistente_solicitacoes.resposta,
  status: assistente_solicitacoes.situacao, resolvedAt: assistente_solicitacoes.resolvida_em,
  createdAt: assistente_solicitacoes.created_at,
};

export async function createEscalation(input: EscalationCreateInput, context: WriteContext) {
  let id = '';
  await withTransaction({ ...context, reason: 'Solicitação de ajuda enviada ao Master' }, async (db, audit) => {
    const [row] = await db.insert(assistente_solicitacoes).values({
      tela: input.screen, pergunta: input.question, resumo: input.summary || null,
      created_at: audit.updated_at, created_by: audit.created_by!, updated_at: audit.updated_at, updated_by: audit.updated_by!,
    }).returning({ id: assistente_solicitacoes.id });
    if (!row) throw new InternalError('Não foi possível registrar o pedido de ajuda.');
    id = row.id;
  });
  const [row] = await withRead(db => db.select(escalationSelection).from(assistente_solicitacoes)
    .innerJoin(usuarios,eq(usuarios.id,assistente_solicitacoes.created_by)).where(eq(assistente_solicitacoes.id,id)).limit(1));
  if (!row) throw new InternalError('Não foi possível recuperar o pedido de ajuda criado.');
  return row;
}

export async function unreadEscalationCount() {
  const [row] = await withRead(db => db.select({ count: count() }).from(assistente_solicitacoes).where(isNull(assistente_solicitacoes.lida_em)));
  return row?.count ?? 0;
}

export async function listEscalations() {
  const rows = await withRead(db => db.select(escalationSelection).from(assistente_solicitacoes)
    .innerJoin(usuarios,eq(usuarios.id,assistente_solicitacoes.created_by))
    .orderBy(desc(assistente_solicitacoes.created_at),desc(assistente_solicitacoes.id)).limit(60));
  return rows;
}

export async function markEscalationRead(id: string, context: WriteContext) {
  await withTransaction({ ...context, reason: 'Solicitação de ajuda visualizada pelo Master' }, async (db,audit) => {
    const [row] = await db.select({ readAt: assistente_solicitacoes.lida_em }).from(assistente_solicitacoes).where(eq(assistente_solicitacoes.id,id)).limit(1);
    if (!row) throw new NotFoundError('Solicitação de ajuda não encontrada.');
    if (!row.readAt) await db.update(assistente_solicitacoes).set({ lida_em:audit.updated_at,lida_por:audit.updated_by,updated_at:audit.updated_at,updated_by:audit.updated_by! }).where(eq(assistente_solicitacoes.id,id));
  });
  return getEscalation(id);
}

export async function changeEscalationStatus(id: string, status: 'em_andamento'|'resolvida', context: WriteContext) {
  await withTransaction({ ...context, reason: status==='resolvida'?'Solicitação de ajuda resolvida pelo Master':'Solicitação de ajuda assumida pelo Master' }, async (db,audit) => {
    const [row] = await db.select({ status:assistente_solicitacoes.situacao,readAt:assistente_solicitacoes.lida_em }).from(assistente_solicitacoes).where(eq(assistente_solicitacoes.id,id)).limit(1);
    if (!row) throw new NotFoundError('Solicitação de ajuda não encontrada.');
    if (row.status==='resolvida') throw new ConflictError('Esta solicitação já foi resolvida.');
    const resolved = status==='resolvida';
    await db.update(assistente_solicitacoes).set({
      situacao:status,
      lida_em:row.readAt ?? audit.updated_at,
      lida_por:row.readAt ? undefined : audit.updated_by,
      resolvida_em:resolved?audit.updated_at:null,
      resolvida_por:resolved?audit.updated_by:null,
      updated_at:audit.updated_at,updated_by:audit.updated_by!,
    }).where(eq(assistente_solicitacoes.id,id));
  });
  return getEscalation(id);
}

export async function replyEscalation(id: string, resposta: string, context: WriteContext) {
  await withTransaction({ ...context, reason: 'Resposta do Master enviada ao usuário' }, async (db,audit) => {
    const [row] = await db.select({ status:assistente_solicitacoes.situacao,readAt:assistente_solicitacoes.lida_em }).from(assistente_solicitacoes).where(eq(assistente_solicitacoes.id,id)).limit(1);
    if (!row) throw new NotFoundError('Solicitação de ajuda não encontrada.');
    if (row.status==='resolvida') throw new ConflictError('Esta solicitação já foi resolvida.');
    await db.update(assistente_solicitacoes).set({
      resposta,
      situacao:'resolvida',
      lida_em:row.readAt ?? audit.updated_at,
      lida_por:row.readAt ? undefined : audit.updated_by,
      resolvida_em:audit.updated_at,
      resolvida_por:audit.updated_by,
      updated_at:audit.updated_at,updated_by:audit.updated_by!,
    }).where(eq(assistente_solicitacoes.id,id));
  });
  return getEscalation(id);
}

export async function listMyEscalations(userId: string) {
  const rows = await withRead(db => db.select(myEscalationSelection).from(assistente_solicitacoes)
    .where(eq(assistente_solicitacoes.created_by,userId))
    .orderBy(desc(assistente_solicitacoes.created_at),desc(assistente_solicitacoes.id)).limit(60));
  return rows;
}

async function getEscalation(id: string) {
  const [row] = await withRead(db => db.select(escalationSelection).from(assistente_solicitacoes)
    .innerJoin(usuarios,eq(usuarios.id,assistente_solicitacoes.created_by)).where(eq(assistente_solicitacoes.id,id)).limit(1));
  if (!row) throw new NotFoundError('Solicitação de ajuda não encontrada.');
  return row;
}
