import type { WorkSupplier } from './work-detail-mocks';

export const cents = (value: number) => Math.round((value + Number.EPSILON) * 100);
export const pendingCents = (row: WorkSupplier) => Math.max(0, cents(row.contractedAmount) - cents(row.paidAmount));
export const normalizeWorkSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
export const supplierKey = (row: WorkSupplier) => row.supplierDatabaseId ?? normalizeWorkSearch(row.name.trim());
export type WorkPaymentFilters = { query: string; month: string; status: 'pending' | 'paid' | 'all'; supplier: string; kind: string; origin: string };

export function filterWorkPayments(rows: WorkSupplier[], filters: WorkPaymentFilters) {
  const query = normalizeWorkSearch(filters.query.trim());
  return rows.filter(row => {
    const payments = row.payments.filter(payment => !payment.reversed && !payment.reversalOf);
    const searchable = [row.id, row.name, row.description, row.documentNumber ?? '', ...payments.map(payment => payment.reference ?? '')].join(' ');
    return (!query || normalizeWorkSearch(searchable).includes(query))
      && (!filters.month || row.dueDateIso.startsWith(filters.month))
      && (!filters.supplier || supplierKey(row) === filters.supplier)
      && (!filters.kind || (filters.kind === 'tributo' ? row.expenseKind === 'tributo' : row.expenseKind !== 'tributo' && row.supplyType === filters.kind))
      && (!filters.origin || payments.some(payment => payment.origin === filters.origin))
      && (filters.status === 'all' || (filters.status === 'pending' ? pendingCents(row) > 0 : pendingCents(row) === 0));
  }).sort((a, b) => a.dueDateIso.localeCompare(b.dueDateIso) || a.id.localeCompare(b.id));
}

export function groupWorkSuppliers(rows: WorkSupplier[]) {
  const groups = new Map<string, { key: string; name: string; count: number; contractedCents: number; paidCents: number; pendingCents: number }>();
  for (const row of rows) {
    const key = supplierKey(row);
    const group = groups.get(key) ?? { key, name: row.name, count: 0, contractedCents: 0, paidCents: 0, pendingCents: 0 };
    group.count++;
    group.contractedCents += cents(row.contractedAmount);
    group.paidCents += cents(row.paidAmount);
    group.pendingCents += pendingCents(row);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
