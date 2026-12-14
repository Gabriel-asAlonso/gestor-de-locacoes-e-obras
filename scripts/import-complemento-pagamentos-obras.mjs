/**
 * Appends only reconciled paid rows to existing work expenses, preserving the imported ledger.
 * Usage: node --env-file-if-exists=.env scripts/import-complemento-pagamentos-obras.mjs <batch.json> [--apply]
 */
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { fromHundredths, toHundredths } from '../db/fixed-point.ts';
import { despesas, fornecedores, obra_contratacoes, obra_diario, obras, pagamentos_despesa } from '../db/schema.ts';
import { appendWorkJournal } from '../server/work-journal/journal.writer.ts';
import { withRead, withTransaction } from '../server/database/connection.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const decimal = z.string().regex(/^\d+\.\d{2}$/);
const batchSchema = z.object({
  lote: z.string().trim().min(1).max(40),
  pagamentos: z.array(z.object({
    obraCodigo: z.string().trim().min(1).max(32),
    despesaId: z.string().uuid(),
    fornecedor: z.string().trim().min(1).max(200),
    dataPagamento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    valor: decimal,
    aba: z.string().trim().min(1).max(100),
    linha: z.number().int().positive(),
    nf: z.string().trim().max(100).nullable(),
    rc: z.string().trim().max(100).nullable(),
  }).strict()).min(1),
}).strict();

const file = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
if (!file) throw new Error('Informe o caminho do lote JSON.');
const apply = process.argv.includes('--apply');
const batch = batchSchema.parse(JSON.parse(readFileSync(resolve(file), 'utf8')));
const title = `Complemento de pagamentos importado (${batch.lote})`;
const context = { system: `migracao:${batch.lote}`, reason: 'Complemento de pagamentos da planilha do cliente' };
const cents = (value) => toHundredths(value);
const supplierKey = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const duplicateKey = (payment) => `${payment.despesaId}|${payment.dataPagamento}|${cents(payment.valor)}`;
const batchDuplicates = new Set();
for (const payment of batch.pagamentos) {
  const key = duplicateKey(payment);
  if (batchDuplicates.has(key)) throw new Error(`Lote contém pagamento repetido na linha ${payment.linha}.`);
  batchDuplicates.add(key);
}

async function inspect(db) {
  const workCodes = [...new Set(batch.pagamentos.map((row) => row.obraCodigo))];
  const markers = await db.select({ workId: obra_diario.obra_id, title: obra_diario.titulo }).from(obra_diario)
    .where(and(inArray(obra_diario.obra_id, (await db.select({ id: obras.id }).from(obras).where(inArray(obras.codigo, workCodes))).map((row) => row.id)), eq(obra_diario.titulo, title)));
  if (markers.length === workCodes.length) return { jaAplicado: true, pagamentos: 0, total: '0.00', porObra: {} };
  if (markers.length) throw new Error('Há marcadores parciais deste lote; interrompi para evitar uma aplicação duplicada.');

  const expenseIds = [...new Set(batch.pagamentos.map((row) => row.despesaId))];
  const expenses = await db.select({ id: despesas.id, valor: despesas.valor, workId: obras.id, workCode: obras.codigo, supplier: fornecedores.nome })
    .from(despesas).innerJoin(obra_contratacoes, eq(obra_contratacoes.despesa_id, despesas.id))
    .innerJoin(obras, eq(obras.id, obra_contratacoes.obra_id)).innerJoin(fornecedores, eq(fornecedores.id, despesas.fornecedor_id))
    .where(inArray(despesas.id, expenseIds));
  const expenseById = new Map(expenses.map((row) => [row.id, row]));
  if (expenseById.size !== expenseIds.length) throw new Error('Uma ou mais despesas não existem ou não estão vinculadas a uma obra.');
  const currentPayments = await db.select({ despesaId: pagamentos_despesa.despesa_id, data: pagamentos_despesa.data_pagamento,
    valor: pagamentos_despesa.valor, estornoDeId: pagamentos_despesa.estorno_de_id }).from(pagamentos_despesa)
    .where(inArray(pagamentos_despesa.despesa_id, expenseIds));
  const paidByExpense = new Map();
  const keys = new Set();
  for (const payment of currentPayments) {
    const value = cents(payment.valor);
    paidByExpense.set(payment.despesaId, (paidByExpense.get(payment.despesaId) ?? 0n) + (payment.estornoDeId ? -value : value));
    keys.add(`${payment.despesaId}|${payment.data}|${value}`);
  }

  const addByExpense = new Map();
  const byWork = {};
  for (const payment of batch.pagamentos) {
    const expense = expenseById.get(payment.despesaId);
    if (expense.workCode !== payment.obraCodigo || supplierKey(expense.supplier) !== supplierKey(payment.fornecedor)) {
      throw new Error(`A despesa informada para a linha ${payment.linha} não corresponde à obra/fornecedor da planilha.`);
    }
    const value = cents(payment.valor);
    if (value <= 0n) throw new Error(`Pagamento sem valor positivo na linha ${payment.linha}.`);
    if (keys.has(`${payment.despesaId}|${payment.dataPagamento}|${value}`)) throw new Error(`Pagamento já existe para a linha ${payment.linha}; lote interrompido para conciliação.`);
    addByExpense.set(payment.despesaId, (addByExpense.get(payment.despesaId) ?? 0n) + value);
    byWork[payment.obraCodigo] ??= { quantidade: 0, centavos: 0n };
    byWork[payment.obraCodigo].quantidade += 1;
    byWork[payment.obraCodigo].centavos += value;
  }
  for (const [expenseId, add] of addByExpense) {
    const expense = expenseById.get(expenseId);
    const paid = paidByExpense.get(expenseId) ?? 0n;
    if (paid + add > cents(expense.valor)) throw new Error(`O lote excede o saldo da despesa ${expenseId}.`);
  }
  const porObra = Object.fromEntries(Object.entries(byWork).map(([code, row]) => [code, { pagamentos: row.quantidade, total: fromHundredths(row.centavos) }]));
  const total = batch.pagamentos.reduce((sum, row) => sum + cents(row.valor), 0n);
  return { jaAplicado: false, pagamentos: batch.pagamentos.length, total: fromHundredths(total), porObra };
}

if (!apply) {
  const report = await withRead(inspect);
  console.log(JSON.stringify({ lote: batch.lote, aplicado: false, ...report }));
} else {
  const report = await withTransaction(context, async (db, audit) => {
    const plan = await inspect(db);
    if (plan.jaAplicado) return plan;
    for (const payment of batch.pagamentos) {
      const note = `Planilha atualizada em 25/11/2026; aba ${payment.aba}, linha ${payment.linha}; NF ${payment.nf || 'não informada'}; RC ${payment.rc || 'não informado'}.`;
      await db.insert(pagamentos_despesa).values({
        despesa_id: payment.despesaId,
        data_pagamento: payment.dataPagamento,
        valor: payment.valor,
        origem_descricao: `Planilha 25/11/2026 — ${payment.aba} — linha ${payment.linha}`,
        observacoes: note,
        created_by: audit.created_by,
      });
    }
    const works = await db.select({ id: obras.id, codigo: obras.codigo }).from(obras)
      .where(inArray(obras.codigo, Object.keys(plan.porObra)));
    for (const work of works) {
      const summary = plan.porObra[work.codigo];
      await appendWorkJournal(db, audit, work.id, {
        tipo: 'arquivo',
        titulo: title,
        descricao: `${summary.pagamentos} pagamentos complementares da planilha atualizada em 25/11/2026, total R$ ${summary.total}. Cada lançamento mantém aba, linha e referências NF/RC nas observações.`,
      });
    }
    return plan;
  });
  console.log(JSON.stringify({ lote: batch.lote, aplicado: !report.jaAplicado, ...report }));
}
