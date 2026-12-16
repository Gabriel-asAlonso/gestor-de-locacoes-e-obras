import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, bearer, loginAs, post, get, prepare } from './setup.mjs';
import { seed } from '../../db/seed.ts';
import { resetConfigCache } from '../../server/config/env.ts';

const { app } = await prepare();
await seed();

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const makeFile = () => new File([PNG], 'nota.png', { type: 'image/png' });

function mockExtraction(fields) {
  return new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(fields) }] }] }));
}

function withAgentKey(t) {
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-extraction-key';
  resetConfigCache();
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
    resetConfigCache();
  });
}

async function stage(auth) {
  const form = new FormData();
  form.append('arquivo', makeFile());
  const res = await app.request('/api/assistant/documents/stage', { method: 'POST', headers: auth, body: form });
  return { status: res.status, body: await res.json().catch(() => null) };
}

test('extrai uma nota por visão e a transforma em despesa confirmável', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  withAgentKey(t);

  const supplier = (await post(app, '/api/fornecedores', { nome: 'Padaria Central Ltda' }, auth)).body;
  const categoria = (await get(app, '/api/categorias-despesa', auth)).body.data[0];
  assert.ok(categoria, 'o catálogo de categorias foi semeado');

  const staged = await stage(auth);
  assert.equal(staged.status, 201, JSON.stringify(staged.body));
  assert.ok(staged.body.token);

  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return mockExtraction({
      tipoDocumento: 'nota_fiscal', fornecedorNome: 'Padaria Central Ltda', fornecedorDocumento: '12.345.678/0001-90',
      valor: '150.00', vencimento: '2026-03-10', dataEmissao: '2026-03-01', competencia: '2026-03',
      descricao: 'Pães e salgados', numeroDocumento: 'NF-123', confianca: 'alta', observacoes: null,
    });
  });

  const extracted = await post(app, '/api/assistant/documents/extract', { token: staged.body.token }, auth);
  assert.equal(extracted.status, 200, JSON.stringify(extracted.body));
  assert.equal(calls, 1, 'o modelo de visão foi chamado uma vez');
  assert.equal(extracted.body.ok, true);
  assert.equal(extracted.body.extraction.valor, '150.00');
  assert.equal(extracted.body.extraction.confianca, 'alta');
  assert.ok(extracted.body.fornecedor, 'casou o fornecedor pelo nome');
  assert.equal(extracted.body.fornecedor.id, supplier.id);
  assert.equal(extracted.body.suggestion.fornecedorId, supplier.id);
  assert.equal(extracted.body.suggestion.valor, '150.00');
  assert.equal(extracted.body.suggestion.vencimento, '2026-03-10');
  assert.ok(extracted.body.categorias.length > 0);

  const prepared = await post(app, '/api/assistant/documents/prepare', {
    fornecedorId: supplier.id, categoriaId: categoria.id, descricao: 'Pães e salgados',
    valor: '150.00', vencimento: '2026-03-10', competencia: '2026-03', numeroDocumento: 'NF-123',
  }, auth);
  assert.equal(prepared.status, 200, JSON.stringify(prepared.body));
  assert.ok(prepared.body.operationProposal?.token, 'a proposta confirmável tem token');
  assert.match(prepared.body.operationProposal.title, /Salvar em/);

  const before = (await get(app, '/api/despesas', auth)).body.data.length;
  const confirmed = await post(app, '/api/assistant/operations/confirm', { token: prepared.body.operationProposal.token }, auth);
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
  const after = (await get(app, '/api/despesas', auth)).body.data;
  assert.equal(after.length, before + 1, 'a despesa foi criada após a confirmação');
  assert.ok(after.some(expense => expense.valor === '150.00'), 'a despesa criada tem o valor extraído');
});

test('sem modelo configurado, a extração responde que a IA não está disponível', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const previous = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  resetConfigCache();
  t.after(() => { if (previous !== undefined) process.env.OPENAI_API_KEY = previous; resetConfigCache(); });

  const staged = await stage(auth);
  assert.equal(staged.status, 201);
  const extracted = await post(app, '/api/assistant/documents/extract', { token: staged.body.token }, auth);
  assert.equal(extracted.status, 200);
  assert.equal(extracted.body.ok, false);
  assert.match(extracted.body.message, /não está configurada/i);
});
