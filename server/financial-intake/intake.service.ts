/**
 * Fase A da ingestão de boletos por e-mail: um worker de sistema lê a caixa (confinado por
 * uma query de configuração), extrai os campos do anexo e DEPOSITA TUDO como 'pendente' numa
 * fila de revisão. Nada é cadastrado automaticamente — a revisão humana cria a despesa.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname, join, resolve } from 'node:path';
import { count, desc, eq } from 'drizzle-orm';
import { entrada_financeira_email } from '../../db/schema.ts';
import { ConflictError, NotFoundError } from '../common/errors.ts';
import { logger } from '../common/logger.ts';
import { EVENTS } from '../observability/event-codes.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import { loadConfig } from '../config/env.ts';
import { getGmailAttachment, getGmailMessage, listGmailMessageIds } from '../email/gmail.service.ts';
import { createOpenAIClient } from '../assistant/provider-client.ts';
import { extractExpenseDocument } from '../assistant/document-extraction.service.ts';
import { createExpense } from '../expenses/expenses.service.ts';
import type { ExpenseCreateDto } from '../expenses/dto.ts';

const SYSTEM_ACTOR = 'automacao-financeira';
const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const INTAKE_SUBDIR = 'entradas-financeiras';

function storageRoot() { return resolve(loadConfig().UPLOADS_PATH); }
const acceptsAttachment = (mimeType: string) => mimeType === 'application/pdf' || mimeType.startsWith('image/');

interface ExtractionOutcome { extracaoJson: string | null; confianca: 'alta' | 'media' | 'baixa' | null; motivo: string | null }

/** Best-effort: lê os campos do anexo. Nunca lança — falha vira um pendente sem extração, para a pessoa lançar manual. */
async function extractAttachment(bytes: Buffer, mimeType: string, fileName: string): Promise<ExtractionOutcome> {
  const config = loadConfig();
  if (!config.OPENAI_API_KEY) return { extracaoJson: null, confianca: null, motivo: 'IA não configurada; revise e lance manualmente.' };
  try {
    const result = await extractExpenseDocument(createOpenAIClient(), config.OPENAI_MODEL, config.OPENAI_API_KEY, { bytes, mimeType, fileName }, AbortSignal.timeout(60_000));
    if (!result) return { extracaoJson: null, confianca: null, motivo: 'Não foi possível ler o documento.' };
    if ('providerIssue' in result) return { extracaoJson: null, confianca: null, motivo: 'Provedor de IA indisponível na leitura.' };
    return { extracaoJson: JSON.stringify(result.extraction).slice(0, 8000), confianca: result.extraction.confianca ?? null, motivo: null };
  } catch {
    return { extracaoJson: null, confianca: null, motivo: 'Falha ao ler o documento.' };
  }
}

async function alreadySeen(messageId: string): Promise<boolean> {
  const [row] = await withRead(db => db.select({ id: entrada_financeira_email.id }).from(entrada_financeira_email)
    .where(eq(entrada_financeira_email.gmail_message_id, messageId)).limit(1));
  return Boolean(row);
}

async function saveAttachment(bytes: Buffer, fileName: string): Promise<string> {
  const safeExt = extname(fileName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 10);
  const relative = join(INTAKE_SUBDIR, `${randomUUID()}${safeExt}`);
  await mkdir(join(storageRoot(), INTAKE_SUBDIR), { recursive: true });
  await writeFile(join(storageRoot(), relative), bytes, { flag: 'wx' });
  return relative;
}

export interface IngestSummary { habilitado: boolean; lidos: number; novos: number; ignorados: number; falhas: number }

/** Entrada do worker. Lê a caixa confinada pela query, extrai e deposita pendentes. Idempotente por message id. */
export async function ingestFinancialEmails(): Promise<IngestSummary> {
  const config = loadConfig();
  const summary: IngestSummary = { habilitado: config.GMAIL_INGEST_ENABLED, lidos: 0, novos: 0, ignorados: 0, falhas: 0 };
  if (!config.GMAIL_INGEST_ENABLED) return summary;

  const ids = await listGmailMessageIds(config.GMAIL_INGEST_QUERY, config.GMAIL_INGEST_MAX);
  summary.lidos = ids.length;

  for (const { id } of ids) {
    try {
      if (await alreadySeen(id)) { summary.ignorados += 1; continue; }
      const message = await getGmailMessage(id);
      const attachment = message.attachments.find(a => acceptsAttachment(a.mimeType) && a.size <= MAX_ATTACHMENT_BYTES);
      if (!attachment) { summary.ignorados += 1; continue; }

      const bytes = await getGmailAttachment(id, attachment.attachmentId);
      const anexoRef = await saveAttachment(bytes, attachment.filename);
      const outcome = await extractAttachment(bytes, attachment.mimeType, attachment.filename);

      await withTransaction({ system: SYSTEM_ACTOR, reason: 'Boleto recebido por e-mail' }, async (db) => {
        await db.insert(entrada_financeira_email).values({
          gmail_message_id: message.id, gmail_thread_id: message.threadId,
          remetente: message.from.slice(0, 320) || null, assunto: message.subject.slice(0, 500) || null, recebido_em: message.receivedAt,
          anexo_nome: attachment.filename.slice(0, 255), anexo_ref: anexoRef,
          extracao_json: outcome.extracaoJson, confianca: outcome.confianca, situacao: 'pendente', motivo: outcome.motivo,
        });
      });
      summary.novos += 1;
    } catch (error) {
      summary.falhas += 1;
      logger.error(EVENTS.FILE_OPERATION_FAILED, { gmailMessageId: id, error: error instanceof Error ? error.message : 'desconhecido' }, 'Falha ao ingerir e-mail financeiro.');
    }
  }

  logger.event('info', 'business', EVENTS.FINANCIAL_EMAIL_INGESTED, 'Ingestão de e-mails financeiros concluída.',
    { lidos: summary.lidos, novos: summary.novos, ignorados: summary.ignorados, falhas: summary.falhas });
  return summary;
}

// --- Fila de revisão (API) --------------------------------------------------

function parseExtraction(raw: string | null) {
  if (!raw) return null;
  try { return JSON.parse(raw) as Record<string, unknown>; } catch { return null; }
}

const pendingProjection = {
  id: entrada_financeira_email.id, remetente: entrada_financeira_email.remetente, assunto: entrada_financeira_email.assunto,
  recebidoEm: entrada_financeira_email.recebido_em, anexoNome: entrada_financeira_email.anexo_nome,
  confianca: entrada_financeira_email.confianca, motivo: entrada_financeira_email.motivo,
  extracaoJson: entrada_financeira_email.extracao_json, createdAt: entrada_financeira_email.created_at,
};

export async function listPendingIntake() {
  const rows = await withRead(db => db.select(pendingProjection).from(entrada_financeira_email)
    .where(eq(entrada_financeira_email.situacao, 'pendente'))
    .orderBy(desc(entrada_financeira_email.created_at), desc(entrada_financeira_email.id)).limit(100));
  return rows.map(({ extracaoJson, ...row }) => ({ ...row, dados: parseExtraction(extracaoJson) }));
}

export async function countPendingIntake(): Promise<number> {
  const [row] = await withRead(db => db.select({ total: count() }).from(entrada_financeira_email)
    .where(eq(entrada_financeira_email.situacao, 'pendente')));
  return row?.total ?? 0;
}

async function loadIntake(id: string) {
  const [row] = await withRead(db => db.select({ situacao: entrada_financeira_email.situacao, anexoRef: entrada_financeira_email.anexo_ref, anexoNome: entrada_financeira_email.anexo_nome })
    .from(entrada_financeira_email).where(eq(entrada_financeira_email.id, id)).limit(1));
  if (!row) throw new NotFoundError('Entrada financeira não encontrada.');
  return row;
}

export async function intakeAttachmentPath(id: string): Promise<{ path: string; fileName: string }> {
  const row = await loadIntake(id);
  if (!row.anexoRef) throw new NotFoundError('Esta entrada não tem anexo salvo.');
  return { path: join(storageRoot(), row.anexoRef), fileName: row.anexoNome ?? 'anexo' };
}

/** Revisão humana: cria a despesa (fluxo normal) e vincula a entrada como cadastrada. */
export async function registerIntakeAsExpense(id: string, input: ExpenseCreateDto, context: WriteContext) {
  const row = await loadIntake(id);
  if (row.situacao !== 'pendente') throw new ConflictError('Esta entrada já foi tratada.');
  const expense = await createExpense(input, context);
  await withTransaction({ ...context, reason: 'Despesa cadastrada a partir de e-mail' }, async (db, audit) => {
    await db.update(entrada_financeira_email).set({
      situacao: 'cadastrada', despesa_id: expense.id,
      resolvida_em: audit.updated_at, resolvida_por: audit.updated_by,
      updated_at: audit.updated_at, updated_by: audit.updated_by!,
    }).where(eq(entrada_financeira_email.id, id));
  });
  logger.event('info', 'business', EVENTS.FINANCIAL_EMAIL_REGISTERED, 'Entrada de e-mail cadastrada como despesa.', { entradaId: id, despesaId: expense.id });
  return expense;
}

export async function discardIntake(id: string, motivo: string, context: WriteContext) {
  const row = await loadIntake(id);
  if (row.situacao !== 'pendente') throw new ConflictError('Esta entrada já foi tratada.');
  await withTransaction({ ...context, reason: 'Entrada de e-mail descartada' }, async (db, audit) => {
    await db.update(entrada_financeira_email).set({
      situacao: 'descartada', motivo: motivo.slice(0, 1000),
      resolvida_em: audit.updated_at, resolvida_por: audit.updated_by,
      updated_at: audit.updated_at, updated_by: audit.updated_by!,
    }).where(eq(entrada_financeira_email.id, id));
  });
  return { descartada: true };
}
