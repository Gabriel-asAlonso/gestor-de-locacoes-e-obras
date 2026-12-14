import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, get, bearer, loginAs, ADMIN } from './setup.mjs';

const { app } = await prepare();
const { importBatch } = await import('../../server/migration-issues/import-batch.ts');
const { importWorkLedger } = await import('../../server/migration-issues/import-work-ledger.ts');
const { openSqlite } = await import('../../db/local.ts');
const auth = bearer(await loginAs(app, ADMIN));
const system = { system: 'migracao:teste', reason: 'Importação de teste' };
const TITULO = 'Obra Planilha Teste';
const vencimentoParcial = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

await importBatch({
  lote: 'lote-base',
  carteiras: [{ chave: 'c1', nome: 'Carteira Obras', titularNome: 'Titular Ltda', titularDocumento: '11.222.333/0001-81' }],
  imoveis: [{ chave: 'i1', carteira: 'c1', nome: 'Terreno Teste', endereco: 'Rua Teste, 1', tipo: 'outro' }],
  profissionais: [{ chave: 'p1', nome: 'Responsável a definir' }],
  obras: [{ chave: 'o1', imovel: 'i1', responsavel: 'p1', titulo: TITULO, estado: 'em_andamento', inicioPrevisto: '2020-01-01', terminoPrevisto: '2027-01-31', orcamento: '0', descricao: 'Obra de teste.' }],
}, { apply: true, context: system });

const lote = {
  lote: 'lote-obras-teste',
  corte: '2026-10-30',
  obras: [{ chave: 'o1', titulo: TITULO, aba: 'GERAL' }],
  fornecedores: ['Fornecedor Planilha A', 'Fornecedor Planilha B'],
  contratacoes: [
    { obra: 'o1', fornecedor: 'Fornecedor Planilha A', descricao: 'Pagamentos da planilha (GERAL) – A', valorContratado: '300.50', dataContratacao: '2024-01-10', vencimento: vencimentoParcial,
      observacoes: 'Importado.', programado: '100.00', linhasProgramadas: ['01/12/2026 100,00 (L9)'],
      pagamentos: [{ dataPagamento: '2024-01-10', valor: '150.25', observacoes: 'GERAL L7 · NF 1' }, { dataPagamento: '2024-02-10', valor: '50.25', observacoes: 'GERAL L8' }] },
    { obra: 'o1', fornecedor: 'Fornecedor Planilha B', descricao: 'Pagamentos da planilha (GERAL) – B', valorContratado: '80.00', dataContratacao: '2025-05-05', vencimento: '2025-05-05',
      observacoes: 'Importado.', programado: '0.00', linhasProgramadas: [],
      pagamentos: [{ dataPagamento: '2025-05-05', valor: '80.00', observacoes: 'GERAL L10' }] },
  ],
  pendencias: [{ codigo: 'MOB-T01', registro: 'o1', categoria: 'dado_ausente', severidade: 'atencao', titulo: 'Histórico importado', descricao: 'Faltam dados.', entidade: 'obras' }],
};
const counts = () => {
  const sqlite = openSqlite();
  try {
    return Object.fromEntries(['fornecedores', 'despesas', 'obra_contratacoes', 'pagamentos_despesa', 'obra_ajustes_caixa', 'obra_diario', 'migracao_pendencias']
      .map((table) => [table, sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).get().n]));
  } finally { sqlite.close(); }
};
const workId = async () => (await get(app, '/api/obras', auth)).body.data.find((row) => row.titulo === TITULO).id;

test('lançamentos de obras: simulação não grava e informa o plano', async () => {
  const before = counts();
  const report = await importWorkLedger(lote, { apply: false, context: system });
  assert.equal(report.aplicado, false);
  assert.equal(report.obras[0].contratacoes, 2);
  assert.equal(report.obras[0].pagamentos, 3);
  assert.equal(report.obras[0].pago, '280.50');
  assert.equal(report.obras[0].saldo, '100.00');
  assert.deepEqual(counts(), before);
});

test('lançamentos de obras: lote incoerente é recusado antes de gravar', async () => {
  const before = counts();
  await assert.rejects(importWorkLedger({ ...lote, contratacoes: [{ ...lote.contratacoes[1], valorContratado: '81.00' }] }, { apply: true, context: system }), /não fecha/);
  await assert.rejects(importWorkLedger({ ...lote, obras: [{ chave: 'o1', titulo: 'Obra inexistente', aba: 'GERAL' }] }, { apply: true, context: system }), /não encontrada/);
  assert.deepEqual(counts(), before);
});

test('lançamentos de obras: aplicar lança tudo com caixa zerado e repetir não duplica', async () => {
  const before = counts();
  const report = await importWorkLedger(lote, { apply: true, context: system });
  assert.equal(report.aplicado, true);
  const after = counts();
  assert.equal(after.fornecedores - before.fornecedores, 2);
  assert.equal(after.obra_contratacoes - before.obra_contratacoes, 2);
  assert.equal(after.pagamentos_despesa - before.pagamentos_despesa, 3);
  assert.equal(after.obra_ajustes_caixa - before.obra_ajustes_caixa, 1);
  assert.equal(after.obra_diario - before.obra_diario, 1);
  assert.equal(after.migracao_pendencias - before.migracao_pendencias, 1);

  const id = await workId();
  const finance = (await get(app, `/api/obras/${id}/financeiro`, auth)).body;
  assert.equal(finance.fornecedoresContratado, '380.50');
  assert.equal(finance.fornecedoresPago, '280.50');
  assert.equal(finance.fornecedoresPendente, '100.00');
  assert.equal(finance.ajustesLiquidos, '280.50');
  assert.equal(finance.caixaDisponivel, '0.00');
  const contracts = (await get(app, `/api/obras/${id}/contratacoes`, auth)).body.data;
  assert.deepEqual(contracts.map((row) => row.codigo), ['OC-0001', 'OC-0002']);
  assert.equal(contracts[0].statusDerivado, 'Parcialmente pago');
  assert.equal(contracts[1].statusDerivado, 'Quitado');
  assert.equal(contracts[0].pagamentos[0].observacoes, 'GERAL L7 · NF 1');

  const again = await importWorkLedger(lote, { apply: true, context: system });
  assert.equal(again.jaAplicado, true);
  assert.deepEqual(counts(), after);
});
