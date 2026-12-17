import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, bearer, loginAs, post, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';

const { app } = await prepare();

function mockTool(name, args, callId = 'call_property') {
  return new Response(JSON.stringify({ output: [{
    type: 'function_call', name, arguments: JSON.stringify(args), call_id: callId,
  }] }));
}

function mockText(data) {
  return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] }] }));
}

function withAgentKey(t) {
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-property-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });
}

let seq = 0;
const uniqueDoc = () => String(Date.now()).slice(-9) + String(seq++).padStart(4, '0');

async function seedPortfolio(auth) {
  const suffix = `${Date.now().toString(36)}-${seq++}`;
  const carteira = (await post(app, '/api/carteiras', { nome: `Carteira Imóvel ${suffix}`, titularNome: 'Titular QA', titularDocumento: uniqueDoc() }, auth)).body;
  assert.ok(carteira.id && carteira.nome, `carteira semeada: ${JSON.stringify(carteira)}`);
  return carteira;
}

test('o agente cadastra imóvel e unidades numa única confirmação atômica', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  const carteira = await seedPortfolio(auth);
  const nome = `Edifício QA ${seq++}`;

  let step = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (step++ === 0) {
      return mockTool('preparar_imovel', {
        carteira: carteira.nome, nome, endereco: 'Av. Central, 1000',
        unidades: JSON.stringify([
          { nome: 'Sala 1', areaPrivativa: '30.00' },
          { nome: 'Sala 2', areaPrivativa: '45.50', tipo: 'loja' },
        ]),
      });
    }
    return mockText({ answer: 'Montei o imóvel com as unidades.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const chat = await post(app, '/api/assistant/chat', { question: `cadastre o imóvel ${nome} na carteira ${carteira.nome}`, screen: 'Imóveis' }, auth);
  assert.equal(chat.status, 200, JSON.stringify(chat.body));
  const proposal = chat.body.operationProposal;
  assert.ok(proposal && proposal.token, 'a proposta do imóvel volta com token');
  const unidadesField = proposal.fields.find(field => field.label.startsWith('Unidades'));
  assert.ok(unidadesField && unidadesField.value.includes('Sala 1') && unidadesField.value.includes('Sala 2'), JSON.stringify(proposal.fields));

  const confirm = await post(app, '/api/assistant/operations/confirm', { token: proposal.token }, auth);
  assert.equal(confirm.status, 200, JSON.stringify(confirm.body));

  // Verifica a gravação atômica: o imóvel existe com exatamente 2 unidades.
  const properties = await (await app.request(`/api/imoveis?carteiraId=${carteira.id}`, { headers: auth })).json();
  const created = properties.data.find(item => item.nome === nome);
  assert.ok(created, 'o imóvel foi criado na carteira');
  assert.equal(Number(created.unidadesTotal), 2, 'o imóvel tem 2 unidades');
  const units = await (await app.request(`/api/unidades?imovelId=${created.id}`, { headers: auth })).json();
  assert.equal(units.data.length, 2);
  assert.ok(units.data.some(unit => unit.nome === 'Sala 2' && unit.tipo === 'loja'));
});

test('o montador avisa quando a carteira informada não existe', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);

  let step = 0;
  const calledWith = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body);
    if (step++ === 0) {
      return mockTool('preparar_imovel', {
        carteira: 'Carteira Que Não Existe 9Z9Z', nome: 'Imóvel X', endereco: 'Rua Y, 1',
        unidades: JSON.stringify([{ nome: 'Sala 1', areaPrivativa: '30.00' }]),
      });
    }
    calledWith.push(JSON.parse(request.input.at(-1).output));
    return mockText({ answer: 'Não localizei a carteira informada.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const chat = await post(app, '/api/assistant/chat', { question: 'cadastre um imóvel', screen: 'Imóveis' }, auth);
  assert.equal(chat.status, 200, JSON.stringify(chat.body));
  assert.equal(chat.body.operationProposal, undefined, 'não há proposta quando a carteira não existe');
  assert.match(calledWith[0].erro, /carteira/i, 'o modelo recebe o motivo do bloqueio');
});

test('a rota atômica recusa unidades repetidas sem criar o imóvel', async () => {
  const auth = bearer(await loginAs(app, ADMIN));
  const carteira = await seedPortfolio(auth);
  const nome = `Edifício Duplicado ${seq++}`;

  const res = await post(app, '/api/imoveis/com-unidades', {
    carteiraId: carteira.id, nome, endereco: 'Rua Z, 2',
    unidades: [{ nome: 'Sala A', areaPrivativa: '20.00' }, { nome: 'sala a', areaPrivativa: '25.00' }],
  }, auth);
  assert.equal(res.status, 400, JSON.stringify(res.body));

  const properties = await (await app.request(`/api/imoveis?carteiraId=${carteira.id}`, { headers: auth })).json();
  assert.equal(properties.data.find(item => item.nome === nome), undefined, 'nenhum imóvel órfão foi criado');
});
