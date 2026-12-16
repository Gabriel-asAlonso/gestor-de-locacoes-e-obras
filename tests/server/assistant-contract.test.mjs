import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, bearer, loginAs, post, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';

const { app } = await prepare();

function mockTool(name, args, callId = 'call_contract') {
  return new Response(JSON.stringify({ output: [{
    type: 'function_call', name, arguments: JSON.stringify(args), call_id: callId,
  }] }));
}

function mockText(data) {
  return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] }] }));
}

function withAgentKey(t) {
  const envKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-contract-key';
  resetConfigCache();
  t.after(() => {
    if (envKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = envKey;
    resetConfigCache();
  });
}

let seq = 0;
const uniqueDoc = () => String(Date.now()).slice(-9) + String(seq++).padStart(4, '0');

async function seedPropertyWithUnits(auth, { units }) {
  const suffix = `${Date.now().toString(36)}-${seq++}`;
  const carteira = (await post(app, '/api/carteiras', { nome: `Carteira Contrato ${suffix}`, titularNome: 'Titular QA', titularDocumento: uniqueDoc() }, auth)).body;
  const property = (await post(app, '/api/imoveis', { carteiraId: carteira.id, nome: `Imóvel Contrato ${suffix}`, endereco: 'Rua C, 1' }, auth)).body;
  for (let index = 0; index < units; index += 1) {
    await post(app, '/api/unidades', { imovelId: property.id, nome: `Sala ${index + 1} ${suffix}`, areaPrivativa: '30.00' }, auth);
  }
  const tenant = (await post(app, '/api/locatarios', { tipoPessoa: 'PJ', nome: `Locatário Contrato ${suffix} Ltda`, documento: uniqueDoc() }, auth)).body;
  assert.ok(property.id && property.nome, `imóvel semeado: ${JSON.stringify(property)}`);
  assert.ok(tenant.id && tenant.nome, `locatário semeado: ${JSON.stringify(tenant)}`);
  return { property, tenant };
}

test('o agente monta e confirma um contrato rateando o aluguel pelas unidades do imóvel', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  const { property, tenant } = await seedPropertyWithUnits(auth, { units: 2 });

  let step = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (step++ === 0) {
      return mockTool('preparar_contrato', {
        imovel: property.nome, locatario: tenant.nome, aluguel: '1500.00',
        diaVencimento: '10', inicio: '2026-01-01', termino: '2026-12-31',
      });
    }
    return mockText({ answer: 'Montei o contrato. Confira o resumo e confirme.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const chat = await post(app, '/api/assistant/chat', { question: `crie um contrato do imóvel ${property.nome} para ${tenant.nome}`, screen: 'Contratos' }, auth);
  assert.equal(chat.status, 200, JSON.stringify(chat.body));
  const proposal = chat.body.operationProposal;
  assert.ok(proposal, 'a proposta de contrato volta ao cliente');
  assert.ok(proposal.token, 'a proposta traz o token de confirmação');
  const rateio = proposal.fields.find(field => field.label === 'Rateio por unidade');
  assert.ok(rateio && rateio.value.includes('750.00'), `rateio esperado de 750.00 por unidade: ${JSON.stringify(proposal.fields)}`);
  assert.ok(proposal.fields.some(field => field.label === 'Aluguel mensal' && field.value.includes('1.500,00')));

  const confirm = await post(app, '/api/assistant/operations/confirm', { token: proposal.token }, auth);
  assert.equal(confirm.status, 200, JSON.stringify(confirm.body));

  // O confirm devolve apenas a mensagem; verifico a gravação atômica pela listagem.
  const listed = await (await app.request(`/api/contratos?imovelId=${property.id}`, { headers: auth })).json();
  assert.equal(listed.data.length, 1, 'um único contrato foi criado para o imóvel');
  assert.equal(listed.data[0].aluguelMensal, '1500.00');
  assert.equal(listed.data[0].locatarioId, tenant.id);
});

test('o montador de contrato avisa quando o imóvel não tem unidades ativas', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);
  const { property, tenant } = await seedPropertyWithUnits(auth, { units: 0 });

  let step = 0;
  const calledWith = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body);
    if (step++ === 0) {
      return mockTool('preparar_contrato', {
        imovel: property.nome, locatario: tenant.nome, aluguel: '1000.00',
        diaVencimento: '5', inicio: '2026-01-01', termino: '2026-12-31',
      });
    }
    calledWith.push(JSON.parse(request.input.at(-1).output));
    return mockText({ answer: 'O imóvel ainda não tem unidades cadastradas.', destination: null, sourceTitle: null, offerHumanHelp: false });
  });

  const chat = await post(app, '/api/assistant/chat', { question: `crie um contrato do imóvel ${property.nome} para ${tenant.nome}`, screen: 'Contratos' }, auth);
  assert.equal(chat.status, 200, JSON.stringify(chat.body));
  assert.equal(chat.body.operationProposal, undefined, 'não há proposta quando faltam unidades');
  assert.match(calledWith[0].erro, /unidade/i, 'o modelo recebe o motivo do bloqueio');
});
