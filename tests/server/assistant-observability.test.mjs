import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, bearer, loginAs, post, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';
import { assistantMetrics } from '../../server/assistant/assistant-metrics.ts';

const { app } = await prepare();

function mockTool(name, args, callId = 'call_obs') {
  return new Response(JSON.stringify({ output: [{ type: 'function_call', name, arguments: JSON.stringify(args), call_id: callId }] }));
}
function mockText(data) {
  return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] }] }));
}
function withAgentKey(t) {
  const envKey = process.env.OPENAI_API_KEY;
  const envLog = process.env.LOG_LEVEL;
  process.env.OPENAI_API_KEY = 'test-obs-key';
  process.env.LOG_LEVEL = 'debug'; // garante que os eventos info do assistente fiquem no store recente
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = envKey;
    if (envLog === undefined) delete process.env.LOG_LEVEL; else process.env.LOG_LEVEL = envLog;
    resetConfigCache();
  });
}

let seq = 0;
const uniqueDoc = () => String(Date.now()).slice(-9) + String(seq++).padStart(4, '0');

test('os turnos e as confirmações do assistente alimentam as métricas de observabilidade', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);

  // Cenário A: uma consulta que usa a ferramenta de relatório (desfecho "respondido").
  let stepA = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (stepA++ === 0) return mockTool('relatorio_financeiro', { tipo: 'recebiveis' });
    return mockText({ answer: 'Você não tem cobranças em aberto.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });
  const reportChat = await post(app, '/api/assistant/chat', { question: 'quanto tenho a receber?', screen: 'Cobranças' }, auth);
  assert.equal(reportChat.status, 200, JSON.stringify(reportChat.body));
  t.mock.restoreAll();

  // Cenário B: um cadastro guiado que gera proposta (desfecho "proposta_gerada") e é confirmado.
  const carteira = (await post(app, '/api/carteiras', { nome: `Carteira Obs ${seq++}`, titularNome: 'Titular QA', titularDocumento: uniqueDoc() }, auth)).body;
  const nome = `Edifício Obs ${seq++}`;
  let stepB = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (stepB++ === 0) {
      return mockTool('preparar_imovel', {
        carteira: carteira.nome, nome, endereco: 'Rua Obs, 1',
        unidades: JSON.stringify([{ nome: 'Sala Obs', areaPrivativa: '30.00' }]),
      });
    }
    return mockText({ answer: 'Montei o imóvel.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });
  const propose = await post(app, '/api/assistant/chat', { question: `cadastre o imóvel ${nome}`, screen: 'Imóveis' }, auth);
  assert.equal(propose.status, 200, JSON.stringify(propose.body));
  const token = propose.body.operationProposal?.token;
  assert.ok(token, 'a proposta veio com token');
  t.mock.restoreAll();
  const confirm = await post(app, '/api/assistant/operations/confirm', { token }, auth);
  assert.equal(confirm.status, 200, JSON.stringify(confirm.body));

  // As métricas agregam os eventos recentes do processo.
  const metrics = assistantMetrics();
  assert.ok(metrics.turnos.total >= 2, `esperava ao menos 2 turnos: ${metrics.turnos.total}`);
  const tools = metrics.ferramentas.map(item => item.nome);
  assert.ok(tools.includes('relatorio_financeiro'), `ferramentas: ${tools.join(', ')}`);
  assert.ok(tools.includes('preparar_imovel'), `ferramentas: ${tools.join(', ')}`);
  assert.ok(metrics.turnos.porDesfecho['respondido'] >= 1, JSON.stringify(metrics.turnos.porDesfecho));
  assert.ok(metrics.turnos.porDesfecho['proposta_gerada'] >= 1, JSON.stringify(metrics.turnos.porDesfecho));
  assert.ok(metrics.turnos.propostasGeradas >= 1);
  assert.ok(metrics.operacoes.confirmadas >= 1, 'ao menos uma operação confirmada');
  assert.ok(metrics.operacoes.porOperacao.some(op => op.operacao === 'POST /imoveis/com-unidades' && op.confirmadas >= 1), JSON.stringify(metrics.operacoes.porOperacao));
});

test('o endpoint de métricas responde à conta Master com o resumo estruturado', async () => {
  const auth = bearer(await loginAs(app, ADMIN)); // conta estrutural master do ambiente de teste
  const res = await app.request('/api/assistant/metrics', { headers: auth });
  assert.equal(res.status, 200, 'a Master acessa as métricas do assistente');
  const body = await res.json();
  for (const key of ['turnos', 'ferramentas', 'operacoes', 'provedor', 'amostra']) {
    assert.ok(key in body, `o resumo traz a seção ${key}`);
  }
  assert.equal(typeof body.turnos.total, 'number');
  assert.ok(Array.isArray(body.ferramentas));
});
