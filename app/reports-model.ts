import type { ChargeRecord, ContractRecord, ExpenseRecord, PropertyRecord, UnitRecord, WorkFinanceRecord } from './services/registry.service';
import type { WorkRecord } from './works-mocks';
import { cashMovements, cashToday, cashCents } from './cash-flow';

export const REPORT_DEFINITIONS = [
  { id: 'contracts', title: 'Locações e contratos', module: 'Locações', description: 'Imóveis, locatários, valores de aluguel e vigências.', basis: 'Vigência dos contratos', dimension: 'Locatário', permissions: ['contratos:ler'] },
  { id: 'charges', title: 'Cobranças e recebimentos', module: 'Locações', description: 'Valores cobrados, recebidos e saldos de cada cobrança.', basis: 'Vencimento dos itens originais', dimension: 'Locatário', permissions: ['cobrancas:ler', 'recebimentos:ler'] },
  { id: 'expenses', title: 'Despesas e pagamentos', module: 'Financeiro', description: 'Fornecedores, categorias, pagamentos e valores em aberto.', basis: 'Vencimento das despesas', dimension: 'Fornecedor', permissions: ['despesas:ler'] },
  { id: 'works', title: 'Obras e reparos', module: 'Obras', description: 'Situação, prazos e custos comprometidos de cada obra.', basis: 'Obras com execução no período', dimension: 'Responsável', permissions: ['obras:ler'] },
  { id: 'cash', title: 'Fluxo de caixa', module: 'Financeiro', description: 'Entradas, saídas e saldos, com realizado e projetado separados.', basis: 'Data do movimento', dimension: 'Movimentos', permissions: ['cobrancas:ler', 'recebimentos:ler', 'despesas:ler'] },
  { id: 'statements', title: 'Resultado por imóvel e unidade', module: 'Rateios', description: 'Recebimentos, pagamentos, saldos e distribuição por sócio.', basis: 'Competência mensal', dimension: 'Sócio', permissions: ['rateios:ler'] },
] as const;
export type ReportId = typeof REPORT_DEFINITIONS[number]['id'];
export type ReportDefinition = typeof REPORT_DEFINITIONS[number];
export type ReportFilters = { start: string; end: string; property: string; person: string; status: string };
export type RateioReportTarget = {
  key: string; tipo: 'imovel' | 'unidade'; imovelId: string; imovelNome: string; unidadeId: string | null; unidadeNome: string | null;
  receitasCents: number; despesasCents: number; resultadoCents: number; saldoAnteriorCents: number;
  resultadoDisponivelCents: number; saldoNegativoSeguinteCents: number; regraCompleta: boolean;
  regraDistribuicoes: Array<{ socioId: string; socioNome: string; percentualCentesimos: number; valorCents: number }>;
};
export type RateioReportApuration = {
  competencia: string; estado: 'aberto' | 'fechado'; versaoFechamento: number | null; pendencias: string[]; avisos: string[];
  alvos: RateioReportTarget[];
};
export type ReportSources = {
  contracts: ContractRecord[]; charges: ChargeRecord[]; expenses: ExpenseRecord[]; works: WorkRecord[];
  workFinances: Record<string, WorkFinanceRecord>; properties: PropertyRecord[]; units: UnitRecord[]; rateioApuracao?: RateioReportApuration;
};
export type ReportCell = string | number | null;
export type ReportColumn = { key: string; label: string; kind?: 'money' | 'date' | 'number'; total?: boolean; width?: number };
export type ReportRow = Record<string, ReportCell>;
type SourceRow = { property: string; person: string; status: string; dates: string[]; end?: string; targetKey?: string; cells: ReportRow };
export type ReportDocument = {
  id: ReportId; title: string; columns: ReportColumn[]; rows: ReportRow[]; totals: Record<string, number | null>;
  criteria: Array<{ label: string; value: string }>; notes: string[]; generatedAt: string;
};
export const REPORT_UNAVAILABLE = 'A apuração mensal ainda não foi carregada.';
export const hasReportPermission = (id: ReportId, permissions: readonly string[]) => REPORT_DEFINITIONS.find(r => r.id === id)!.permissions.every(p => permissions.includes(p));
export const canViewReports = (permissions: readonly string[]) => REPORT_DEFINITIONS.some(r => hasReportPermission(r.id, permissions));
export const initialReportFilters = (today = cashToday()): ReportFilters => {
  const [year, month] = today.split('-').map(Number);
  return { start: `${today.slice(0, 7)}-01`, end: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10), property: 'all', person: 'all', status: 'all' };
};
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export function validateReportFilters(filters: ReportFilters) {
  if (!validDate(filters.start) || !validDate(filters.end)) return 'Informe as duas datas válidas do período.';
  if (filters.start > filters.end) return 'A data final deve ser igual ou posterior à inicial.';
  if ((Date.parse(filters.end) - Date.parse(filters.start)) / 86400000 > 365) return 'Selecione um período de até 366 dias.';
  return '';
}
export const reportDate = (value: string) => validDate(value) ? value.split('-').reverse().join('/') : value || 'Não informado';
export const reportMoney = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value / 100);
export const displayReportCell = (value: ReportCell | undefined, column: ReportColumn) => value == null ? 'Não informado' : column.kind === 'money' ? reportMoney(Number(value)) : column.kind === 'date' ? reportDate(String(value)) : String(value);

export function reportExpenseProperty(expense: ExpenseRecord, sources: Pick<ReportSources, 'properties' | 'units' | 'contracts'>) {
  if (expense.allocationType === 'Unidade') return sources.units.find(u => u.id === expense.allocationId || u.databaseId === expense.allocationId)?.property ?? '';
  if (expense.allocationType === 'Contrato') return sources.contracts.find(c => c.id === expense.allocationId || c.databaseId === expense.allocationId)?.property ?? '';
  if (expense.allocationType === 'Imóvel') return sources.properties.find(p => p.id === expense.allocationId || p.databaseId === expense.allocationId)?.name ?? '';
  return '';
}
const moneyColumn = (key: string, label: string, total = true): ReportColumn => ({ key, label, kind: 'money', total, width: 18 });
const COLUMNS: Record<ReportId, ReportColumn[]> = {
  contracts: [{ key: 'id', label: 'Contrato' }, { key: 'property', label: 'Imóvel', width: 28 }, { key: 'person', label: 'Locatário', width: 28 }, { key: 'units', label: 'Unidades' }, { key: 'start', label: 'Início', kind: 'date' }, { key: 'end', label: 'Término', kind: 'date' }, moneyColumn('rent', 'Aluguel / mês'), { key: 'status', label: 'Situação' }],
  charges: [{ key: 'id', label: 'Cobrança' }, { key: 'property', label: 'Imóvel', width: 26 }, { key: 'person', label: 'Locatário', width: 26 }, { key: 'competence', label: 'Competência' }, { key: 'due', label: 'Primeiro vencimento original', kind: 'date' }, moneyColumn('billed', 'Cobrado original'), moneyColumn('received', 'Recebido / baixado'), moneyColumn('balance', 'Saldo operacional'), { key: 'status', label: 'Situação' }],
  expenses: [{ key: 'id', label: 'Despesa' }, { key: 'property', label: 'Imóvel', width: 25 }, { key: 'person', label: 'Fornecedor', width: 25 }, { key: 'description', label: 'Descrição', width: 32 }, { key: 'category', label: 'Categoria' }, { key: 'due', label: 'Vencimento', kind: 'date' }, moneyColumn('amount', 'Valor lançado'), moneyColumn('paid', 'Pago'), moneyColumn('balance', 'Saldo'), { key: 'status', label: 'Situação' }],
  works: [{ key: 'id', label: 'Obra' }, { key: 'title', label: 'Intervenção', width: 30 }, { key: 'property', label: 'Imóvel', width: 25 }, { key: 'person', label: 'Responsável', width: 25 }, { key: 'status', label: 'Situação' }, { key: 'start', label: 'Início', kind: 'date' }, { key: 'end', label: 'Término', kind: 'date' }, moneyColumn('budget', 'Previsto + reserva'), moneyColumn('committed', 'Custo comprometido'), moneyColumn('supplierPaid', 'Pago a fornecedores')],
  cash: [{ key: 'date', label: 'Data', kind: 'date' }, { key: 'property', label: 'Imóvel', width: 25 }, { key: 'description', label: 'Descrição', width: 30 }, { key: 'reference', label: 'Origem', width: 30 }, { key: 'person', label: 'Movimento' }, { key: 'status', label: 'Realização' }, moneyColumn('incoming', 'Entrada'), moneyColumn('outgoing', 'Saída'), moneyColumn('running', 'Saldo acumulado', false)],
  statements: [
    { key: 'property', label: 'Imóvel', width: 28 }, { key: 'unit', label: 'Unidade', width: 24 }, { key: 'person', label: 'Sócio', width: 24 },
    { key: 'percentage', label: 'Participação', width: 16 }, moneyColumn('received', 'Recebido', false), moneyColumn('paid', 'Pago', false),
    moneyColumn('monthlyResult', 'Resultado do mês', false), moneyColumn('priorBalance', 'Saldo anterior', false),
    moneyColumn('available', 'Disponível para distribuir', false), moneyColumn('partnerShare', 'Parcela do sócio'),
    moneyColumn('carryForward', 'Saldo negativo seguinte', false), { key: 'status', label: 'Regra' },
  ],
};
function sourceRows(id: ReportId, sources: ReportSources, today: string): SourceRow[] {
  if (id === 'contracts') return sources.contracts.map(c => ({ property: c.property, person: c.tenant, status: ({ ativo: 'Ativo', encerrado: 'Encerrado', rascunho: 'Rascunho', cancelado: 'Cancelado' } as Record<string, string>)[c.estado] ?? c.estado, dates: [c.startIso ?? ''], end: c.endIso ?? '', cells: { id: c.id, property: c.property, person: c.tenant, units: c.units.join(', '), start: c.startIso ?? null, end: c.endIso ?? null, rent: cashCents(c.rent) } }));
  if (id === 'charges') return sources.charges.map(c => ({ property: c.property, person: c.tenant, status: c.status, dates: c.items.map(i => i.dueDateIso), cells: { id: c.id, property: c.property, person: c.tenant, competence: c.competence, due: c.items.map(i => i.dueDateIso).filter(Boolean).sort()[0] ?? null, billed: c.items.reduce((n, i) => n + cashCents(i.amount), 0), received: cashCents(c.receivedAmount ?? c.items.reduce((n, i) => n + i.received, 0)), balance: cashCents(c.operationalBalance ?? c.items.reduce((n, i) => n + i.amount - i.received, 0)) } }));
  if (id === 'expenses') return sources.expenses.map(e => ({ property: reportExpenseProperty(e, sources), person: e.supplier, status: e.status === 'Pendente' ? 'Em aberto' : e.status, dates: [e.dueIso], cells: { id: e.id, property: reportExpenseProperty(e, sources) || 'Sem vínculo direto com imóvel', person: e.supplier, description: e.description, category: e.category, due: e.dueIso, amount: cashCents(e.amount), paid: (e.payments ?? []).reduce((sum, p) => sum + cashCents(p.amount), 0), balance: cashCents(e.balance) } }));
  if (id === 'works') return sources.works.map(w => { const f = w.databaseId ? sources.workFinances[w.databaseId] : undefined; return { property: w.property, person: w.manager, status: w.status, dates: [w.startDateIso], end: w.endDateIso, cells: { id: w.id, title: w.title, property: w.property, person: w.manager, start: w.startDateIso, end: w.endDateIso, budget: cashCents(w.budget) + cashCents(w.reserve ?? 0), committed: f ? cashCents(f.totalCommitted) : null, supplierPaid: f ? cashCents(f.supplierPaid) : null } }; });
  if (id === 'cash') return cashMovements(sources.charges, sources.expenses, today, e => reportExpenseProperty(e, sources)).movements.map(m => ({ property: m.property, person: m.direction === 'in' ? 'Entradas' : 'Saídas', status: m.phase === 'actual' ? 'Realizado' : 'Projetado', dates: [m.date], cells: { date: m.date, property: m.property || 'Sem vínculo direto com imóvel', description: m.title, reference: m.context, incoming: m.direction === 'in' ? m.cents : 0, outgoing: m.direction === 'out' ? m.cents : 0 } }));
  if (id === 'statements') {
    const apuration = sources.rateioApuracao;
    if (!apuration) return [];
    return apuration.alvos.flatMap(target => {
      const distributions = target.regraDistribuicoes.length ? target.regraDistribuicoes : [null];
      return distributions.map(distribution => ({
        property: target.imovelNome,
        person: distribution?.socioNome ?? 'Sem sócio definido',
        status: target.regraCompleta ? 'Distribuição completa' : 'Regra incompleta',
        dates: [`${apuration.competencia}-01`],
        targetKey: target.key,
        cells: {
          id: target.key, property: target.imovelNome, unit: target.unidadeNome ?? 'Imóvel integral',
          person: distribution?.socioNome ?? 'Sem sócio definido',
          percentage: distribution ? `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(distribution.percentualCentesimos / 100)}%` : null,
          received: target.receitasCents, paid: target.despesasCents, monthlyResult: target.resultadoCents,
          priorBalance: target.saldoAnteriorCents, available: target.resultadoDisponivelCents,
          partnerShare: target.regraCompleta ? distribution?.valorCents ?? 0 : null,
          carryForward: target.saldoNegativoSeguinteCents, status: target.regraCompleta ? 'Completa' : 'Incompleta',
        },
      }));
    });
  }
  return [];
}
export function reportFilterOptions(id: ReportId, sources: ReportSources, permissions: readonly string[], today = cashToday()) {
  if (!hasReportPermission(id, permissions)) return { properties: [], persons: [], statuses: [] };
  const rows = sourceRows(id, sources, today);
  const unique = (key: 'property' | 'person' | 'status') => [...new Set(rows.map(r => r[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return { properties: unique('property'), persons: unique('person'), statuses: unique('status') };
}
export function buildReportDocument(id: ReportId, filters: ReportFilters, sources: ReportSources, permissions: readonly string[], generatedAt = new Date().toISOString(), today = cashToday()): ReportDocument {
  if (!hasReportPermission(id, permissions)) throw new Error('Seu perfil não permite consultar ou exportar este relatório.');
  const error = validateReportFilters(filters); if (error) throw new Error(error);
  if (id === 'statements' && (!sources.rateioApuracao || sources.rateioApuracao.competencia !== filters.start.slice(0, 7))) throw new Error(REPORT_UNAVAILABLE);
  if (id === 'statements' && (filters.start !== `${filters.start.slice(0, 7)}-01` || filters.end !== new Date(Date.UTC(Number(filters.start.slice(0, 4)), Number(filters.start.slice(5, 7)), 0)).toISOString().slice(0, 10))) throw new Error('Selecione uma competência mensal completa.');
  const definition = REPORT_DEFINITIONS.find(r => r.id === id)!;
  const scope = sourceRows(id, sources, today).filter(r => (filters.property === 'all' || r.property === filters.property) && (filters.person === 'all' || r.person === filters.person) && (filters.status === 'all' || r.status === filters.status));
  const inPeriod = (r: SourceRow) => r.end !== undefined ? validDate(r.dates[0]) && validDate(r.end) && r.dates[0] <= filters.end && r.end >= filters.start : r.dates.some(d => validDate(d) && d >= filters.start && d <= filters.end);
  const missingDates = scope.filter(r => !r.dates.some(validDate) || (r.end !== undefined && !validDate(r.end))).length;
  const selected = scope.filter(inPeriod);
  if (id === 'statements') selected.sort((a, b) => a.property.localeCompare(b.property, 'pt-BR') || String(a.cells.unit).localeCompare(String(b.cells.unit), 'pt-BR') || a.person.localeCompare(b.person, 'pt-BR'));
  let opening = 0;
  if (id === 'cash') { opening = scope.filter(r => r.dates[0] < filters.start).reduce((n, r) => n + Number(r.cells.incoming) - Number(r.cells.outgoing), 0); selected.sort((a, b) => a.dates[0].localeCompare(b.dates[0])); }
  let running = opening;
  const rows: ReportRow[] = selected.map(r => { if (id === 'cash') running += Number(r.cells.incoming) - Number(r.cells.outgoing); return { ...r.cells, status: r.status, ...(id === 'cash' ? { person: r.person, running } : {}) }; });
  const totals: Record<string, number | null> = {};
  for (const col of COLUMNS[id].filter(c => c.total)) totals[col.key] = rows.some(row => row[col.key] == null) ? null : rows.reduce((sum, row) => sum + (typeof row[col.key] === 'number' ? Number(row[col.key]) : 0), 0);
  if (id === 'statements') {
    const uniqueTargets = new Map(selected.map(row => [row.targetKey ?? String(row.cells.id), row]));
    for (const key of ['received', 'paid', 'monthlyResult', 'priorBalance', 'available', 'carryForward']) {
      totals[key] = [...uniqueTargets.values()].reduce((sum, row) => sum + Number(row.cells[key] ?? 0), 0);
    }
  }
  const notes = ['Posição atual dos dados na emissão. O período seleciona registros; não reconstitui saldos históricos.'];
  if (id === 'charges') notes.push('Inclui cada cobrança uma vez quando ao menos um item original vence no período. Valores incluem todos os itens da cobrança. O saldo operacional respeita negociações; recebido/baixado inclui as alocações de liquidação e pode diferir de entrada em caixa. Consulte Fluxo de caixa para valores por data de crédito.');
  if (id === 'expenses') notes.push('Pago soma somente pagamentos efetivos não estornados. Despesas vinculadas a carteira ou sem vínculo resolvido não são atribuídas artificialmente a um imóvel. Não inclui contratações de Obras.');
  if (id === 'works') notes.push('Custo comprometido inclui equipe e fornecedores. Pago a fornecedores representa pagamentos efetivos; equipe comprometida não é pagamento. Os valores são da posição atual da obra, não apenas movimentações do período.');
  if (id === 'cash') notes.push(`Abertura dos movimentos disponíveis no recorte: ${reportMoney(opening)}. Realizado usa data do crédito/pagamento; projetado usa vencimentos futuros. Pendências vencidas não são deslocadas para o futuro. Não inclui financeiro de Obras. O saldo é derivado dos registros, não um saldo bancário.`);
  if (id === 'contracts') notes.push('Inclui contratos cuja vigência intersecta o período. Aluguel mensal é o valor-base, sem encargos adicionais.');
  if (id === 'statements') {
    const apuration = sources.rateioApuracao!;
    notes.push('Considera somente receitas efetivamente recebidas e despesas efetivamente pagas na competência. O resultado negativo anterior é compensado no mesmo imóvel/unidade antes da distribuição. Linhas podem repetir totais do alvo para identificar cada sócio; totais financeiros contam cada alvo uma única vez.');
    notes.push(apuration.versaoFechamento ? `Os valores vêm do fechamento preservado versão ${apuration.versaoFechamento}.` : 'Os valores representam a apuração atual, ainda sem fechamento mensal.');
    if (apuration.pendencias.length) notes.push(`Pendências da apuração: ${apuration.pendencias.join(' ')}.`);
    if (selected.some(row => row.status === 'Regra incompleta')) notes.push('Regras incompletas impedem o fechamento; parcelas de sócio não são apresentadas como valor distribuído enquanto a regra não totalizar 100%.');
  }
  if (missingDates) notes.push(`${missingDates} registro(s) sem datas válidas não foram incluídos no recorte.`);
  if (id === 'works' && rows.some(r => r.committed === null)) notes.push('Obras sem resumo financeiro aparecem como Não informado, sem substituir ausência por zero.');
  const periodValue = id === 'statements' ? new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${filters.start.slice(0, 7)}-01T12:00:00Z`)) : `${reportDate(filters.start)} a ${reportDate(filters.end)}`;
  const criteria = [{ label: definition.basis, value: periodValue }, { label: 'Imóvel', value: filters.property === 'all' ? 'Todos os imóveis' : filters.property }, { label: definition.dimension, value: filters.person === 'all' ? 'Todos' : filters.person }, { label: id === 'statements' ? 'Regra' : 'Situação', value: filters.status === 'all' ? 'Todas' : filters.status }];
  if (id === 'statements') criteria.push({ label: 'Fechamento', value: sources.rateioApuracao!.versaoFechamento ? `Fechado · versão ${sources.rateioApuracao!.versaoFechamento}` : 'Em aberto' });
  return { id, title: definition.title, columns: COLUMNS[id], rows, totals, criteria, notes, generatedAt };
}
