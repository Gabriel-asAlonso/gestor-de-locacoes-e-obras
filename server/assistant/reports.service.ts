import { and, eq, gte, lte } from 'drizzle-orm';
import { cobranca_itens, cobrancas, contratos, recebimento_alocacoes, recebimentos } from '../../db/schema.ts';
import { fromHundredths, toHundredths } from '../../db/fixed-point.ts';
import { withRead } from '../database/connection.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { listProperties } from '../properties/properties.service.ts';
import type { RentalIncomeDraft } from './reports.dto.ts';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const monthNames: Record<string, number> = {
  janeiro: 1, jan: 1, fevereiro: 2, fev: 2, marco: 3, mar: 3, abril: 4, abr: 4,
  maio: 5, mai: 5, junho: 6, jun: 6, julho: 7, jul: 7, agosto: 8, ago: 8,
  setembro: 9, set: 9, outubro: 10, out: 10, novembro: 11, nov: 11, dezembro: 12, dez: 12,
};

type MonthRange = { startMonth: string; endMonth: string };
const asMonth = (month: number, year: number) => `${year}-${String(month).padStart(2, '0')}`;

export function parseReportPeriod(text: string): MonthRange | null {
  const value = normalize(text);
  const explicit = [...value.matchAll(/\b(0?[1-9]|1[0-2])\s*[/-]\s*(20\d{2})\b/g)]
    .map((match) => asMonth(Number(match[1]), Number(match[2])));
  if (explicit.length >= 2) return { startMonth: explicit[0]!, endMonth: explicit[1]! };
  if (explicit.length === 1) return { startMonth: explicit[0]!, endMonth: explicit[0]! };
  const iso = [...value.matchAll(/\b(20\d{2})-(0?[1-9]|1[0-2])\b/g)]
    .map((match) => asMonth(Number(match[2]), Number(match[1])));
  if (iso.length >= 2) return { startMonth: iso[0]!, endMonth: iso[1]! };
  if (iso.length === 1) return { startMonth: iso[0]!, endMonth: iso[0]! };

  const rangeWithSharedYear = /\b(?:de\s+)?(janeiro|jan|fevereiro|fev|marco|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)\s+(?:a|ate)\s+(janeiro|jan|fevereiro|fev|marco|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)\s+(?:de\s+)?(20\d{2})\b/;
  const sharedYear = rangeWithSharedYear.exec(value);
  if (sharedYear) return {
    startMonth: asMonth(monthNames[sharedYear[1]!]!, Number(sharedYear[3])),
    endMonth: asMonth(monthNames[sharedYear[2]!]!, Number(sharedYear[3])),
  };

  const named = [...value.matchAll(/\b(janeiro|jan|fevereiro|fev|marco|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)\s+(?:de\s+)?(20\d{2})\b/g)]
    .map((match) => asMonth(monthNames[match[1]!]!, Number(match[2])));
  if (named.length >= 2) return { startMonth: named[0]!, endMonth: named[1]! };
  if (named.length === 1) return { startMonth: named[0]!, endMonth: named[0]! };

  const year = /\b(20\d{2})\b/.exec(value)?.[1];
  if (year) return { startMonth: `${year}-01`, endMonth: `${year}-12` };

  const recent = /\b(?:ultimos?|ultimas?)\s+(\d{1,2})\s+meses\b/.exec(value);
  if (recent) {
    const count = Number(recent[1]);
    if (count < 1 || count > 24) return null;
    const now = new Date();
    const end = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const start = end - count + 1;
    return {
      startMonth: asMonth(Math.floor(start % 12) + 1, Math.floor(start / 12)),
      endMonth: asMonth(Math.floor(end % 12) + 1, Math.floor(end / 12)),
    };
  }
  return null;
}

function extractPropertyName(question: string): string | null {
  const match = /\bim[oó]vel\s+(?:(?:chamad[oa]|denominad[oa]|de\s+nome)\s+)?(.+?)(?=\s+(?:teve|recebeu|rendeu|no\s+per[ií]odo|no\s+m[eê]s|em\s+(?:um\s+)?(?:per[ií]odo|\d{1,2}[/-]\d{4}|janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)|de\s+(?:20\d{2}|\d{1,2}[/-]\d{4}|janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)|entre\s+|durante\s+)|[,?.]|$)/i.exec(question);
  const name = match?.[1]?.trim().replace(/[.!?]+$/, '').trim();
  return name && !/^(?:um|uma|algum|alguma|qualquer)$/i.test(normalize(name)) ? name : null;
}

function isReportIntent(question: string) {
  const value = normalize(question);
  return /\b(renda|receita|recebimento|recebidos|aluguel|alugu[eé]is)\b/.test(value) && /\bimovel\b/.test(value);
}

function lastDayOfMonth(month: string) {
  const [year, numericMonth] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, numericMonth!, 0)).toISOString().slice(0, 10);
}

export type RentalIncomeReport = {
  propertyName: string;
  startMonth: string;
  endMonth: string;
  rentBilled: string;
  receiptsOnPropertyCharges: string;
  rentDirectlyAllocated: string;
  chargeCount: number;
  receiptCount: number;
  monthly: Array<{ month: string; rentBilled: string; receipts: string; rentDirectlyAllocated: string }>;
};

function addAmount(target: Map<string, bigint>, key: string, amount: string, sign = 1) {
  target.set(key, (target.get(key) ?? 0n) + BigInt(sign) * toHundredths(amount));
}

export async function buildRentalIncomeReport(propertyId: string, propertyName: string, startMonth: string, endMonth: string): Promise<RentalIncomeReport> {
  const startCompetence = `${startMonth}-01`;
  const endCompetence = `${endMonth}-01`;
  const startDate = startCompetence;
  const endDate = lastDayOfMonth(endMonth);
  return withRead(async (db) => {
    const chargeRows = await db.select({ id: cobrancas.id, competencia: cobrancas.competencia })
      .from(cobrancas).innerJoin(contratos, eq(contratos.id, cobrancas.contrato_id))
      .where(eq(contratos.imovel_id, propertyId));
    const chargeIds = chargeRows.map((row) => row.id);
    const rentByMonth = new Map<string, bigint>();
    const receiptsByMonth = new Map<string, bigint>();
    const allocatedRentByMonth = new Map<string, bigint>();
    const itemRows = chargeIds.length ? await db.select({ chargeId: cobranca_itens.cobranca_id, itemId: cobranca_itens.id, value: cobranca_itens.valor, nature: cobranca_itens.natureza, competence: cobrancas.competencia })
      .from(cobranca_itens).innerJoin(cobrancas, eq(cobrancas.id, cobranca_itens.cobranca_id))
      .innerJoin(contratos, eq(contratos.id, cobrancas.contrato_id))
      .where(and(eq(contratos.imovel_id, propertyId), eq(cobranca_itens.natureza, 'aluguel'), gte(cobrancas.competencia, startCompetence), lte(cobrancas.competencia, endCompetence))) : [];

    for (const item of itemRows) addAmount(rentByMonth, item.competence.slice(0, 7), item.value);

    const receiptRows = chargeIds.length ? await db.select({ date: recebimentos.data_recebimento, value: recebimentos.valor, reversalOf: recebimentos.estorno_de_id })
      .from(recebimentos).innerJoin(cobrancas, eq(cobrancas.id, recebimentos.cobranca_id))
      .innerJoin(contratos, eq(contratos.id, cobrancas.contrato_id))
      .where(and(eq(contratos.imovel_id, propertyId), gte(recebimentos.data_recebimento, startDate), lte(recebimentos.data_recebimento, endDate))) : [];
    for (const receipt of receiptRows) addAmount(receiptsByMonth, receipt.date.slice(0, 7), receipt.value, receipt.reversalOf ? -1 : 1);

    const rentAllocationRows = chargeIds.length ? await db.select({ date: recebimentos.data_recebimento, value: recebimento_alocacoes.valor, reversalOf: recebimentos.estorno_de_id })
      .from(recebimento_alocacoes).innerJoin(recebimentos, eq(recebimentos.id, recebimento_alocacoes.recebimento_id))
      .innerJoin(cobranca_itens, eq(cobranca_itens.id, recebimento_alocacoes.cobranca_item_id))
      .innerJoin(cobrancas, eq(cobrancas.id, cobranca_itens.cobranca_id))
      .innerJoin(contratos, eq(contratos.id, cobrancas.contrato_id))
      .where(and(eq(contratos.imovel_id, propertyId), eq(cobranca_itens.natureza, 'aluguel'), gte(recebimentos.data_recebimento, startDate), lte(recebimentos.data_recebimento, endDate))) : [];
    for (const allocation of rentAllocationRows) addAmount(allocatedRentByMonth, allocation.date.slice(0, 7), allocation.value, allocation.reversalOf ? -1 : 1);

    const monthlyKeys = new Set([...rentByMonth.keys(), ...receiptsByMonth.keys(), ...allocatedRentByMonth.keys()]);
    const monthly = [...monthlyKeys].sort().map((month) => ({
      month, rentBilled: fromHundredths(rentByMonth.get(month) ?? 0n),
      receipts: fromHundredths(receiptsByMonth.get(month) ?? 0n),
      rentDirectlyAllocated: fromHundredths(allocatedRentByMonth.get(month) ?? 0n),
    }));
    const sum = (rows: Map<string, bigint>) => [...rows.values()].reduce((total, value) => total + value, 0n);
    return {
      propertyName, startMonth, endMonth,
      rentBilled: fromHundredths(sum(rentByMonth)),
      receiptsOnPropertyCharges: fromHundredths(sum(receiptsByMonth)),
      rentDirectlyAllocated: fromHundredths(sum(allocatedRentByMonth)),
      chargeCount: chargeRows.filter((row) => row.competencia >= startCompetence && row.competencia <= endCompetence).length,
      receiptCount: receiptRows.length,
      monthly,
    };
  });
}

export type RentalIncomeResult = {
  answer: string;
  reportDraft: RentalIncomeDraft | null;
  incomeReport: RentalIncomeReport | null;
};

export async function prepareRentalIncomeReport(question: string, existingDraft: RentalIncomeDraft | null | undefined, permissions: readonly string[]): Promise<RentalIncomeResult | null> {
  const continuing = existingDraft?.kind === 'report.rental-income';
  if (!continuing && !isReportIntent(question)) return null;

  const required = [PERMISSIONS.IMOVEIS_LER, PERMISSIONS.COBRANCAS_LER, PERMISSIONS.RECEBIMENTOS_LER];
  const missingPermission = required.find((permission) => !permissions.includes(permission));
  if (missingPermission) return {
    answer: 'Sua conta não tem todas as permissões necessárias para consultar o relatório do imóvel. São necessárias permissões de leitura de imóveis, cobranças e recebimentos. Nenhum dado foi alterado.',
    reportDraft: null, incomeReport: null,
  };

  const reportDraft: RentalIncomeDraft = continuing
    ? { ...existingDraft }
    : { kind: 'report.rental-income', propertyName: extractPropertyName(question), startMonth: null, endMonth: null };
  const range = parseReportPeriod(question);
  if (range) { reportDraft.startMonth = range.startMonth; reportDraft.endMonth = range.endMonth; }
  if (!reportDraft.propertyName) {
    const nameFromReply = question.match(/^\s*(?:o imóvel é|imovel e|chamado|chamada|nome[:=])?\s*([^,.;!?]+)\s*$/i)?.[1]?.trim();
    if (nameFromReply && !parseReportPeriod(question)) reportDraft.propertyName = nameFromReply;
  }

  if (!reportDraft.propertyName) return { answer: 'De qual imóvel você quer consultar a renda? Informe o nome como aparece no sistema.', reportDraft, incomeReport: null };
  if (!reportDraft.startMonth || !reportDraft.endMonth) return {
    answer: 'Qual período devo consultar? Você pode informar, por exemplo, “de janeiro a março de 2026” ou “01/2026 a 03/2026”.',
    reportDraft, incomeReport: null,
  };
  if (reportDraft.startMonth > reportDraft.endMonth) return {
    answer: 'A data inicial ficou depois da data final. Informe o período novamente, do mês inicial ao mês final.',
    reportDraft: { ...reportDraft, startMonth: null, endMonth: null }, incomeReport: null,
  };

  const candidates = (await listProperties({ search: reportDraft.propertyName, sortBy: 'nome', sortOrder: 'asc' })).data;
  const property = candidates.find((item) => normalize(item.nome) === normalize(reportDraft.propertyName!));
  if (!property) {
    const choices = candidates.slice(0, 8).map((item) => item.nome);
    return {
      answer: choices.length
        ? `Não encontrei o nome exato “${reportDraft.propertyName}”. Encontrei estes imóveis parecidos: ${choices.join('; ')}. Qual deles devo consultar?`
        : `Não encontrei um imóvel ativo chamado “${reportDraft.propertyName}”. Confira o nome e tente novamente.`,
      reportDraft: { ...reportDraft, propertyName: null }, incomeReport: null,
    };
  }

  const incomeReport = await buildRentalIncomeReport(property.id, property.nome, reportDraft.startMonth, reportDraft.endMonth);
  const amount = (value: string) => `R$ ${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return {
    answer: `No período de ${reportDraft.startMonth} a ${reportDraft.endMonth}, o imóvel “${property.nome}” teve ${amount(incomeReport.rentBilled)} em aluguel cobrado por competência. Foram registrados ${amount(incomeReport.receiptsOnPropertyCharges)} em recebimentos associados às cobranças do imóvel pela data do recebimento. Desse valor, ${amount(incomeReport.rentDirectlyAllocated)} está diretamente alocado a itens de aluguel.`,
    reportDraft: null, incomeReport,
  };
}
