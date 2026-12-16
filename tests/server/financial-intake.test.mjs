import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, post, get, loginAs, bearer, ADMIN } from './setup.mjs';

const { ingestFinancialEmails, listPendingIntake, countPendingIntake } = await import('../../server/financial-intake/intake.service.ts');
const { withTransaction } = await import('../../server/database/connection.ts');
const { categorias_despesa } = await import('../../db/schema.ts');
const { resetConfigCache } = await import('../../server/config/env.ts');
const { createUser } = await import('../../server/users/users.service.ts');

const { app } = await prepare();

function jsonResponse(body) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

/** Mocks the Gmail REST calls the worker makes; the message get echoes the id from the URL. */
function mockGmail(t, { id = 'm1' } = {}) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('oauth2.googleapis.com/token')) return jsonResponse({ access_token: 'tok' });
    if (/\/messages\/[^/?]+\/attachments\//.test(u)) return jsonResponse({ data: Buffer.from('fake-pdf-bytes').toString('base64url') });
    const getMatch = u.match(/\/messages\/([^/?]+)\?format=full/);
    if (getMatch) return jsonResponse({
      id: getMatch[1], threadId: `t-${getMatch[1]}`, internalDate: String(Date.now()),
      payload: { headers: [{ name: 'From', value: 'cobranca@fornecedor.com' }, { name: 'Subject', value: 'Boleto 9001' }],
        parts: [{ filename: 'boleto.pdf', mimeType: 'application/pdf', body: { attachmentId: 'att1', size: 14 } }] },
    });
    if (/\/messages\?/.test(u)) return jsonResponse({ messages: [{ id, threadId: `t-${id}` }] });
    throw new Error(`fetch inesperado no teste: ${u}`);
  };
  t.after(() => { globalThis.fetch = real; });
}

function enableIngest(t) {
  const prev = { ...process.env };
  process.env.GMAIL_OAUTH_CLIENT_ID = 'cid';
  process.env.GMAIL_OAUTH_CLIENT_SECRET = 'secret';
  process.env.GMAIL_OAUTH_REFRESH_TOKEN = 'refresh';
  process.env.GMAIL_SENDER_EMAIL = 'financeiro@empresa.com';
  process.env.GMAIL_INGEST_ENABLED = 'true';
  process.env.GMAIL_INGEST_QUERY = 'label:Financeiro';
  delete process.env.OPENAI_API_KEY;
  resetConfigCache();
  t.after(() => {
    for (const k of ['GMAIL_OAUTH_CLIENT_ID', 'GMAIL_OAUTH_CLIENT_SECRET', 'GMAIL_OAUTH_REFRESH_TOKEN', 'GMAIL_SENDER_EMAIL', 'GMAIL_INGEST_ENABLED', 'GMAIL_INGEST_QUERY', 'OPENAI_API_KEY']) {
      if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k];
    }
    resetConfigCache();
  });
}

test('worker deposita e-mail como pendente e é idempotente por mensagem', async (t) => {
  enableIngest(t);
  mockGmail(t, { id: 'm-dup' });

  const first = await ingestFinancialEmails();
  assert.equal(first.habilitado, true);
  assert.equal(first.novos, 1);

  const pending = await listPendingIntake();
  const row = pending.find((item) => item.assunto === 'Boleto 9001');
  assert.ok(row, 'a entrada deve aparecer na fila');
  assert.equal(row.confianca, null); // sem OPENAI_API_KEY, extração não roda
  assert.ok(await countPendingIntake() >= 1);

  const second = await ingestFinancialEmails();
  assert.equal(second.novos, 0); // mesma mensagem não entra de novo
  assert.ok(second.ignorados >= 1);
});

test('ingestão desligada não lê nada', async (t) => {
  const prevEnabled = process.env.GMAIL_INGEST_ENABLED;
  const realFetch = globalThis.fetch;
  process.env.GMAIL_INGEST_ENABLED = 'false';
  resetConfigCache();
  globalThis.fetch = async () => { throw new Error('não deveria chamar o Gmail quando desligado'); };
  t.after(() => {
    globalThis.fetch = realFetch;
    if (prevEnabled === undefined) delete process.env.GMAIL_INGEST_ENABLED; else process.env.GMAIL_INGEST_ENABLED = prevEnabled;
    resetConfigCache();
  });

  const result = await ingestFinancialEmails();
  assert.equal(result.habilitado, false);
  assert.equal(result.novos, 0);
});

test('revisão humana cadastra a despesa e vincula a entrada; reenvio é bloqueado', async (t) => {
  enableIngest(t);
  mockGmail(t, { id: `m-reg-${Date.now()}` });
  await ingestFinancialEmails();

  const token = await loginAs(app, ADMIN);
  const supplier = await post(app, '/api/fornecedores', { nome: `Fornecedor ${Date.now()}` }, bearer(token));
  assert.equal(supplier.status, 201);
  let categoriaId = '';
  await withTransaction({ system: 'test:seed' }, async (db, audit) => {
    const [cat] = await db.insert(categorias_despesa).values({ codigo: `CAT-${Date.now()}`, nome: `Geral ${Date.now()}`, created_by: audit.created_by, updated_by: audit.updated_by }).returning({ id: categorias_despesa.id });
    categoriaId = cat.id;
  });

  const pending = await listPendingIntake();
  const id = pending[0].id; // mais recente

  const body = { fornecedorId: supplier.body.id, categoriaId, descricao: 'Boleto do fornecedor', valor: '150.00', vencimento: '2026-12-20' };
  const registered = await post(app, `/api/entradas-financeiras/${id}/cadastrar`, body, bearer(token));
  assert.equal(registered.status, 201);
  assert.ok(registered.body.id, 'deve retornar a despesa criada');

  const after = await listPendingIntake();
  assert.ok(!after.some((item) => item.id === id), 'a entrada não deve mais estar pendente');

  const again = await post(app, `/api/entradas-financeiras/${id}/cadastrar`, body, bearer(token));
  assert.equal(again.status, 409);
});

test('descartar remove da fila e bloqueia novo descarte', async (t) => {
  enableIngest(t);
  mockGmail(t, { id: `m-disc-${Date.now()}` });
  await ingestFinancialEmails();
  const token = await loginAs(app, ADMIN);

  const pending = await listPendingIntake();
  const id = pending[0].id;
  const discarded = await post(app, `/api/entradas-financeiras/${id}/descartar`, { motivo: 'Não é boleto.' }, bearer(token));
  assert.equal(discarded.status, 200);

  const again = await post(app, `/api/entradas-financeiras/${id}/descartar`, { motivo: 'De novo.' }, bearer(token));
  assert.equal(again.status, 409);
});

test('quem não pode criar despesa não acessa a fila', async (t) => {
  const creds = { email: `sem-perm-${Date.now()}@teste.com`, senha: 'senha-sem-perm-1234' };
  await createUser({ nome: 'Sem Permissão', email: creds.email, senha: creds.senha, perfilCodigo: 'usuario', status: 'ativo' }, { system: 'test:user' });
  const token = await loginAs(app, creds);
  const res = await get(app, '/api/entradas-financeiras', bearer(token));
  assert.equal(res.status, 403);
});
