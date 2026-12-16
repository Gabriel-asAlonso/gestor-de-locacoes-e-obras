import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, bearer, loginAs, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';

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

async function readSSE(res) {
  const text = await res.text();
  const events = [];
  for (const frame of text.split('\n\n')) {
    if (!frame.trim()) continue;
    let event = 'message';
    const data = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    }
    if (data.length) events.push({ event, data: JSON.parse(data.join('\n')) });
  }
  return events;
}

test('o chat em streaming emite progresso enquanto o agente trabalha e um resultado final', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-stream-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });

  let step = 0;
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    // Only the external provider call reaches global fetch; internal routes use app.fetch.
    bodies.push(JSON.parse(init.body));
    if (step++ === 0) return mockTool('consultar_sistema', routeArgs('GET /imoveis', {}, {}));
    return mockText({ answer: 'Você tem 0 imóveis cadastrados.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const res = await app.request('/api/assistant/chat/stream', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...auth },
    body: JSON.stringify({ question: 'quantos imóveis tenho?', screen: 'Visão geral' }),
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);

  const events = await readSSE(res);
  const progress = events.filter(event => event.event === 'progress').map(event => event.data.label);
  assert.ok(progress.includes('Analisando seu pedido…'), 'emite o progresso inicial');
  assert.ok(progress.includes('Consultando o sistema…'), 'emite o progresso da consulta');
  assert.ok(events.some(event => event.event === 'progress' && event.data.detail === 'Consultou imóveis'), 'registra a etapa concreta');

  // Consulta simples: orçamento de raciocínio enxuto no primeiro passo.
  assert.equal(bodies[0].reasoning.effort, 'none');
  assert.equal(bodies[0].max_output_tokens, 360);

  const result = events.find(event => event.event === 'result');
  assert.ok(result, 'emite um evento de resultado');
  assert.equal(result.data.answer, 'Você tem 0 imóveis cadastrados.');
  assert.equal(events.some(event => event.event === 'error'), false);
});

test('tarefa de escrita recebe orçamento de raciocínio maior desde o primeiro passo', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-stream-write';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });

  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return mockText({ answer: 'Qual é o nome do fornecedor?', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const res = await app.request('/api/assistant/chat/stream', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...auth },
    body: JSON.stringify({ question: 'cadastre um fornecedor', screen: 'Visão geral' }),
  });
  assert.equal(res.status, 200);
  await readSSE(res);
  assert.equal(bodies[0].reasoning.effort, 'low');
  assert.equal(bodies[0].max_output_tokens, 480);
  assert.deepEqual(bodies[0].include, ['reasoning.encrypted_content']);
});
