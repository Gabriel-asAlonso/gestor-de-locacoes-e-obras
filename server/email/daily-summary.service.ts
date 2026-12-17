import { and, asc, eq, gte, lt } from 'drizzle-orm';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { permissionsFor } from '../roles/roles.ts';
import { withRead, withTransaction } from '../database/connection.ts';
import { cobrancas, contratos, email_preferencias, email_resumos_diarios, imoveis, locatarios, recebimentos, usuario_permissoes, usuarios } from '../../db/schema.ts';
import { DEFAULT_EMAIL_PREFERENCES, emailScheduleAt, emailDayWindow, normalizeEmailPreferences, type EmailPreferences } from '../../shared/email-preferences.ts';
import { listCharges } from '../charges/charges.service.ts';
import type { ChargeListQuery } from '../charges/dto.ts';
import { listExpenses } from '../expenses/expenses.service.ts';
import type { ExpenseListQuery } from '../expenses/dto.ts';
import { logger } from '../common/logger.ts';
import { sendGmailMessage } from './gmail.service.ts';
import { renderDailySummary, type ContractLine, type DailySummaryTemplateData, type ReceiptLine, type SummaryLine, type SummarySection } from './daily-summary.template.ts';
import { loadConfig } from '../config/env.ts';

const TIME_ZONE = 'America/Sao_Paulo';
const DAY_MS = 86_400_000;
type Charge = Awaited<ReturnType<typeof listCharges>>['data'][number];
type BucketKey = 'today' | 'next3' | 'next7' | 'overdue7' | 'overdue30' | 'overdueMore';
type Entry = SummaryLine & { saldoCentavos: number; vencimentoIso: string };
type Expense = Awaited<ReturnType<typeof listExpenses>>['data'][number];
type ContractEndRow = { codigo: string; locatario: string; imovel: string; termino: string };
const BUCKETS: Record<BucketKey, { title: string }> = {
  today: { title: 'Vencem hoje' }, next3: { title: 'Vencem nos próximos 1 a 3 dias' }, next7: { title: 'Vencem em 4 a 7 dias' },
  overdue7: { title: 'Vencidas há 1 a 7 dias' }, overdue30: { title: 'Vencidas há 8 a 30 dias' }, overdueMore: { title: 'Vencidas há mais de 30 dias' },
};

function isoLocalDate(date = new Date(), timezone = TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00-03:00`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function daysFromToday(due: string, today: string): number {
  return Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

function localDateFromInstant(value: string, timezone: string): string {
  return isoLocalDate(new Date(value), timezone);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`));
}

function cents(value: string | number | null | undefined): number {
  return Math.round(Number(value ?? 0) * 100);
}

function money(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value / 100);
}

function classify(due: string, today: string): BucketKey | null {
  const days = daysFromToday(due, today);
  if (days === 0) return 'today';
  if (days > 0 && days <= 3) return 'next3';
  if (days >= 4 && days <= 7) return 'next7';
  if (days < 0 && days >= -7) return 'overdue7';
  if (days < -7 && days >= -30) return 'overdue30';
  if (days < -30) return 'overdueMore';
  return null;
}

function emptyBuckets(): Record<BucketKey, Entry[]> {
  return { today: [], next3: [], next7: [], overdue7: [], overdue30: [], overdueMore: [] };
}

function lineForCharge(charge: Charge, title: string, due: string, amount: string, balance: string, method?: string | null): Entry {
  const fields = charge as unknown as { locatarioNome: string; imovelNome: string; unidades: Array<{ nome: string }>; codigo: string; formaPagamentoPrevista: string | null };
  return {
    titulo: title, locatario: fields.locatarioNome, imovel: fields.imovelNome,
    unidade: fields.unidades.map(unit => unit.nome).join(', '), codigo: fields.codigo,
    vencimento: formatDate(due), vencimentoIso: due, valor: money(cents(amount)), saldo: money(cents(balance)),
    saldoCentavos: cents(balance), meio: method ?? fields.formaPagamentoPrevista ?? 'Não informado',
  };
}

function lineForReceipt(row: { codigo: string; locatario: string; imovel: string; valor: string | number | null; valorRecebido: string | number | null; estornoDeId: string | null }): ReceiptLine {
  return { codigo: row.codigo, locatario: row.locatario, imovel: row.imovel, valor: money(cents(row.valorRecebido) || cents(row.valor)), estorno: Boolean(row.estornoDeId) };
}

function lineForExpense(expense: Expense): Entry {
  const row = expense as unknown as { descricao: string; fornecedorNome: string; codigo: string; vencimento: string; valor: string | number; saldo: string | number; formaPagamentoPrevista: string | null };
  const balance = cents(row.saldo);
  return {
    titulo: row.descricao, locatario: row.fornecedorNome, imovel: 'Conta a pagar', unidade: '', codigo: row.codigo,
    vencimento: formatDate(row.vencimento), vencimentoIso: row.vencimento, valor: money(cents(row.valor)),
    saldo: money(balance), saldoCentavos: balance, meio: row.formaPagamentoPrevista ?? 'Não informado',
  };
}

async function activeContractEnds(): Promise<ContractEndRow[]> {
  return withRead(async db => {
    const rows = await db.select({ codigo: contratos.codigo, locatario: locatarios.nome, imovel: imoveis.nome, termino: contratos.termino_previsto })
      .from(contratos).innerJoin(locatarios, eq(locatarios.id, contratos.locatario_id)).innerJoin(imoveis, eq(imoveis.id, contratos.imovel_id))
      .where(eq(contratos.estado, 'ativo')).orderBy(asc(contratos.termino_previsto));
    return rows.map(row => ({ codigo: String(row.codigo), locatario: String(row.locatario), imovel: String(row.imovel), termino: String(row.termino) }));
  });
}

function asTemplateSection(key: BucketKey, entries: Entry[]): SummarySection {
  const lines = [...entries].sort((a, b) => a.vencimentoIso.localeCompare(b.vencimentoIso) || b.saldoCentavos - a.saldoCentavos);
  return { titulo: BUCKETS[key].title, linhas: lines, total: money(lines.reduce((sum, line) => sum + line.saldoCentavos, 0)) };
}

async function previousDayReceipts(day: string, timezone: string) {
  const { start, end } = emailDayWindow(day, timezone);
  return withRead(db => db.select({
    codigo: recebimentos.codigo, locatario: locatarios.nome, imovel: imoveis.nome,
    valorRecebido: recebimentos.valor_recebido, valor: recebimentos.valor, estornoDeId: recebimentos.estorno_de_id,
  }).from(recebimentos)
    .innerJoin(cobrancas, eq(cobrancas.id, recebimentos.cobranca_id))
    .innerJoin(contratos, eq(contratos.id, cobrancas.contrato_id))
    .innerJoin(locatarios, eq(locatarios.id, contratos.locatario_id))
    .innerJoin(imoveis, eq(imoveis.id, contratos.imovel_id))
    .where(and(gte(recebimentos.created_at, start), lt(recebimentos.created_at, end))));
}

export function buildRecipientData(userName: string, permissions: Set<string>, charges: Charge[], receiptRows: Awaited<ReturnType<typeof previousDayReceipts>>, today: string, yesterday: string, publicUrl: string, preferences: EmailPreferences, expenses: Expense[] = [], contractEnds: ContractEndRow[] = []): DailySummaryTemplateData | null {
  const canCharges = permissions.has(PERMISSIONS.COBRANCAS_LER);
  const canNegotiations = permissions.has(PERMISSIONS.NEGOCIACOES_LER);
  const canReceipts = permissions.has(PERMISSIONS.RECEBIMENTOS_LER);
  const canExpenses = permissions.has(PERMISSIONS.DESPESAS_LER);
  const canContracts = permissions.has(PERMISSIONS.CONTRATOS_LER);
  const buckets = emptyBuckets();
  const payableBuckets = emptyBuckets();
  const newCharges: Entry[] = [];

  if (canCharges || canNegotiations) {
    for (const charge of charges) {
      const active = charge.negociacaoVigente;
      if (active) {
        if (!canNegotiations) continue;
        for (const installment of active.parcelas) {
          const balance = cents(installment.saldo);
          if (balance <= 0) continue;
          const key = classify(installment.vencimento, today);
          if (key) buckets[key].push(lineForCharge(charge, `Acordo · parcela ${installment.numero}`, installment.vencimento, installment.valor, installment.saldo, active.formaPagamentoPrevista));
        }
        if (canCharges && localDateFromInstant(charge.createdAt, preferences.timezone) === yesterday && cents(charge.saldoOperacional) > 0) {
          const openInstallment = active.parcelas.find(item => cents(item.saldo) > 0);
          if (openInstallment) newCharges.push(lineForCharge(charge, `Acordo vigente · ${charge.competencia}`, openInstallment.vencimento, active.totalNegociado, charge.saldoOperacional, active.formaPagamentoPrevista));
        }
        continue;
      }
      if (!canCharges) continue;
      for (const item of charge.itens) {
        const balance = cents(item.saldo);
        if (balance <= 0) continue;
        const key = classify(item.vencimento, today);
        if (key) buckets[key].push(lineForCharge(charge, item.nome, item.vencimento, item.valor, item.saldo));
      }
      if (localDateFromInstant(charge.createdAt, preferences.timezone) === yesterday && cents(charge.saldoOperacional) > 0) {
        const firstOpen = charge.itens.find(item => cents(item.saldo) > 0);
        if (firstOpen) newCharges.push(lineForCharge(charge, `Cobrança nova · ${charge.competencia}`, firstOpen.vencimento, charge.total, charge.saldoOperacional));
      }
    }
  }

  if (canExpenses && preferences.content.payables) {
    for (const expense of expenses) {
      const line = lineForExpense(expense);
      if (line.saldoCentavos <= 0) continue;
      const key = classify(line.vencimentoIso, today);
      if (key) payableBuckets[key].push(line);
    }
  }

  const sections = (Object.keys(BUCKETS) as BucketKey[]).flatMap(key => {
    if (!(key.startsWith('overdue') ? preferences.content.overdue : preferences.content.dueSoon)) return [];
    const lines: Entry[] = [];
    if (canCharges) lines.push(...buckets[key].filter(line => !line.titulo.startsWith('Acordo')));
    if (canNegotiations) lines.push(...buckets[key].filter(line => line.titulo.startsWith('Acordo')));
    return lines.length ? [asTemplateSection(key, lines)] : [];
  });
  const payableSections = (Object.keys(BUCKETS) as BucketKey[]).flatMap(key => {
    if (!(key.startsWith('overdue') ? preferences.content.overdue : preferences.content.dueSoon)) return [];
    const lines = payableBuckets[key];
    return lines.length ? [{ ...asTemplateSection(key, lines), titulo: `Contas a pagar · ${BUCKETS[key].title}` }] : [];
  });
  const contractsExpiring: ContractLine[] = canContracts && preferences.content.contractExpirations ? contractEnds.flatMap(contract => {
    const days = daysFromToday(contract.termino, today);
    return days >= -30 && days <= 30 ? [{ codigo: contract.codigo, locatario: contract.locatario, imovel: contract.imovel, termino: formatDate(contract.termino), diasRestantes: days }] : [];
  }).sort((a, b) => a.diasRestantes - b.diasRestantes) : [];
  const receipts = canReceipts && preferences.content.receipts ? receiptRows.map(lineForReceipt) : [];
  const receiptAmount = (row: typeof receiptRows[number]) => cents(row.valorRecebido) || cents(row.valor);
  const receivedCents = canReceipts ? receiptRows.reduce((sum, row) => sum + (row.estornoDeId ? 0 : receiptAmount(row)), 0) : 0;
  const reversedCents = canReceipts ? receiptRows.reduce((sum, row) => sum + (row.estornoDeId ? receiptAmount(row) : 0), 0) : 0;
  const dueWithin7 = sections.filter(section => ['Vencem hoje','Vencem nos próximos 1 a 3 dias','Vencem em 4 a 7 dias'].includes(section.titulo)).reduce((sum, section) => sum + section.linhas.reduce((total, line) => total + centsFromFormatted(line.saldo), 0), 0);
  const overdue = sections.filter(section => section.titulo.startsWith('Vencidas')).reduce((sum, section) => sum + section.linhas.reduce((total, line) => total + centsFromFormatted(line.saldo), 0), 0);
  const payablesDue = payableSections.filter(section => !section.titulo.includes('Vencidas')).reduce((sum, section) => sum + section.linhas.reduce((total, line) => total + centsFromFormatted(line.saldo), 0), 0);
  const payablesOverdue = payableSections.filter(section => section.titulo.includes('Vencidas')).reduce((sum, section) => sum + section.linhas.reduce((total, line) => total + centsFromFormatted(line.saldo), 0), 0);
  const newOpen = canCharges ? newCharges.reduce((sum, line) => sum + line.saldoCentavos, 0) : 0;
  const meaningful = sections.length || payableSections.length || contractsExpiring.length || (preferences.content.newCharges && newCharges.length) || receipts.length;
  if (!meaningful) return null;

  return {
    nome: userName, data: formatDate(today), urlSistema: publicUrl,
    indicadores: [
      ...((canCharges || canNegotiations) && preferences.content.dueSoon ? [{ titulo: 'Saldo vencendo em até 7 dias', valor: money(dueWithin7) }] : []),
      ...((canCharges || canNegotiations) && preferences.content.overdue ? [{ titulo: 'Saldo vencido', valor: money(overdue) }] : []),
      ...(canExpenses && preferences.content.payables && preferences.content.dueSoon ? [{ titulo: 'Contas a pagar em até 7 dias', valor: money(payablesDue) }] : []),
      ...(canExpenses && preferences.content.payables && preferences.content.overdue ? [{ titulo: 'Contas a pagar vencidas', valor: money(payablesOverdue) }] : []),
      ...(canCharges && preferences.content.newCharges ? [{ titulo: 'Novas cobranças em aberto', valor: money(newOpen) }] : []),
      ...(canReceipts && preferences.content.receipts ? [{ titulo: 'Recebido líquido ontem', valor: money(receivedCents - reversedCents) }] : []),
    ],
    secoes: sections,
    contasPagar: payableSections,
    contratosVencendo: contractsExpiring,
    novasCobrancas: canCharges && preferences.content.newCharges ? newCharges : [],
    recebimentos: receipts,
    totalRecebidoOntem: money(receivedCents), totalEstornadoOntem: money(reversedCents),
  };
}

function centsFromFormatted(value: string): number {
  const normalized = value.replace(/[^0-9,.-]/g, '').replaceAll('.', '').replace(',', '.');
  return Math.round(Number(normalized) * 100) || 0;
}

async function reserveSend(day: string, userId: string, email: string): Promise<string | null> {
  const retryBefore = new Date(Date.now() - 10 * 60_000).toISOString();
  const maxAttempts = 3;
  return withTransaction({ system: 'email:daily-summary:v1', reason: 'Reserva de resumo financeiro diário', category: 'business', module: 'email' }, async (db, audit) => {
    const [existing] = await db.select({ id: email_resumos_diarios.id, estado: email_resumos_diarios.estado, tentativas: email_resumos_diarios.tentativas, atualizadoEm: email_resumos_diarios.atualizado_em }).from(email_resumos_diarios)
      .where(and(eq(email_resumos_diarios.data_resumo, day), eq(email_resumos_diarios.usuario_id, userId))).limit(1);
    if (existing) {
      if (existing.estado !== 'falhou' || existing.tentativas >= maxAttempts || existing.atualizadoEm >= retryBefore) return null;
      const [retried] = await db.update(email_resumos_diarios).set({ estado: 'enviando', tentativas: existing.tentativas + 1, email_destino: email,
        id_mensagem_google: null, erro_resumido: null, atualizado_em: audit.updated_at, enviado_em: null })
        .where(and(eq(email_resumos_diarios.id, existing.id), eq(email_resumos_diarios.estado, 'falhou'), lt(email_resumos_diarios.atualizado_em, retryBefore)))
        .returning({ id: email_resumos_diarios.id });
      return retried?.id ?? null;
    }
    const [row] = await db.insert(email_resumos_diarios).values({
      data_resumo: day, usuario_id: userId, email_destino: email, estado: 'enviando', tentativas: 1,
      criado_em: audit.updated_at, atualizado_em: audit.updated_at,
    }).returning({ id: email_resumos_diarios.id });
    return row?.id ?? null;
  });
}

async function finishSend(id: string, update: { messageId?: string; error?: string }): Promise<void> {
  await withTransaction({ system: 'email:daily-summary:v1', reason: update.error ? 'Falha no envio do resumo financeiro' : 'Resumo financeiro enviado', category: 'business', module: 'email' }, async (db, audit) => {
    await db.update(email_resumos_diarios).set({
      estado: update.error ? 'falhou' : 'enviado', id_mensagem_google: update.messageId ?? null,
      erro_resumido: update.error?.slice(0, 500) ?? null, atualizado_em: audit.updated_at,
      enviado_em: update.error ? null : audit.updated_at,
    }).where(eq(email_resumos_diarios.id, id));
  });
}

function isEmail(value: string): boolean { return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value); }

export async function sendDailyFinancialSummaries(): Promise<{ enviadas: number; semConteudo: number; duplicadas: number; falhas: number }> {
  const now = new Date();
  const retryBefore = new Date(now.getTime() - 10 * 60_000).toISOString();
  const config = loadConfig();
  const [activeUsers, grants, preferencesRows, deliveries, tenantEmailRows] = await withRead(async db => Promise.all([
    db.select().from(usuarios).where(eq(usuarios.status, 'ativo')),
    db.select({ userId: usuario_permissoes.usuario_id, permission: usuario_permissoes.permissao_codigo }).from(usuario_permissoes),
    db.select().from(email_preferencias),
    db.select({ userId: email_resumos_diarios.usuario_id, day: email_resumos_diarios.data_resumo, state: email_resumos_diarios.estado, attempts: email_resumos_diarios.tentativas, updatedAt: email_resumos_diarios.atualizado_em }).from(email_resumos_diarios).where(gte(email_resumos_diarios.data_resumo, new Date(now.getTime() - 2 * DAY_MS).toISOString().slice(0, 10))),
    db.select({ email: locatarios.email }).from(locatarios),
  ]));
  const grantsByUser = new Map<string, string[]>();
  for (const grant of grants) grantsByUser.set(grant.userId, [...(grantsByUser.get(grant.userId) ?? []), grant.permission]);
  const deliveryByUserDay = new Map(deliveries.map(row => [`${row.userId}:${row.day}`, row]));
  const preferencesByUser = new Map(preferencesRows.map(row => [row.usuario_id, row.preferencias]));
  const tenantEmails = new Set(tenantEmailRows.map(row => row.email?.trim().toLowerCase()).filter((email): email is string => Boolean(email)));
  const allowedUsers = new Set(config.EMAIL_DAILY_SUMMARY_USER_ALLOWLIST);
  const recipients = activeUsers
    .filter(user => !allowedUsers.size || allowedUsers.has(user.email.trim().toLowerCase()))
    .map(user => ({ user, preferences: normalizeEmailPreferences(preferencesByUser.get(user.id) ?? DEFAULT_EMAIL_PREFERENCES), permissions: new Set(permissionsFor(user.papel_codigo, grantsByUser.get(user.id) ?? [])) }))
    .filter(({ user, preferences }) => {
      const schedule = emailScheduleAt(preferences, now);
      if (!schedule.due || !Object.values(preferences.content).some(Boolean)) return false;
      const previous = deliveryByUserDay.get(`${user.id}:${schedule.day}`);
      return !previous || (previous.state === 'falhou' && previous.attempts < 3 && previous.updatedAt < retryBefore);
    })
    .filter(({ permissions }) => [PERMISSIONS.COBRANCAS_LER, PERMISSIONS.RECEBIMENTOS_LER, PERMISSIONS.NEGOCIACOES_LER, PERMISSIONS.DESPESAS_LER, PERMISSIONS.CONTRATOS_LER].some(permission => permissions.has(permission)));
  if (!recipients.length) return { enviadas: 0, semConteudo: 0, duplicadas: 0, falhas: 0 };

  const needsCharges = recipients.some(({ permissions }) => permissions.has(PERMISSIONS.COBRANCAS_LER) || permissions.has(PERMISSIONS.NEGOCIACOES_LER));
  const charges = needsCharges ? (await listCharges({} as ChargeListQuery)).data : [] as Charge[];
  const needsExpenses = recipients.some(({ permissions, preferences }) => permissions.has(PERMISSIONS.DESPESAS_LER) && preferences.content.payables);
  const expenses = needsExpenses ? (await listExpenses({} as ExpenseListQuery)).data : [] as Expense[];
  const needsContracts = recipients.some(({ permissions, preferences }) => permissions.has(PERMISSIONS.CONTRATOS_LER) && preferences.content.contractExpirations);
  const contractEnds = needsContracts ? await activeContractEnds() : [];
  const receiptCache = new Map<string, Awaited<ReturnType<typeof previousDayReceipts>>>();
  const publicUrl = config.APP_PUBLIC_URL || config.corsOrigins[0] || '';
  let enviadas = 0, semConteudo = 0, duplicadas = 0, falhas = 0;

  for (const { user, permissions, preferences } of recipients) {
    const today = emailScheduleAt(preferences, now).day;
    const yesterday = shiftDate(today, -1);
    const destination = user.papel_codigo === 'master' ? preferences.destinatarioEmail || user.email : user.email;
    if (!isEmail(destination)) {
      falhas += 1;
      logger.warn('DAILY_SUMMARY_INVALID_RECIPIENT', { userId: user.id, module: 'email' }, 'Resumo diário ignorado: endereço interno inválido.');
      continue;
    }
    if (tenantEmails.has(destination.trim().toLowerCase())) {
      falhas += 1;
      logger.warn('DAILY_SUMMARY_TENANT_RECIPIENT_BLOCKED', { userId: user.id, module: 'email' }, 'Resumo interno bloqueado: o endereço está cadastrado para um locatário.');
      continue;
    }
    const cacheKey = `${yesterday}:${preferences.timezone}`;
    if (permissions.has(PERMISSIONS.RECEBIMENTOS_LER) && preferences.content.receipts && !receiptCache.has(cacheKey)) receiptCache.set(cacheKey, await previousDayReceipts(yesterday, preferences.timezone));
    const data = buildRecipientData(user.nome, permissions, charges, receiptCache.get(cacheKey) ?? [], today, yesterday, publicUrl, preferences, expenses, contractEnds);
    if (!data) { semConteudo += 1; continue; }
    const deliveryId = await reserveSend(today, user.id, destination);
    if (!deliveryId) { duplicadas += 1; continue; }
    try {
      const message = renderDailySummary(data);
      const result = await sendGmailMessage({ to: destination, ...message });
      await finishSend(deliveryId, { messageId: result.messageId });
      enviadas += 1;
      logger.info('DAILY_SUMMARY_EMAIL_SENT', { userId: user.id, entity: 'email_resumos_diarios', entityId: deliveryId, module: 'email', outcome: 'success' }, 'Resumo financeiro diário enviado.');
    } catch (error) {
      const safeError = error instanceof Error ? error.message : 'Falha desconhecida no envio.';
      await finishSend(deliveryId, { error: safeError });
      falhas += 1;
      logger.error('DAILY_SUMMARY_EMAIL_FAILED', { userId: user.id, entity: 'email_resumos_diarios', entityId: deliveryId, module: 'email', outcome: 'failure', error: safeError }, 'Falha ao enviar resumo financeiro diário.');
    }
  }
  return { enviadas, semConteudo, duplicadas, falhas };
}

