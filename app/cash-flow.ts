import type { ChargeRecord, ExpenseRecord } from './services/registry.service';

export type CashMovement = {
  id: string; recordId: string; kind: 'charge' | 'expense'; date: string; cents: number;
  direction: 'in' | 'out'; phase: 'actual' | 'forecast'; title: string; context: string; category: string; property: string;
};
export type CashDay = { date: string; actualIn: number; actualOut: number; forecastIn: number; forecastOut: number; balance: number };
export const cashCents = (value: number) => Number.isFinite(value) ? Math.round(value * 100) : 0;
export function cashToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function cashAddDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10);
}
export function cashMovements(charges: ChargeRecord[], expenses: ExpenseRecord[], today: string, expenseProperty: (expense: ExpenseRecord) => string): { movements: CashMovement[]; overdue: CashMovement[] } {
  const movements: CashMovement[] = [], overdue: CashMovement[] = [];
  for (const charge of charges) {
    const base = { recordId: charge.databaseId, kind: 'charge' as const, direction: 'in' as const, title: charge.tenant, context: `${charge.id} · ${charge.property}`, category: charge.property || 'Locações e Recebíveis', property: charge.property };
    for (const receipt of charge.cashFlow?.receipts ?? []) {
      const cents = cashCents(receipt.amount);
      if (cents > 0) movements.push({ ...base, id: `receipt-${receipt.id}`, date: receipt.date, cents, phase: receipt.date > today ? 'forecast' : 'actual' });
    }
    for (const due of charge.cashFlow?.dues ?? []) {
      const item: CashMovement = { ...base, id: `charge-due-${due.id}`, date: due.date, cents: cashCents(due.amount), phase: 'forecast' };
      if (item.cents > 0) (due.date > today ? movements : overdue).push(item);
    }
  }
  for (const expense of expenses) {
    const base = { recordId: expense.databaseId, kind: 'expense' as const, direction: 'out' as const, title: expense.description, context: `${expense.id} · ${expense.supplier}`, category: expense.category, property: expenseProperty(expense) };
    for (const payment of expense.payments ?? []) {
      const cents = cashCents(payment.amount);
      if (cents > 0) movements.push({ ...base, id: `payment-${payment.id}`, date: payment.dateIso, cents, phase: payment.dateIso > today ? 'forecast' : 'actual' });
    }
    if (cashCents(expense.balance) > 0) {
      const date = expense.plannedDate || expense.dueIso;
      const item: CashMovement = { ...base, id: `expense-due-${expense.databaseId}`, date, cents: cashCents(expense.balance), phase: 'forecast' };
      (date > today ? movements : overdue).push(item);
    }
  }
  const compare = (a: CashMovement, b: CashMovement) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  return { movements: movements.sort(compare), overdue: overdue.sort(compare) };
}
export function cashReport(movements: CashMovement[], start: string, end: string, today: string) {
  const signed = (movement: CashMovement) => movement.direction === 'in' ? movement.cents : -movement.cents;
  const opening = movements.filter((row) => row.date < start).reduce((sum, row) => sum + signed(row), 0);
  const rows = movements.filter((row) => row.date >= start && row.date <= end);
  const total = (phase: CashMovement['phase'], direction: CashMovement['direction']) => rows.filter((row) => row.phase === phase && row.direction === direction).reduce((sum, row) => sum + row.cents, 0);
  let balance = opening;
  const days: CashDay[] = [];
  const byDate = new Map<string, CashMovement[]>();
  for (const row of rows) byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]);
  for (let date = start; date <= end; date = cashAddDays(date, 1)) {
    const day: CashDay = { date, actualIn: 0, actualOut: 0, forecastIn: 0, forecastOut: 0, balance };
    for (const row of byDate.get(date) ?? []) {
      const key = row.phase === 'actual' ? row.direction === 'in' ? 'actualIn' : 'actualOut' : row.direction === 'in' ? 'forecastIn' : 'forecastOut';
      day[key] += row.cents; balance += signed(row);
    }
    day.balance = balance; days.push(day);
  }
  const actualBalance = movements.filter((row) => row.phase === 'actual' && row.date <= end).reduce((sum, row) => sum + signed(row), 0);
  const futureDays = days.filter((day) => day.date > today);
  const minimum = futureDays.reduce<CashDay | undefined>((min, day) => !min || day.balance < min.balance ? day : min, undefined);
  const firstNegative = futureDays.find((day) => day.balance < 0);
  return { rows, days, opening, actualBalance, closing: balance, actualIn: total('actual', 'in'), actualOut: total('actual', 'out'), forecastIn: total('forecast', 'in'), forecastOut: total('forecast', 'out'), minimum, firstNegative };
}
export function cashGroups(rows: CashMovement[], direction: CashMovement['direction'], phase?: CashMovement['phase']) {
  const groups = new Map<string, number>();
  for (const row of rows.filter((item) => item.direction === direction && (!phase || item.phase === phase))) groups.set(row.category, (groups.get(row.category) ?? 0) + row.cents);
  return [...groups].map(([label, cents]) => ({ label, cents })).sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label));
}
