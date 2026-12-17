import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { prepare, post, get, bearer, loginAs, ADMIN } from './setup.mjs';
import { openSqlite } from '../../db/local.ts';
import { importBatch } from '../../server/migration-issues/import-batch.ts';
import { buildRentalIncomeReport, parseReportPeriod } from '../../server/assistant/reports.service.ts';
import { applyPropertyBatchImport } from '../../server/assistant/imports.service.ts';
import { ASSISTANT_RECORD_CATALOG, answerRecordCount } from '../../server/assistant/records.service.ts';
import { ALL_PERMISSIONS } from '../../server/permissions/permissions.ts';
import { resetConfigCache } from '../../server/config/env.ts';

const { app } = await prepare();
const auth = bearer(await loginAs(app, ADMIN));
delete process.env.OPENAI_API_KEY;
resetConfigCache();

const cartera = (await post(app, '/api/carteiras', { nome: 'Carteira Assistente QA', titularNome: 'Titular QA', titularDocumento: '11.111.111/0001-11' }, auth)).body;
const property = (await post(app, '/api/imoveis', { carteiraId: cartera.id, nome: 'Imóvel Assistente QA', endereco: 'Rua de Teste, 10' }, auth)).body;
const unit = (await post(app, '/api/unidades', { imovelId: property.id, nome: 'Sala QA', areaPrivativa: '40.00' }, auth)).body;
const tenant = (await post(app, '/api/locatarios', { tipoPessoa: 'PJ', nome: 'Locatário Assistente QA Ltda', documento: '22.222.222/0001-22' }, auth)).body;
const contract = (await post(app, '/api/contratos', {
  imovelId: property.id, locatarioId: tenant.id, unidadeIds: [unit.id], inicio: '2026-01-01', terminoPrevisto: '2026-12-31',
  aluguelMensal: '1000.00', alugueisPorUnidade: [{ unidadeId: unit.id, aluguelMensal: '1000.00' }], diaVencimento: 10,
  encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }, { nome: 'Condomínio', natureza: 'encargo', valorBase: '200.00' }],
}, auth)).body;

test('relatório do imóvel: separa aluguel cobrado por competência de recebimentos por data', async () => {
  const jan = (await post(app, '/api/cobrancas', { contratoId: contract.id, competencia: '2026-01-01', itens: [
    { ordem: 1, nome: 'Aluguel', natureza: 'aluguel', vencimento: '2026-01-10', valor: '1000.00' },
    { ordem: 2, nome: 'Condomínio', natureza: 'encargo', vencimento: '2026-01-10', valor: '200.00' },
  ] }, auth)).body;
  await post(app, '/api/cobrancas', { contratoId: contract.id, competencia: '2026-02-01', itens: [
    { ordem: 1, nome: 'Aluguel', natureza: 'aluguel', vencimento: '2026-02-10', valor: '1100.00' },
    { ordem: 2, nome: 'Condomínio', natureza: 'encargo', vencimento: '2026-02-10', valor: '200.00' },
  ] }, auth);
  const rent = jan.itens.find((item) => item.natureza === 'aluguel');
  const fee = jan.itens.find((item) => item.natureza === 'encargo');
  await post(app, '/api/recebimentos', {
    cobrancaId: jan.id, dataRecebimento: '2026-02-05', valor: '500.00',
    alocacoes: [{ cobrancaItemId: rent.id, valor: '400.00' }, { cobrancaItemId: fee.id, valor: '100.00' }],
  }, auth);

  const result = await buildRentalIncomeReport(property.id, property.nome, '2026-01', '2026-02');
  assert.equal(result.propertyName, 'Imóvel Assistente QA');
  assert.equal(result.rentBilled, '2100.00');
  assert.equal(result.receiptsOnPropertyCharges, '500.00');
  assert.equal(result.rentDirectlyAllocated, '400.00');
  assert.equal(result.chargeCount, 2);
  assert.equal(result.receiptCount, 1);
});

test('períodos de relatório: aceita mês, intervalos e anos completos', () => {
  assert.deepEqual(parseReportPeriod('01/2026 a 03/2026'), { startMonth: '2026-01', endMonth: '2026-03' });
  assert.deepEqual(parseReportPeriod('de janeiro a março de 2025'), { startMonth: '2025-01', endMonth: '2025-03' });
  assert.deepEqual(parseReportPeriod('2025'), { startMonth: '2025-01', endMonth: '2025-12' });
});

test('consultas de contagem verificam dados reais e cada entidade respeita sua permissão', async () => {
  const count = await answerRecordCount('Quantos imóveis estão cadastrados?', ALL_PERMISSIONS);
  assert.match(count.answer, /1 registro de imóveis ativos/i);
  assert.equal(count.sourceTitle, 'Consulta atual do sistema');
});

test('consultas: cada entidade do catálogo tem contagem executável e requer a permissão própria', async () => {
  for (const record of ASSISTANT_RECORD_CATALOG) {
    assert.ok(ALL_PERMISSIONS.includes(record.permission), `permissão existente para ${record.label}`);
    const result = await answerRecordCount(`Quantos ${record.aliases.at(-1)} existem?`, [record.permission]);
    assert.equal(result?.sourceTitle, 'Consulta atual do sistema', `contagem de ${record.label}`);
    assert.match(result.answer, /\d/);
  }
  const denied = await answerRecordCount('Quantos imóveis existem?', []);
  assert.equal(denied.sourceTitle, 'Permissões de consulta');
  assert.match(denied.answer, /não tem permissão/i);
});

test('dúvida sobre erro: usa orientação revisada e oferece encaminhamento humano', async () => {
  const result = await post(app, '/api/assistant/chat', {
    question: 'Não consigo salvar o imóvel e aparece erro de permissão.', screen: 'Imóveis', history: [],
  }, auth);
  assert.equal(result.status, 200);
  assert.equal(result.body.sourceTitle, 'Problemas ao salvar um imóvel');
  assert.match(result.body.answer, /carteira ativa/i);
  assert.equal(result.body.offerHumanHelp, true);
});

test('sem provedor, o chat não inicia ações com base em palavras-chave', async () => {
  const count = (await get(app, '/api/imoveis', auth)).body.data.length;
  for (const question of [
    'quero cadastrar um imóvel nome: Casa sem IA, endereço: Rua Exemplo, carteira: Carteira Assistente QA',
    'crie uma planilha modelo para vários imóveis',
    'quero criar uma carteira para a empresa',
  ]) {
    const chat = await post(app, '/api/assistant/chat', { question, screen: 'Imóveis', history: [] }, auth);
    assert.equal(chat.status, 200);
    assert.match(chat.body.answer, /IA ainda não está configurada/);
    assert.equal(chat.body.actionProposal, undefined);
    assert.equal(chat.body.portfolioActionProposal, undefined);
    assert.equal(chat.body.propertyTemplateRequested, undefined);
  }
  assert.equal((await get(app, '/api/imoveis', auth)).body.data.length, count);
});

test('ações: usuário sem permissão não pode cadastrar imóvel', async () => {
  const { createUser } = await import('../../server/users/users.service.ts');
  const credentials = { email: 'sem-permissao-assistente@teste.com', senha: 'senha-assistente-teste-123' };
  await createUser({ nome: 'Usuário sem permissão', email: credentials.email, senha: credentials.senha, perfilCodigo: null, status: 'ativo' }, { system: 'test:assistant-permissions' });
  const token = await loginAs(app, credentials);
  const denied = await post(app, '/api/assistant/actions/property/create', { confirmationToken: 'token-inválido-que-não-é-verificado' }, bearer(token));
  assert.equal(denied.status, 403);
});

test('planilha: prévia não grava; confirmação importa só abas datadas e é auditada', async () => {
  await importBatch({
    lote: 'base-assistente-operacional',
    carteiras: [{ chave: 'c1', nome: 'Carteira Obra Assistente', titularNome: 'Titular QA', titularDocumento: '33.333.333/0001-33' }],
    imoveis: [{ chave: 'i1', carteira: 'c1', nome: 'Imóvel Obra Assistente', endereco: 'Rua Obra QA, 1', tipo: 'outro' }],
    profissionais: [{ chave: 'p1', nome: 'Responsável Obra Assistente' }],
    obras: [{ chave: 'o1', imovel: 'i1', responsavel: 'p1', titulo: 'Obra Assistente QA', estado: 'em_andamento', inicioPrevisto: '2020-01-01', terminoPrevisto: '2027-12-31', orcamento: '0', descricao: 'Obra para validação isolada.' }],
  }, { apply: true, context: { system: 'teste:assistente', reason: 'Preparação de teste isolado' } });

  const workbook = new ExcelJS.Workbook();
  const ledger = workbook.addWorksheet('Pagamentos');
  ledger.getCell('A1').value = 'Obra Assistente QA';
  ledger.addRow([]);ledger.addRow([]);ledger.addRow([]);
  ledger.addRow(['Data', 'Descrição', 'Valor', 'NF', 'RC']);
  ledger.addRow([new Date(Date.UTC(2026, 0, 5)), 'Fornecedor QA', 100, 'NF-1', 'RC-1']);
  ledger.addRow([new Date(Date.UTC(2026, 1, 8)), '', 50, 'NF-2', 'RC-2']);
  const summary = workbook.addWorksheet('Resumo sem datas');
  summary.addRow(['Fornecedor', 'Proposta', 'Valor']);
  summary.addRow(['Fornecedor futuro', 'P-1', 75]);
  const buffer = new Uint8Array(await workbook.xlsx.writeBuffer());
  const createFile = () => new File([buffer], 'pagamentos-obra.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

  const counts = () => {
    const db = openSqlite();
    try { return Object.fromEntries(['fornecedores', 'obra_contratacoes', 'pagamentos_despesa'].map((name) => [name, db.prepare(`SELECT count(*) AS n FROM ${name}`).get().n])); }
    finally { db.close(); }
  };
  const before = counts();
  const previewForm = new FormData();previewForm.append('arquivo', createFile());
  const previewResponse = await app.request('/api/assistant/imports/preview', { method: 'POST', headers: auth, body: previewForm });
  const preview = await previewResponse.json();
  assert.equal(previewResponse.status, 200, JSON.stringify(preview));
  assert.equal(preview.paymentCount, 2);
  assert.equal(preview.supplierCount, 1);
  assert.equal(preview.totalPaid, '150.00');
  assert.equal(preview.sheets[0].inferredSupplierRows.length, 1);
  assert.equal(preview.excludedSheets[0].amountRows, 1);
  assert.equal(preview.eligible, true);
  assert.deepEqual(counts(), before, 'prévia sem confirmação não grava registros');

  const applyForm = new FormData();applyForm.append('arquivo', createFile());applyForm.append('targetWorkTitle', 'Obra Assistente QA');applyForm.append('previewHash', preview.previewHash);applyForm.append('confirmar', 'sim');
  const appliedResponse = await app.request('/api/assistant/imports/apply', { method: 'POST', headers: auth, body: applyForm });
  const applied = await appliedResponse.json();
  assert.equal(appliedResponse.status, 201, JSON.stringify(applied));
  assert.equal(applied.aplicado, true);
  assert.equal(applied.obras[0].pagamentos, 2);
  assert.equal(counts().pagamentos_despesa - before.pagamentos_despesa, 2);

  const repeated = await app.request('/api/assistant/imports/apply', { method: 'POST', headers: auth, body: applyForm });
  assert.equal(repeated.status, 400, 'uma repetição não duplica os dados');
  assert.equal(counts().pagamentos_despesa - before.pagamentos_despesa, 2);
});

test('modelo Excel e cadastro em lote de imóveis: valida tudo e grava atomicamente só após confirmar', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Imóveis');
  sheet.addRow(['Nome do imóvel','Endereço','Carteira','Tipo','CEP','Logradouro','Número','Complemento','Bairro','Cidade','UF']);
  sheet.addRow(['Imóvel Lote QA 1','Rua Lote QA, 1','Carteira Assistente QA','outro','','Rua Lote QA','1','','Centro','São Paulo','SP']);
  sheet.addRow(['Imóvel Lote QA 2','Rua Lote QA, 2','Carteira Assistente QA','outro','','Rua Lote QA','2','','Centro','São Paulo','SP']);
  const buffer = new Uint8Array(await workbook.xlsx.writeBuffer());
  const makeFile = () => new File([buffer], 'modelo-cadastro-varios-imoveis.xlsx', { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const before = (await get(app, '/api/imoveis', auth)).body.data.length;
  const form = new FormData();form.append('arquivo', makeFile());
  const previewResponse = await app.request('/api/assistant/imports/properties/preview', { method:'POST', headers:auth, body:form });
  const preview = await previewResponse.json();
  assert.equal(previewResponse.status, 200, JSON.stringify(preview));
  assert.equal(preview.validCount, 2);
  assert.equal(preview.eligible, true);
  assert.equal((await get(app, '/api/imoveis', auth)).body.data.length, before, 'a prévia não cria imóveis');

  const applyForm = new FormData();applyForm.append('arquivo', makeFile());applyForm.append('previewHash', preview.previewHash);applyForm.append('confirmar','sim');
  const appliedResponse = await app.request('/api/assistant/imports/properties/apply', { method:'POST', headers:auth, body:applyForm });
  const applied = await appliedResponse.json();
  assert.equal(appliedResponse.status, 201, JSON.stringify(applied));
  assert.equal(applied.criados, 2);
  assert.equal((await get(app, '/api/imoveis', auth)).body.data.length, before + 2);

  await assert.rejects(
    applyPropertyBatchImport(makeFile(), preview.previewHash, { system: 'test:assistant-repeat' }),
    /Corrija 2 linha\(s\) antes de importar/,
    'registros já existentes impedem duplicação do mesmo modelo',
  );
  assert.equal((await get(app, '/api/imoveis', auth)).body.data.length, before + 2);
});
