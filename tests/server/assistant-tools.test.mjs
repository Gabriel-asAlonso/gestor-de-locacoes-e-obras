import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { ADMIN, bearer, get, loginAs, post, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';
import { identifyProviderIssue, providerIssueMessage } from '../../server/assistant/provider-issues.ts';
import { createOpenAIClient } from '../../server/assistant/provider-client.ts';

const { app } = await prepare();

function mockTool(name, args, callId = 'call_test') {
  return new Response(JSON.stringify({ output: [{
    type: 'function_call', name, arguments: JSON.stringify(args), call_id: callId,
  }] }));
}

function mockText(data) {
  return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] }] }));
}

const routeArgs = (operacao, parametros = {}, filtros = {}, dados = {}) => ({
  operacao, parametros: JSON.stringify(parametros), filtros: JSON.stringify(filtros), dados: JSON.stringify(dados),
});

test('agente consulta a API, prepara a edição e permite salvar uma vez pela sessão original', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const otherSession = bearer(await loginAs(app, ADMIN));
  const carteira = await post(app, '/api/carteiras', {
    nome: 'Carteira QA', titularNome: 'Titular QA', titularDocumento: '11.111.111/0001-11',
  }, auth);
  const property = await post(app, '/api/imoveis', {
    nome: 'Edifício QA', endereco: 'Rua Alfa, 1', carteiraId: carteira.body.id,
  }, auth);
  assert.equal(property.status, 201);
  const id = property.body.id;

  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-agent-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });

  let turn = 0;
  let providerLimited = false;
  let address = 'Rua Alfa, 2';
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    if (providerLimited) return new Response(JSON.stringify({ error: { code: 'rate_limit_exceeded' } }), {
      status: 429, headers: { 'Retry-After': '15' },
    });
    const request = JSON.parse(init.body);
    const context = JSON.parse(request.input[1].content);
    assert.ok(context.recursos_disponiveis.includes('imoveis'));
    assert.ok(!Object.hasOwn(context, 'operacoes_disponiveis'), 'contratos completos são descobertos sob demanda');
    const step = turn++ % 4;
    if (step === 0) return mockTool('explorar_operacoes', {});
    if (step === 1) {
      const available = JSON.parse(request.input.at(-1).output);
      assert.ok(available.includes('PATCH /imoveis/:id'));
      assert.ok(!available.some(key => /permissoes|usuarios|estornar/.test(key)));
      return mockTool('consultar_sistema', routeArgs('GET /imoveis', {}, { search: 'Edifício QA' }));
    }
    const toolResult = JSON.parse(request.input.at(-1).output);
    if (step === 2) {
      assert.equal(toolResult.total, 1);
      assert.equal(toolResult.dados[0].id, id);
      return mockTool('preparar_alteracao', routeArgs('PATCH /imoveis/:id', { id }, {}, { endereco: address }), 'call_prepare');
    }
    assert.equal(toolResult.confirmationRequired, true);
    return mockText({ answer: 'Confira os dados do imóvel e confirme para salvar.', destination: 'Imóveis', sourceTitle: null, offerHumanHelp: false });
  });

  const preview = await post(app, '/api/assistant/chat', {
    question: 'Ajuste o endereço do Edifício QA para Rua Alfa, 2.', screen: 'Imóveis',
  }, auth);
  assert.equal(turn, 4);
  const proposal = preview.body.operationProposal;
  assert.ok(proposal);
  assert.ok(proposal.fields.some(field => field.value.includes('Edifício QA')));
  const resource = '/api/imoveis/' + id;
  assert.equal((await get(app, resource, auth)).body.endereco, 'Rua Alfa, 1');

  const confirmPath = '/api/assistant/operations/confirm';
  assert.equal((await post(app, confirmPath, { token: proposal.token }, otherSession)).status, 403);
  const revision = { question: 'Corrija o número da rua para 3.', screen: 'Imóveis', pendingOperationToken: proposal.token };
  providerLimited = true;
  const limited = await post(app, '/api/assistant/chat', revision, auth);
  assert.equal(limited.body.keepPendingProposal, true);
  assert.match(limited.body.answer, /solicitações ou tokens/);
  assert.doesNotMatch(limited.body.answer, /gastos/);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 17_000 });
  providerLimited = false;
  address = 'Rua Alfa, 3';
  const revised = await post(app, '/api/assistant/chat', revision, auth);
  const newProposal = revised.body.operationProposal;
  assert.ok(newProposal);
  assert.ok(newProposal.fields.some(field => field.value === address));
  assert.equal((await post(app, confirmPath, { token: proposal.token }, auth)).status, 409);
  const confirms = await Promise.all([
    post(app, confirmPath, { token: newProposal.token }, auth),
    post(app, confirmPath, { token: newProposal.token }, auth),
  ]);
  assert.deepEqual(confirms.map(item => item.status).sort(), [200, 409]);
  assert.equal((await get(app, resource, auth)).body.endereco, address);
});

test('o modelo de reserva respeita o mesmo teto de gastos e o prazo de espera do principal', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const original = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    OPENAI_MODEL: process.env.OPENAI_MODEL,
    OPENAI_FALLBACK_MODEL: process.env.OPENAI_FALLBACK_MODEL,
  };
  Object.assign(process.env, { OPENAI_API_KEY: 'test-model-resilience', OPENAI_MODEL: 'gpt-6-luna', OPENAI_FALLBACK_MODEL: 'gpt-6.1-terra' });
  resetConfigCache();
  t.after(() => {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    resetConfigCache();
  });
  const calls = [];
  let blockedBySpend = false;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const { model } = JSON.parse(init.body);
    calls.push(model);
    assert.equal(init.headers.Authorization, 'Bearer test-model-resilience');
    if (model === 'gpt-6-luna') {
      return new Response('{"error":{"code":"rate_limit_exceeded"}}', { status: 429, headers: { 'Retry-After': '600' } });
    }
    return blockedBySpend
      ? new Response('{"error":{"code":"api_key_spend_limit_exceeded"}}', { status: 429 })
      : mockText({ answer: 'Qual é o nome do fornecedor?', destination: null, sourceTitle: null, offerHumanHelp: false });
  });
  const ask = () => post(app, '/api/assistant/chat', { question: 'Quero cadastrar um fornecedor.', screen: 'Visão geral' }, auth);
  const fromBackup = await ask();
  assert.equal(fromBackup.body.answer, 'Qual é o nome do fornecedor?');
  assert.equal(fromBackup.body.registrationForm, undefined);
  assert.deepEqual(calls, ['gpt-6-luna', 'gpt-6.1-terra']);
  blockedBySpend = true;
  assert.match((await ask()).body.answer, /limite mensal de gastos da chave/);
  assert.deepEqual(calls, ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.1-terra']);
  assert.match((await ask()).body.answer, /limite mensal de gastos da chave/);
  assert.equal(calls.length, 3, 'sem novas chamadas enquanto o limite financeiro está registrado');
});

test('chamadas de usuários simultâneos usam a fila da credencial', async t => {
  let active = 0;
  let parallel = 0;
  const order = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    active++;
    parallel = Math.max(parallel, active);
    order.push(JSON.parse(init.body).input);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return mockText({ p: 'Tudo certo.' });
  });
  const client = createOpenAIClient();
  const signal = AbortSignal.timeout(5000);
  await Promise.all([
    client.call('gpt-6-luna', 'test-shared', { input: 'primeira' }, signal),
    client.call('gpt-6-luna', 'test-shared', { input: 'segunda' }, signal),
  ]);
  assert.deepEqual(order, ['primeira', 'segunda']);
  assert.equal(parallel, 1);
});

test('uma pausa curta da API é tratada na mesma pergunta', async t => {
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    attempts++;
    return attempts === 1
      ? new Response('{"error":{"code":"rate_limit_exceeded"}}', { status: 429, headers: { 'Retry-After': '1' } })
      : mockText({ p: 'Qual é o nome do fornecedor?' });
  });
  const client = createOpenAIClient();
  const result = await client.call('gpt-6-luna', 'test-short-limit', { input: 'Um fornecedor' }, AbortSignal.timeout(5000));
  assert.equal(result.response?.status, 200);
  assert.equal(attempts, 2);
});

test('IA escolhe o cadastro e a API gera, valida e importa a planilha a partir do contrato existente', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const otherSession = bearer(await loginAs(app, ADMIN));
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-agent-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });
  let chosen = 'POST /fornecedores';
  let turn = 0;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body);
    if (turn++ % 2 === 0) {
      const published = JSON.parse(request.input[1].content).cadastros_com_planilha;
      assert.ok(published.includes('POST /fornecedores'));
      assert.ok(published.includes('POST /profissionais'));
      assert.ok(!published.includes('POST /contratos'));
      return mockTool('montar_planilha', { operacao: chosen });
    }
    const action = JSON.parse(request.input.at(-1).output);
    assert.equal(action.registrationTemplate.resource, chosen.slice('POST /'.length));
    return mockText({ answer: 'Preparei o arquivo solicitado.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });
  const ask = question => post(app, '/api/assistant/chat', { question, screen: 'Visão geral' }, auth);
  const supplier = await ask('Me prepara um Excel para cadastrar de uma vez os fornecedores.');
  assert.deepEqual(supplier.body.registrationTemplate, { resource: 'fornecedores', title: 'Fornecedores' });
  chosen = 'POST /profissionais';
  const professional = await ask('Também preciso de um modelo para preencher os dados da equipe técnica.');
  assert.equal(professional.body.registrationTemplate?.resource, 'profissionais');
  const download = async resource => {
    const response = await app.request('/api/assistant/templates/' + resource, { headers: auth });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Content-Type'), /spreadsheetml/);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    return workbook;
  };
  const professionalWorkbook = await download('profissionais');
  assert.equal(professionalWorkbook.getWorksheet('Profissionais').getCell('A1').text, 'Nome');
  const workbook = await download('fornecedores');
  const sheet = workbook.getWorksheet('Fornecedores');
  assert.deepEqual(sheet.getRow(1).values.slice(1), ['Nome', 'Telefone']);
  assert.equal(sheet.getColumn(2).numFmt, '@');
  sheet.addRow(['Fornecedor Lote QA Alfa', '11999999101']);
  sheet.addRow(['Fornecedor Lote QA Beta', 'não é telefone']);
  const previewPath = '/api/assistant/templates/fornecedores/preview';
  async function upload() {
    const body = new FormData();
    body.append('arquivo', new File([await workbook.xlsx.writeBuffer()], 'fornecedores.xlsx'));
    const response = await app.request(previewPath, { method: 'POST', headers: auth, body });
    assert.equal(response.status, 200);
    return response.json();
  }
  const invalid = await upload();
  assert.ok(invalid.token);
  assert.equal(invalid.validCount, 1);
  assert.equal(invalid.errors[0].line, 3);
  sheet.getCell('B3').value = null;
  const preview = await upload();
  assert.ok(preview.token);
  assert.equal(preview.rows.length, 2);
  const list = () => get(app, '/api/fornecedores?search=Fornecedor+Lote+QA', auth);
  assert.equal((await list()).body.data.length, 0);

  const confirm = '/api/assistant/templates/fornecedores/confirm';
  assert.equal((await post(app, confirm, { token: preview.token }, otherSession)).status, 403);
  // Simulates another employee saving a supplier while the preview is open.
  assert.equal((await post(app, '/api/fornecedores', { nome: 'Fornecedor Lote QA Beta' }, auth)).status, 201);
  const applied = await post(app, confirm, { token: preview.token }, auth);
  assert.equal(applied.status, 200);
  assert.equal(applied.body.created, 1);
  assert.equal(applied.body.errors[0].line, 3);
  assert.equal((await list()).body.data.length, 2);
  const repeated = await post(app, confirm, { token: preview.token }, auth);
  assert.equal(repeated.status, 200);
  assert.deepEqual(repeated.body, applied.body);
  assert.equal((await list()).body.data.length, 2);
});

test('o modelo descobre o contrato, pergunta o dado faltante e só grava após confirmação', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const otherSession = bearer(await loginAs(app, ADMIN));
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-agent-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body);
    const step = calls++ % 5;
    if (step === 0) return mockTool('explorar_operacoes', {});
    if (step === 1) {
      const available = JSON.parse(request.input.at(-1).output);
      assert.ok(available.includes('POST /fornecedores'));
      return mockTool('descrever_operacao', { operacao: 'POST /fornecedores' });
    }
    if (step === 2) {
      const contract = JSON.parse(request.input.at(-1).output);
      assert.ok(contract.body.properties.nome);
      assert.ok(contract.body.required.includes('nome'));
      return mockText({ answer: 'Qual é o nome do fornecedor?', destination: null, sourceTitle: null, offerHumanHelp: false });
    }
    if (step === 3) {
      const user = JSON.parse(request.input.at(-1).content);
      assert.match(user.pedido_atual, /Fornecedor autônomo QA/);
      return mockTool('preparar_alteracao', routeArgs('POST /fornecedores', {}, {}, { nome: 'Fornecedor autônomo QA' }));
    }
    assert.equal(JSON.parse(request.input.at(-1).output).confirmationRequired, true);
    return mockText({ answer: 'Vou cadastrar Fornecedor autônomo QA. Confira o resumo e confirme para salvar.', destination: 'Fornecedores', sourceTitle: null, offerHumanHelp: false });
  });
  const first = await post(app, '/api/assistant/chat', { question: 'quero cadastrar um fornecedor', screen: 'Visão geral' }, auth);
  assert.equal(first.body.answer, 'Qual é o nome do fornecedor?');
  assert.equal(first.body.registrationForm, undefined);
  const second = await post(app, '/api/assistant/chat', {
    question: 'O nome é Fornecedor autônomo QA', screen: 'Visão geral',
    history: [
      { role: 'user', content: 'quero cadastrar um fornecedor' },
      { role: 'assistant', content: first.body.answer },
    ],
  }, auth);
  const proposal = second.body.operationProposal;
  assert.ok(proposal);
  assert.ok(proposal.fields.some(field => field.value === 'Fornecedor autônomo QA'));
  const list = () => get(app, '/api/fornecedores?search=Fornecedor+aut%C3%B4nomo+QA', auth);
  assert.equal((await list()).body.data.length, 0);
  assert.equal((await post(app, '/api/assistant/operations/confirm', { token: proposal.token }, otherSession)).status, 403);
  assert.equal((await post(app, '/api/assistant/operations/confirm', { token: proposal.token }, auth)).status, 200);
  assert.equal((await list()).body.data.length, 1);
  assert.equal(calls, 5);
});

test('o modelo recebe contexto da prévia para responder perguntas novas e sem colunas identificadoras', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-spreadsheet-context';
  resetConfigCache();
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    resetConfigCache();
  });
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body);
    const user = JSON.parse(request.input[2].content);
    assert.equal(user.pedido_atual, 'o que aconteceu com os locatários sem alteração?');
    assert.deepEqual(user.contexto_da_planilha.columns, ['Nome', 'Alteração']);
    assert.deepEqual(user.contexto_da_planilha.rows[0].values, ['Ana de teste', 'nenhuma']);
    assert.doesNotMatch(JSON.stringify(request.input), /01234567890|ana@example\.test/);
    return mockText({ answer: 'Ana de teste não teve campos alterados nesta prévia.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });
  const response = await post(app, '/api/assistant/chat', {
    question: 'o que aconteceu com os locatários sem alteração?', screen: 'Locatários',
    spreadsheetContext: {
      title: 'Locatários', fileName: 'contatos.xlsx', mode: 'update', rowCount: 1, validCount: 1, unchanged: 1,
      columns: ['Nome', 'CPF', 'E-mail', 'Alteração'],
      rows: [{ line: 2, values: ['Ana de teste', '01234567890', 'ana@example.test', 'nenhuma'] }],
    },
  }, auth);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.match(response.body.answer, /Ana de teste/);
});

test('erros 429 distinguem frequência, gastos, créditos e causas sem código', async () => {
  const failure = error => new Response(JSON.stringify({ error }), { status: 429 });
  const keyLimit = await identifyProviderIssue(failure({ code: 'api_key_spend_limit_exceeded', type: 'insufficient_quota' }));
  assert.match(providerIssueMessage(keyLimit), /limite mensal de gastos da chave/);
  const throttle = await identifyProviderIssue(failure({ code: 'rate_limit_exceeded' }));
  assert.match(providerIssueMessage(throttle), /solicitações ou tokens/);
  const tokens = await identifyProviderIssue(failure({ code: 'rate_limit_exceeded', message: 'Limit reached on tokens per min (TPM)' }));
  assert.equal(tokens, 'token_rate_limit_exceeded');
  assert.match(providerIssueMessage(tokens), /limitou temporariamente os tokens/);
  const requests = await identifyProviderIssue(failure({ code: 'rate_limit_exceeded', message: 'Limit reached on requests per min (RPM)' }));
  assert.equal(requests, 'request_rate_limit_exceeded');
  const credits = await identifyProviderIssue(failure({ code: 'credit_balance_exhausted' }));
  assert.match(providerIssueMessage(credits), /créditos da API acabaram/);
  assert.equal(await identifyProviderIssue(failure({ message: 'rate limit' })), 'unknown');
});
