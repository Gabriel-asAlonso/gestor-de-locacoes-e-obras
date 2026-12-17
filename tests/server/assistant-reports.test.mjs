import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { ADMIN, bearer, loginAs, post, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';
import { openSqlite } from '../../db/local.ts';
import { importBatch } from '../../server/migration-issues/import-batch.ts';
import {
  buildCashflowReport, buildPortfolioPositionReport, buildReceivablesReport, buildWorkCostReport,
} from '../../server/assistant/financial-reports.service.ts';

const { app } = await prepare();

function mockTool(name, args, callId = 'call_report') {
  return new Response(JSON.stringify({ output: [{
    type: 'function_call', name, arguments: JSON.stringify(args), call_id: callId,
  }] }));
}

function mockText(data) {
  return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] }] }));
}

function withAgentKey(t) {
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-report-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });
}

test('o agente resume recebíveis em aberto pela ferramenta relatorio_financeiro', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  let step = 0;
  const calledWith = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body);
    if (step++ === 0) return mockTool('relatorio_financeiro', { tipo: 'recebiveis' });
    calledWith.push(JSON.parse(request.input.at(-1).output));
    return mockText({ answer: 'Você não tem cobranças em aberto no momento.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const res = await post(app, '/api/assistant/chat', { question: 'quanto tenho a receber em aberto?', screen: 'Cobranças' }, auth);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const report = res.body.financialReport;
  assert.ok(report, 'o relatório estruturado volta ao cliente');
  assert.equal(report.kind, 'recebiveis');
  assert.equal(report.total, '0.00');
  assert.equal(report.overdue, '0.00');
  assert.equal(report.count, 0);
  assert.deepEqual(report.top, []);
  // O modelo recebe o relatório como resultado da ferramenta para narrar a resposta.
  assert.equal(calledWith[0].financialReport.kind, 'recebiveis');
});

test('o agente resume contas a pagar em aberto pela mesma ferramenta', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  let step = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (step++ === 0) return mockTool('relatorio_financeiro', { tipo: 'pagaveis' });
    return mockText({ answer: 'Não há contas a pagar em aberto.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const res = await post(app, '/api/assistant/chat', { question: 'quais contas a pagar estão em aberto?', screen: 'Contas a pagar' }, auth);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const report = res.body.financialReport;
  assert.ok(report);
  assert.equal(report.kind, 'pagaveis');
  assert.equal(report.total, '0.00');
  assert.equal(report.count, 0);
});

test('o agente agrupa recebíveis por carteira via relatorio_carteiras', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  let step = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (step++ === 0) return mockTool('relatorio_carteiras', {});
    return mockText({ answer: 'Nenhuma carteira tem recebíveis em aberto.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const res = await post(app, '/api/assistant/chat', { question: 'como estão os recebíveis por carteira?', screen: 'Cobranças' }, auth);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const report = res.body.portfolioPositionReport;
  assert.ok(report, 'a posição por carteira volta ao cliente');
  assert.equal(report.total, '0.00');
  assert.deepEqual(report.portfolios, []);
});

test('o agente calcula o fluxo de caixa do período via relatorio_fluxo_caixa', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  let step = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (step++ === 0) return mockTool('relatorio_fluxo_caixa', { inicio: '2026-01', fim: '2026-12' });
    return mockText({ answer: 'Sem movimentos no período.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const res = await post(app, '/api/assistant/chat', { question: 'qual o fluxo de caixa de 2026?', screen: 'Fluxo de caixa' }, auth);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const report = res.body.cashflowReport;
  assert.ok(report, 'o fluxo de caixa volta ao cliente');
  assert.equal(report.inflow, '0.00');
  assert.equal(report.outflow, '0.00');
  assert.equal(report.net, '0.00');
  assert.deepEqual(report.monthly, []);
});

test('com dados reais, os relatórios financeiros fecham com os valores esperados', async () => {
  const auth = bearer(await loginAs(app, ADMIN));

  // Cadeia de recebíveis: cobra R$ 1.200 e recebe R$ 500 → saldo em aberto de R$ 700 (vencido).
  const carteira = (await post(app, '/api/carteiras', { nome: 'Carteira Relatório QA', titularNome: 'Titular QA', titularDocumento: '44.444.444/0001-44' }, auth)).body;
  const property = (await post(app, '/api/imoveis', { carteiraId: carteira.id, nome: 'Imóvel Relatório QA', endereco: 'Rua R, 1' }, auth)).body;
  const unit = (await post(app, '/api/unidades', { imovelId: property.id, nome: 'Sala R', areaPrivativa: '30.00' }, auth)).body;
  const tenant = (await post(app, '/api/locatarios', { tipoPessoa: 'PJ', nome: 'Locatário Relatório QA Ltda', documento: '55.555.555/0001-55' }, auth)).body;
  const contract = (await post(app, '/api/contratos', {
    imovelId: property.id, locatarioId: tenant.id, unidadeIds: [unit.id], inicio: '2026-01-01', terminoPrevisto: '2026-12-31',
    aluguelMensal: '1000.00', alugueisPorUnidade: [{ unidadeId: unit.id, aluguelMensal: '1000.00' }], diaVencimento: 10,
    encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }, { nome: 'Condomínio', natureza: 'encargo', valorBase: '200.00' }],
  }, auth)).body;
  const jan = (await post(app, '/api/cobrancas', { contratoId: contract.id, competencia: '2026-01-01', itens: [
    { ordem: 1, nome: 'Aluguel', natureza: 'aluguel', vencimento: '2026-01-10', valor: '1000.00' },
    { ordem: 2, nome: 'Condomínio', natureza: 'encargo', vencimento: '2026-01-10', valor: '200.00' },
  ] }, auth)).body;
  const rent = jan.itens.find(item => item.natureza === 'aluguel');
  await post(app, '/api/recebimentos', {
    cobrancaId: jan.id, dataRecebimento: '2026-02-05', valor: '500.00', alocacoes: [{ cobrancaItemId: rent.id, valor: '500.00' }],
  }, auth);

  // Obra com dois pagamentos a fornecedor (R$ 100 em 05/01 e R$ 50 em 08/02) via import de planilha.
  await importBatch({
    lote: 'base-relatorios-financeiros',
    carteiras: [{ chave: 'c1', nome: 'Carteira Obra Relatório', titularNome: 'Titular QA', titularDocumento: '66.666.666/0001-66' }],
    imoveis: [{ chave: 'i1', carteira: 'c1', nome: 'Imóvel Obra Relatório', endereco: 'Rua Obra R, 1', tipo: 'outro' }],
    profissionais: [{ chave: 'p1', nome: 'Responsável Obra Relatório' }],
    obras: [{ chave: 'o1', imovel: 'i1', responsavel: 'p1', titulo: 'Obra Relatório QA', estado: 'em_andamento', inicioPrevisto: '2020-01-01', terminoPrevisto: '2027-12-31', orcamento: '0', descricao: 'Obra de teste.' }],
  }, { apply: true, context: { system: 'teste:relatorios', reason: 'Semear relatórios financeiros' } });

  const workbook = new ExcelJS.Workbook();
  const ledger = workbook.addWorksheet('Pagamentos');
  ledger.getCell('A1').value = 'Obra Relatório QA';
  ledger.addRow([]); ledger.addRow([]); ledger.addRow([]);
  ledger.addRow(['Data', 'Descrição', 'Valor', 'NF', 'RC']);
  ledger.addRow([new Date(Date.UTC(2026, 0, 5)), 'Fornecedor QA', 100, 'NF-1', 'RC-1']);
  ledger.addRow([new Date(Date.UTC(2026, 1, 8)), 'Fornecedor QA', 50, 'NF-2', 'RC-2']);
  const buffer = new Uint8Array(await workbook.xlsx.writeBuffer());
  const makeFile = () => new File([buffer], 'pagamentos.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const previewForm = new FormData(); previewForm.append('arquivo', makeFile());
  const preview = await (await app.request('/api/assistant/imports/preview', { method: 'POST', headers: auth, body: previewForm })).json();
  const applyForm = new FormData();
  applyForm.append('arquivo', makeFile()); applyForm.append('targetWorkTitle', 'Obra Relatório QA');
  applyForm.append('previewHash', preview.previewHash); applyForm.append('confirmar', 'sim');
  const applied = await app.request('/api/assistant/imports/apply', { method: 'POST', headers: auth, body: applyForm });
  assert.equal(applied.status, 201, await applied.clone().text());

  // Recebíveis em aberto: um único saldo de R$ 700, vencido.
  const receivables = await buildReceivablesReport();
  assert.equal(receivables.total, '700.00');
  assert.equal(receivables.overdue, '700.00');
  assert.equal(receivables.count, 1);
  assert.equal(receivables.top.length, 1);
  assert.equal(receivables.top[0].saldo, '700.00');
  assert.equal(receivables.top[0].parte, 'Carteira Relatório QA');

  // Mesma posição agrupada por carteira.
  const portfolio = await buildPortfolioPositionReport();
  assert.equal(portfolio.total, '700.00');
  assert.equal(portfolio.count, 1);
  assert.equal(portfolio.portfolios.length, 1);
  assert.equal(portfolio.portfolios[0].carteira, 'Carteira Relatório QA');
  assert.equal(portfolio.portfolios[0].overdue, '700.00');

  // Fluxo de caixa: entrada de R$ 500 e saídas de R$ 150 no período.
  const cashflow = await buildCashflowReport('2026-01', '2026-06');
  assert.equal(cashflow.inflow, '500.00');
  assert.equal(cashflow.outflow, '150.00');
  assert.equal(cashflow.net, '350.00');
  assert.equal(cashflow.monthly.find(month => month.month === '2026-01')?.outflow, '100.00');
  assert.equal(cashflow.monthly.find(month => month.month === '2026-02')?.inflow, '500.00');

  // Custo da obra: R$ 150 pagos a fornecedores.
  const db = openSqlite();
  const [{ id: obraId }] = db.prepare("SELECT id FROM obras WHERE titulo = 'Obra Relatório QA'").all();
  db.close();
  const workCost = await buildWorkCostReport(obraId);
  assert.equal(workCost.workTitle, 'Obra Relatório QA');
  assert.equal(workCost.pago, '150.00');
});
