/**
 * Relatórios financeiros de valores em aberto para o assistente. Reaproveita
 * listCharges e listExpenses, cujo estado (saldo e situação) já é derivado e testado
 * nos módulos de cobranças e despesas, para que os totais batam com o resto do sistema.
 */
import { and, eq, gte, lte } from 'drizzle-orm';
import { obras, pagamentos_despesa, recebimentos } from '../../db/schema.ts';
import { fromHundredths, toHundredths } from '../../db/fixed-point.ts';
import { withRead } from '../database/connection.ts';
import { NotFoundError } from '../common/errors.ts';
import { listCharges } from '../charges/charges.service.ts';
import type { ChargeListQuery } from '../charges/dto.ts';
import { listExpenses } from '../expenses/expenses.service.ts';
import type { ExpenseListQuery } from '../expenses/dto.ts';
import { today } from '../charges/derive.ts';
import { workFinance } from '../work-finance/finance.service.ts';

export type FinancialReportKind = 'recebiveis' | 'pagaveis';

export interface FinancialReportLine {
  codigo: string;
  descricao: string;
  parte: string;
  vencimento: string;
  saldo: string;
  status: string;
}

export interface FinancialReport {
  kind: FinancialReportKind;
  title: string;
  reference: string;
  total: string;
  overdue: string;
  dueSoon: string;
  count: number;
  overdueCount: number;
  top: FinancialReportLine[];
}

const toCents = (value: string) => Math.round(Number(value) * 100);
const fromCents = (cents: number) => (cents / 100).toFixed(2);
const TOP_LIMIT = 10;

export async function buildReceivablesReport(): Promise<FinancialReport> {
  const reference = today();
  const charges = (await listCharges({} as ChargeListQuery)).data;
  let overdue = 0;
  let dueSoon = 0;
  let overdueCount = 0;
  const open: FinancialReportLine[] = [];
  for (const charge of charges) {
    const parts = (charge.negociacaoVigente?.parcelas ?? charge.itens)
      .map(part => ({ vencimento: part.vencimento, saldoCents: toCents(part.saldo) }))
      .filter(part => part.saldoCents > 0);
    if (!parts.length) continue;
    let chargeOverdue = 0;
    let chargeOpen = 0;
    for (const part of parts) {
      chargeOpen += part.saldoCents;
      if (part.vencimento < reference) { overdue += part.saldoCents; chargeOverdue += part.saldoCents; }
      else dueSoon += part.saldoCents;
    }
    if (chargeOverdue > 0) overdueCount++;
    const earliestOpen = parts.map(part => part.vencimento).sort()[0] ?? charge.competencia;
    open.push({
      codigo: String(charge.codigo), descricao: `${String(charge.locatarioNome)} · ${String(charge.imovelNome)}`,
      parte: String(charge.carteiraNome), vencimento: String(earliestOpen), saldo: fromCents(chargeOpen), status: String(charge.statusDerivado),
    });
  }
  open.sort((a, b) => toCents(b.saldo) - toCents(a.saldo));
  return {
    kind: 'recebiveis', title: 'Recebíveis em aberto', reference,
    total: fromCents(overdue + dueSoon), overdue: fromCents(overdue), dueSoon: fromCents(dueSoon),
    count: open.length, overdueCount, top: open.slice(0, TOP_LIMIT),
  };
}

export async function buildPayablesReport(): Promise<FinancialReport> {
  const reference = today();
  const expenses = (await listExpenses({} as ExpenseListQuery)).data;
  let overdue = 0;
  let dueSoon = 0;
  let overdueCount = 0;
  const open: FinancialReportLine[] = [];
  for (const expense of expenses) {
    const saldoCents = toCents(expense.saldo);
    if (saldoCents <= 0) continue;
    if (expense.vencimento < reference) { overdue += saldoCents; overdueCount++; }
    else dueSoon += saldoCents;
    open.push({
      codigo: String(expense.codigo ?? '—'), descricao: String(expense.descricao), parte: String(expense.fornecedorNome),
      vencimento: String(expense.vencimento), saldo: fromCents(saldoCents), status: String(expense.statusDerivado),
    });
  }
  open.sort((a, b) => toCents(b.saldo) - toCents(a.saldo));
  return {
    kind: 'pagaveis', title: 'Contas a pagar em aberto', reference,
    total: fromCents(overdue + dueSoon), overdue: fromCents(overdue), dueSoon: fromCents(dueSoon),
    count: open.length, overdueCount, top: open.slice(0, TOP_LIMIT),
  };
}

export function buildFinancialReport(kind: FinancialReportKind): Promise<FinancialReport> {
  return kind === 'pagaveis' ? buildPayablesReport() : buildReceivablesReport();
}

function lastDayOfMonth(month: string) {
  const [year, numericMonth] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, numericMonth!, 0)).toISOString().slice(0, 10);
}

export interface CashflowReport {
  startMonth: string;
  endMonth: string;
  inflow: string;
  outflow: string;
  net: string;
  receiptCount: number;
  paymentCount: number;
  monthly: Array<{ month: string; inflow: string; outflow: string; net: string }>;
}

/** Fluxo de caixa realizado: recebimentos (entradas) e pagamentos de despesa (saídas) no período, líquidos de estornos. */
export async function buildCashflowReport(startMonth: string, endMonth: string): Promise<CashflowReport> {
  const startDate = `${startMonth}-01`;
  const endDate = lastDayOfMonth(endMonth);
  return withRead(async db => {
    const [receiptRows, paymentRows] = await Promise.all([
      db.select({ date: recebimentos.data_recebimento, value: recebimentos.valor, reversalOf: recebimentos.estorno_de_id })
        .from(recebimentos).where(and(gte(recebimentos.data_recebimento, startDate), lte(recebimentos.data_recebimento, endDate))),
      db.select({ date: pagamentos_despesa.data_pagamento, value: pagamentos_despesa.valor, reversalOf: pagamentos_despesa.estorno_de_id })
        .from(pagamentos_despesa).where(and(gte(pagamentos_despesa.data_pagamento, startDate), lte(pagamentos_despesa.data_pagamento, endDate))),
    ]);
    const inByMonth = new Map<string, bigint>();
    const outByMonth = new Map<string, bigint>();
    const add = (target: Map<string, bigint>, month: string, value: bigint) => target.set(month, (target.get(month) ?? 0n) + value);
    for (const row of receiptRows) add(inByMonth, row.date.slice(0, 7), (row.reversalOf ? -1n : 1n) * toHundredths(row.value));
    for (const row of paymentRows) add(outByMonth, row.date.slice(0, 7), (row.reversalOf ? -1n : 1n) * toHundredths(row.value));
    const months = [...new Set([...inByMonth.keys(), ...outByMonth.keys()])].sort();
    const monthly = months.map(month => {
      const inflow = inByMonth.get(month) ?? 0n;
      const outflow = outByMonth.get(month) ?? 0n;
      return { month, inflow: fromHundredths(inflow), outflow: fromHundredths(outflow), net: fromHundredths(inflow - outflow) };
    });
    const totalIn = [...inByMonth.values()].reduce((sum, value) => sum + value, 0n);
    const totalOut = [...outByMonth.values()].reduce((sum, value) => sum + value, 0n);
    return {
      startMonth, endMonth, inflow: fromHundredths(totalIn), outflow: fromHundredths(totalOut), net: fromHundredths(totalIn - totalOut),
      receiptCount: receiptRows.length, paymentCount: paymentRows.length, monthly,
    };
  });
}

export interface PortfolioPositionLine { carteira: string; total: string; overdue: string; dueSoon: string; count: number }
export interface PortfolioPositionReport { reference: string; total: string; overdue: string; count: number; portfolios: PortfolioPositionLine[] }

/** Posição de recebíveis em aberto agrupada por carteira. */
export async function buildPortfolioPositionReport(): Promise<PortfolioPositionReport> {
  const reference = today();
  const charges = (await listCharges({} as ChargeListQuery)).data;
  const byPortfolio = new Map<string, { overdue: number; dueSoon: number; count: number }>();
  let overdue = 0;
  let dueSoon = 0;
  let count = 0;
  for (const charge of charges) {
    const parts = (charge.negociacaoVigente?.parcelas ?? charge.itens)
      .map(part => ({ vencimento: part.vencimento, saldoCents: toCents(part.saldo) }))
      .filter(part => part.saldoCents > 0);
    if (!parts.length) continue;
    const key = String(charge.carteiraNome);
    const bucket = byPortfolio.get(key) ?? { overdue: 0, dueSoon: 0, count: 0 };
    bucket.count++;
    count++;
    for (const part of parts) {
      if (part.vencimento < reference) { bucket.overdue += part.saldoCents; overdue += part.saldoCents; }
      else { bucket.dueSoon += part.saldoCents; dueSoon += part.saldoCents; }
    }
    byPortfolio.set(key, bucket);
  }
  const portfolios = [...byPortfolio.entries()]
    .map(([carteira, value]) => ({
      carteira, total: fromCents(value.overdue + value.dueSoon), overdue: fromCents(value.overdue),
      dueSoon: fromCents(value.dueSoon), count: value.count,
    }))
    .sort((a, b) => toCents(b.total) - toCents(a.total));
  return { reference, total: fromCents(overdue + dueSoon), overdue: fromCents(overdue), count, portfolios };
}

export interface WorkCostReport {
  workTitle: string;
  equipeCusto: string;
  contratado: string;
  pago: string;
  pendente: string;
  aportesRecebidos: string;
  ajustesLiquidos: string;
  caixaDisponivel: string;
}

/** Custo e caixa de uma obra, reaproveitando a agregação já testada do financeiro de obra. */
export async function buildWorkCostReport(obraId: string): Promise<WorkCostReport> {
  const [work] = await withRead(db => db.select({ titulo: obras.titulo }).from(obras).where(eq(obras.id, obraId)).limit(1));
  if (!work) throw new NotFoundError('Obra não encontrada.');
  const finance = await workFinance(obraId);
  return {
    workTitle: String(work.titulo),
    equipeCusto: finance.equipeCusto, contratado: finance.fornecedoresContratado, pago: finance.fornecedoresPago,
    pendente: finance.fornecedoresPendente, aportesRecebidos: finance.aportesRecebidos,
    ajustesLiquidos: finance.ajustesLiquidos, caixaDisponivel: finance.caixaDisponivel,
  };
}
