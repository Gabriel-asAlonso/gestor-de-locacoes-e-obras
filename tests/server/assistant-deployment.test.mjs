import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, bearer, loginAs, post, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';

const { app } = await prepare();

function mockTool(name, args, callId = 'call_deploy') {
  return new Response(JSON.stringify({ output: [{ type: 'function_call', name, arguments: JSON.stringify(args), call_id: callId }] }));
}
function mockText(data) {
  return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] }] }));
}
function withAgentKey(t) {
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-deploy-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });
}

let seq = 0;
const uniqueDoc = () => String(Date.now()).slice(-9) + String(seq++).padStart(4, '0');

async function seed(auth) {
  const suffix = `${Date.now().toString(36)}-${seq++}`;
  const carteira = (await post(app, '/api/carteiras', { nome: `Carteira Impl ${suffix}`, titularNome: 'Titular QA', titularDocumento: uniqueDoc() }, auth)).body;
  const tenant = (await post(app, '/api/locatarios', { tipoPessoa: 'PJ', nome: `Locatário Impl ${suffix} Ltda`, documento: uniqueDoc() }, auth)).body;
  assert.ok(carteira.id && carteira.nome && tenant.id && tenant.nome, `semente: ${JSON.stringify({ carteira, tenant })}`);
  return { carteira, tenant };
}

test('o agente implanta imóvel + unidades + contrato numa única confirmação atômica', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  const { carteira, tenant } = await seed(auth);
  const nome = `Edifício Impl ${seq++}`;

  let step = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (step++ === 0) {
      return mockTool('preparar_implantacao', {
        carteira: carteira.nome, nome, endereco: 'Av. Nova, 500', locatario: tenant.nome,
        unidades: JSON.stringify([{ nome: 'Loja 1', areaPrivativa: '40.00' }, { nome: 'Loja 2', areaPrivativa: '60.00' }]),
        aluguel: '3000.00', diaVencimento: '15', inicio: '2026-03-01', termino: '2027-02-28',
      });
    }
    return mockText({ answer: 'Implantação montada.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const chat = await post(app, '/api/assistant/chat', { question: `implante o imóvel ${nome} com contrato para ${tenant.nome}`, screen: 'Contratos' }, auth);
  assert.equal(chat.status, 200, JSON.stringify(chat.body));
  const proposal = chat.body.operationProposal;
  assert.ok(proposal && proposal.token, 'a proposta de implantação volta com token');
  assert.ok(proposal.fields.some(f => f.label === 'Locatário' && f.value === tenant.nome));
  const rateio = proposal.fields.find(f => f.label === 'Rateio por unidade');
  assert.ok(rateio && rateio.value.includes('1500.00'), `rateio 1500 por loja: ${JSON.stringify(proposal.fields)}`);

  const confirm = await post(app, '/api/assistant/operations/confirm', { token: proposal.token }, auth);
  assert.equal(confirm.status, 200, JSON.stringify(confirm.body));

  // Gravação atômica: imóvel com 2 unidades e 1 contrato ativo de R$ 3.000.
  const properties = await (await app.request(`/api/imoveis?carteiraId=${carteira.id}`, { headers: auth })).json();
  const created = properties.data.find(item => item.nome === nome);
  assert.ok(created && Number(created.unidadesTotal) === 2, 'imóvel criado com 2 unidades');
  const contracts = await (await app.request(`/api/contratos?imovelId=${created.id}`, { headers: auth })).json();
  assert.equal(contracts.data.length, 1, 'um contrato criado para o imóvel');
  assert.equal(contracts.data[0].aluguelMensal, '3000.00');
  assert.equal(contracts.data[0].locatarioId, tenant.id);
  assert.equal(contracts.data[0].estado, 'ativo');
});

test('a implantação é atômica: locatário inexistente não cria imóvel nem unidades', async () => {
  const auth = bearer(await loginAs(app, ADMIN));
  const { carteira } = await seed(auth);
  const nome = `Edifício Órfão ${seq++}`;

  const res = await post(app, '/api/contratos/com-imovel', {
    carteiraId: carteira.id, nome, endereco: 'Rua Falha, 1',
    unidades: [{ nome: 'Sala 1', areaPrivativa: '30.00' }],
    locatarioId: '00000000-0000-0000-0000-000000000000',
    inicio: '2026-03-01', terminoPrevisto: '2027-02-28', aluguelMensal: '1000.00', diaVencimento: 10,
  }, auth);
  assert.equal(res.status, 404, JSON.stringify(res.body));

  const properties = await (await app.request(`/api/imoveis?carteiraId=${carteira.id}`, { headers: auth })).json();
  assert.equal(properties.data.find(item => item.nome === nome), undefined, 'nenhum imóvel órfão foi criado');
});
