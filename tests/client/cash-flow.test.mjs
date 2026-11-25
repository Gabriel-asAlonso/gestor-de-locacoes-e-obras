import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

mkdirSync('.tmp', { recursive: true });
const file = resolve('.tmp', `cash-flow-${randomUUID()}.mjs`);
await build({ stdin: { contents: `export { mapCharge, mapExpense } from './app/services/registry.service'; export * from './app/cash-flow';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: file });
const { mapCharge, mapExpense, cashMovements, cashReport, cashGroups } = await import(pathToFileURL(file).href);
after(() => unlinkSync(file));
const today = '2026-11-02';
const receipt = (id, extra = {}) => ({ id, codigo: id, dataRecebimento: '2026-10-29', dataCredito: '2026-11-01', valor: '1000.00', valorRecebido: '990.00', desconto: '20.00', acrescimo: '10.00', alocacoes: [], estornoDeId: null, ...extra });
const charge = (extra = {}) => mapCharge({ id: 'charge', codigo: 'COB-0001', contratoCodigo: 'CT-1', carteiraNome: 'Carteira', imovelNome: 'Imóvel A', unidades: [], locatarioNome: 'Locatário', competencia: '2026-11-01', itens: [{ id: 'item', nome: 'Aluguel', natureza: 'aluguel', vencimento: '2026-11-10', valor: '3000.00', recebido: '1000.00', saldo: '2000.00' }], recebido: '1000.00', total: '3000.00', saldoOperacional: '2000.00', statusDerivado: 'Parcial', recebimentos: [receipt('active')], negociacaoVigente: null, ...extra });
const payment = (id, extra = {}) => ({ id, dataPagamento: '2026-11-02', valor: '200.00', estornoDeId: null, ...extra });
const expense = (extra = {}) => mapExpense({ id: 'expense', codigo: 'DES-0001', fornecedorId: 'supplier', fornecedorNome: 'Fornecedor', descricao: 'Manutenção', categoriaNome: 'Manutenção', valor: '500.00', saldo: '300.00', vencimento: '2026-11-15', previsaoPagamento: '2026-11-16', statusDerivado: 'Pendente', pagamentos: [payment('paid')], ...extra });

test('entrada considera caixa recebido, data de crédito e saldo restante; desconto não entra no caixa', () => {
  const source = cashMovements([charge()], [expense()], today, () => 'Imóvel A');
  assert.deepEqual(source.movements.map(({ date, cents }) => [date, cents]), [['2026-11-01', 99000], ['2026-11-02', 20000], ['2026-11-10', 200000], ['2026-11-16', 30000]]);
  const model = cashReport(source.movements, '2026-11-01', '2026-11-30', today);
  assert.equal(model.actualBalance, 79000);
  assert.equal(model.actualIn, 99000);
  assert.equal(model.forecastIn, 200000);
  assert.equal(model.forecastOut, 30000);
  assert.equal(model.closing, 249000);
});
test('estornos eliminam a baixa original e a linha de reversão das duas fontes', () => {
  const c = charge({ recebimentos: [receipt('cancelled'), receipt('reverse', { estornoDeId: 'cancelled' }), receipt('effective')] });
  const e = expense({ pagamentos: [payment('cancelled'), payment('reverse', { estornoDeId: 'cancelled' }), payment('effective')] });
  const { movements } = cashMovements([c], [e], today, () => 'Imóvel A');
  assert.equal(movements.filter((row) => row.phase === 'actual').length, 2);
  assert.equal(movements.filter((row) => row.phase === 'actual').reduce((sum, row) => sum + row.cents, 0), 119000);
});
test('acordo vigente usa apenas os saldos das parcelas, incluindo entrada, sem somar os itens originais', () => {
  const c = charge({ negociacaoVigente: { parcelas: [{ id: 'entry', numero: 0, saldo: '50.00', vencimento: '2026-11-04' }, { id: 'p1', numero: 1, saldo: '350.00', vencimento: '2026-11-20' }, { id: 'settled', numero: 2, saldo: '0.00', vencimento: '2026-12-20' }] } });
  const { movements } = cashMovements([c], [], today, () => '');
  assert.equal(movements.filter((row) => row.phase === 'forecast').reduce((sum, row) => sum + row.cents, 0), 40000);
  assert.equal(movements.some((row) => row.id.includes('item')), false);
});
test('recebimento com crédito futuro é projetado uma só vez; vencidos não recebem datas inventadas', () => {
  const c = charge({ recebimentos: [receipt('future', { dataCredito: '2026-11-06' })], itens: [{ id: 'overdue', nome: 'Aluguel', natureza: 'aluguel', valor: '3000', recebido: '1000', saldo: '2000', vencimento: '2026-11-01' }] });
  const result = cashMovements([c], [expense({ previsaoPagamento: null, vencimento: today })], today, () => '');
  assert.equal(result.overdue.length, 2);
  assert.equal(result.movements.find((row) => row.id === 'receipt-future').phase, 'forecast');
  assert.equal(cashReport(result.movements, today, '2026-11-30', today).forecastIn, 99000);
});
test('abertura respeita histórico, período e centavos; detecta primeiro dia negativo', () => {
  const base = { recordId: 'x', kind: 'expense', direction: 'out', title: 'A', context: '', category: 'Taxas', property: 'Imóvel A' };
  const rows = [{ ...base, id: '1', date: '2026-10-01', direction: 'in', cents: 10001, phase: 'actual' }, { ...base, id: '2', date: '2026-11-03', cents: 15002, phase: 'forecast' }, { ...base, id: '3', date: '2026-11-05', direction: 'in', cents: 8000, phase: 'forecast' }];
  const model = cashReport(rows, '2026-11-01', '2026-11-30', today);
  assert.equal(model.opening, 10001);
  assert.equal(model.firstNegative.date, '2026-11-03');
  assert.equal(model.minimum.balance, -5001);
  assert.equal(model.closing, 2999);
  assert.equal(model.days.length, 30);
  assert.deepEqual(cashGroups(model.rows, 'out'), [{ label: 'Taxas', cents: 15002 }]);
  assert.equal(cashReport([], today, today, today).closing, 0);
});
