/**
 * Imports the payment history of existing works from a client spreadsheet batch: one contract per supplier
 * and work, with each spreadsheet line as a payment (lines after the cut-off stay as open balance), one cash
 * adjustment per work covering what was paid (the sheets have no contributions, and those amounts were already
 * settled, so the history must not show as negative cash), one journal entry per work and the migration issues. Runs in a single transaction instead of the regular
 * services, which rebuild the whole work list and write a journal entry per payment. A batch already applied
 * is not written twice. Existing records are never changed.
 */
import { eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { despesas, fornecedores, obra_ajustes_caixa, obra_contratacoes, obra_diario, obras, pagamentos_despesa } from '../../db/schema.ts';
import { fromHundredths, toHundredths } from '../../db/fixed-point.ts';
import { nextCode } from '../common/codes.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import { appendWorkJournal } from '../work-journal/journal.writer.ts';
import { issueImportSchema } from './dto.ts';
import { importIssues } from './issues.service.ts';

const decimal = z.string().regex(/^\d+\.\d{2}$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const batchSchema = z.object({
  lote: z.string().trim().min(1).max(40),
  corte: date,
  obras: z.array(z.object({ chave: z.string().min(1), titulo: z.string().min(1), aba: z.string().min(1) }).strict()).min(1),
  fornecedores: z.array(z.string().trim().min(1).max(200)),
  contratacoes: z.array(z.object({
    obra: z.string().min(1), fornecedor: z.string().trim().min(1).max(200), descricao: z.string().trim().min(1).max(500),
    valorContratado: decimal, dataContratacao: date, vencimento: date, observacoes: z.string().max(5000), programado: decimal,
    linhasProgramadas: z.array(z.string()),
    pagamentos: z.array(z.object({ dataPagamento: date, valor: decimal, observacoes: z.string().max(5000) }).strict()),
  }).strict()),
  pendencias: z.array(z.object({ registro: z.string().min(1) }).passthrough()),
}).strict();

const journalTitle = (lote: string) => `Histórico de pagamentos importado (${lote})`;
const adjustmentDescription = (lote: string) => `Cobertura dos pagamentos históricos importados (${lote}); origem dos recursos não informada.`;
const cents = (value: string) => toHundredths(value);

export type WorkLedgerReport = {
  lote: string; aplicado: boolean; jaAplicado: boolean;
  obras: Array<{ codigo: string; titulo: string; contratacoes: number; pagamentos: number; pago: string; saldo: string }>;
  fornecedores: { novos: number; existentes: number };
  pendencias: unknown;
};

export async function importWorkLedger(raw: unknown, options: { apply: boolean; context: WriteContext }): Promise<WorkLedgerReport> {
  const batch = batchSchema.parse(raw);
  const works = await withRead((db) => db.select({ id: obras.id, codigo: obras.codigo, titulo: obras.titulo }).from(obras)
    .where(inArray(sql`lower(trim(${obras.titulo}))`, batch.obras.map((item) => item.titulo.trim().toLowerCase()))));
  const workByKey = new Map(batch.obras.map((item) => {
    const work = works.find((row) => row.titulo.trim().toLowerCase() === item.titulo.trim().toLowerCase());
    if (!work) throw new Error(`Obra não encontrada no banco: "${item.titulo}".`);
    return [item.chave, work] as const;
  }));

  const issues = batch.pendencias.map(({ registro, ...item }) => {
    const work = workByKey.get(registro);
    if (!work) throw new Error(`Pendência ${String(item.codigo)} cita obra fora do lote: "${registro}".`);
    return issueImportSchema.parse({ ...item, registroCodigo: work.codigo });
  });

  const obrasReport = batch.obras.map((item) => {
    const work = workByKey.get(item.chave)!;
    const list = batch.contratacoes.filter((row) => row.obra === item.chave);
    const total = list.reduce((sum, row) => sum + cents(row.valorContratado), 0n);
    const paid = list.flatMap((row) => row.pagamentos).reduce((sum, row) => sum + cents(row.valor), 0n);
    return { codigo: work.codigo, titulo: work.titulo, contratacoes: list.length, pagamentos: list.reduce((sum, row) => sum + row.pagamentos.length, 0),
      pago: fromHundredths(paid), saldo: fromHundredths(total - paid) };
  });
  for (const row of batch.contratacoes) {
    if (!workByKey.has(row.obra)) throw new Error(`Contratação cita obra fora do lote: "${row.obra}".`);
    const paid = row.pagamentos.reduce((sum, item) => sum + cents(item.valor), 0n);
    if (paid + cents(row.programado) !== cents(row.valorContratado)) throw new Error(`Contratação de "${row.fornecedor}" não fecha com seus lançamentos.`);
    if (row.pagamentos.some((item) => cents(item.valor) <= 0n)) throw new Error(`Contratação de "${row.fornecedor}" tem pagamento sem valor.`);
  }

  const applied = await withRead((db) => db.select({ id: obra_diario.id }).from(obra_diario).where(eq(obra_diario.titulo, journalTitle(batch.lote))).limit(1));
  const existingSuppliers = new Map((await withRead((db) => db.select({ id: fornecedores.id, nome: fornecedores.nome }).from(fornecedores).where(eq(fornecedores.ativo, true)))).map((row) => [row.nome, row.id]));
  const newSuppliers = batch.fornecedores.filter((nome) => !existingSuppliers.has(nome));
  const base = { lote: batch.lote, jaAplicado: applied.length > 0, obras: obrasReport, fornecedores: { novos: newSuppliers.length, existentes: batch.fornecedores.length - newSuppliers.length } };
  if (!options.apply) return { ...base, aplicado: false, pendencias: { previstas: issues.length } };

  if (!applied.length) {
    await withTransaction(options.context, async (db, audit) => {
      const supplierIds = new Map(existingSuppliers);
      for (const nome of newSuppliers) {
        const [row] = await db.insert(fornecedores).values({ nome, created_by: audit.created_by, updated_by: audit.updated_by }).returning({ id: fornecedores.id });
        supplierIds.set(nome, row!.id);
      }
      for (const item of batch.obras) {
        const work = workByKey.get(item.chave)!;
        const codes = (await db.select({ codigo: obra_contratacoes.codigo }).from(obra_contratacoes).where(eq(obra_contratacoes.obra_id, work.id))).map((row) => row.codigo);
        for (const row of batch.contratacoes.filter((contract) => contract.obra === item.chave)) {
          const fornecedorId = supplierIds.get(row.fornecedor);
          if (!fornecedorId) throw new Error(`Fornecedor fora da lista do lote: "${row.fornecedor}".`);
          const [expense] = await db.insert(despesas).values({
            codigo: null, fornecedor_id: fornecedorId, origem: 'contratacao_obra', categoria_id: null, descricao: row.descricao, valor: row.valorContratado,
            vencimento: row.vencimento, forma_pagamento_prevista: null, conta_financeira_prevista_id: null, observacoes: row.observacoes,
            created_by: audit.created_by, updated_by: audit.updated_by,
          }).returning({ id: despesas.id });
          const codigo = nextCode('OC', codes, 4);
          codes.push(codigo);
          await db.insert(obra_contratacoes).values({ despesa_id: expense!.id, obra_id: work.id, codigo, tipo_fornecimento: 'servico', data_contratacao: row.dataContratacao });
          for (const payment of row.pagamentos) {
            await db.insert(pagamentos_despesa).values({
              despesa_id: expense!.id, data_pagamento: payment.dataPagamento, valor: payment.valor, forma_pagamento: null, conta_financeira_id: null,
              observacoes: payment.observacoes, created_by: audit.created_by,
            });
          }
        }
        const report = obrasReport.find((entry) => entry.codigo === work.codigo)!;
        if (cents(report.pago) > 0n) {
          const adjustmentCodes = await db.select({ codigo: obra_ajustes_caixa.codigo }).from(obra_ajustes_caixa).where(eq(obra_ajustes_caixa.obra_id, work.id));
          await db.insert(obra_ajustes_caixa).values({ obra_id: work.id, codigo: nextCode('FIN', adjustmentCodes.map((row) => row.codigo)), data_movimento: batch.corte,
            descricao: adjustmentDescription(batch.lote), valor_assinado: report.pago, created_by: audit.created_by });
        }
        await appendWorkJournal(db, audit, work.id, { tipo: 'arquivo', titulo: journalTitle(batch.lote),
          descricao: `Aba ${item.aba}: ${report.contratacoes} contratações e ${report.pagamentos} pagamentos (R$ ${report.pago}), coberto por ajuste de caixa do mesmo valor; saldo a pagar R$ ${report.saldo}. Lançamentos até ${batch.corte} entraram como pagos.` });
      }
    });
  }
  return { ...base, aplicado: true, pendencias: await importIssues(batch.lote, issues, options.context) };
}

