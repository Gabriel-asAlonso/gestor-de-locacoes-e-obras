import assert from 'node:assert/strict';
import test from 'node:test';

import { ADMIN, bearer, get, loginAs, post, prepare } from './setup.mjs';

const { app } = await prepare();
const adminToken = await loginAs(app, ADMIN);
const admin = bearer(adminToken);
const portfolio = (await post(app, '/api/carteiras', {
  nome: 'Carteira documental', titularNome: 'Titular', titularDocumento: 'DOC-22',
}, admin)).body;
const property = (await post(app, '/api/imoveis', {
  carteiraId: portfolio.id, nome: 'Edifício documental', endereco: 'Rua dos Arquivos, 22',
}, admin)).body;
const unit = (await post(app, '/api/unidades', {
  imovelId: property.id, nome: 'Sala documental', areaPrivativa: '42.00',
}, admin)).body;
const documentsPath = `/api/imoveis/${property.id}/documentos`;
const unitDocumentsPath = `/api/unidades/${unit.id}/documentos`;

const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0x25, 0x45, 0x4f, 0x46]);

async function upload(file, topic = 'property-documentation', headers = admin) {
  const body = new FormData();
  body.set('topico', topic);
  body.set('arquivo', file);
  const response = await app.request(documentsPath, { method: 'POST', headers, body });
  return { status: response.status, body: await response.json().catch(() => null), response };
}

async function createAuthorizedUser(suffix, permissions) {
  const credentials = { email: `documentos-${suffix}@teste.com`, senha: 'senha-usuario-1234' };
  const registration = await post(app, '/api/auth/register', { nome: `Usuário ${suffix}`, ...credentials });
  const approval = await post(app, `/api/users/${registration.body.id}/approve`, { permissoes: permissions }, admin);
  assert.equal(approval.status, 200, JSON.stringify(approval.body));
  return bearer(await loginAs(app, credentials));
}

let uploadedId;

test('imóvel: upload persiste bytes, metadados e tópico após nova consulta', async () => {
  const uploaded = await upload(new File([PDF_BYTES], 'matrícula.pdf', { type: 'application/pdf' }));
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body));
  uploadedId = uploaded.body.id;
  assert.equal(uploaded.body.nome, 'matrícula.pdf');
  assert.equal(uploaded.body.topico, 'property-documentation');
  assert.equal(uploaded.body.tamanho, PDF_BYTES.length);

  const listed = await get(app, documentsPath, admin);
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.body.data.map((document) => document.id), [uploadedId]);

  const download = await app.request(`/api/documentos/${uploadedId}/conteudo`, { headers: admin });
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'application/pdf');
  assert.equal(download.headers.get('content-disposition'), 'attachment; filename="matricula.pdf"; filename*=UTF-8\'\'matr%C3%ADcula.pdf');
  assert.equal(download.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(new Uint8Array(await download.arrayBuffer()), PDF_BYTES);
});

test('imóvel: servidor rejeita tópico, MIME e assinatura incompatíveis sem criar registros', async () => {
  assert.equal((await upload(new File([PDF_BYTES], 'matricula.pdf', { type: 'image/png' }))).status, 400);
  assert.equal((await upload(new File(['não é pdf'], 'falso.pdf', { type: 'application/pdf' }))).status, 400);
  assert.equal((await upload(new File([PDF_BYTES], 'topico.pdf', { type: 'application/pdf' }), 'topico-inexistente')).status, 400);
  const listed = await get(app, documentsPath, admin);
  assert.deepEqual(listed.body.data.map((document) => document.id), [uploadedId]);
});

test('imóvel: acesso documental é herdado do pai e escrita exige imoveis:editar', async () => {
  const reader = await createAuthorizedUser('leitor', ['imoveis:ler']);
  const documentsOnly = await createAuthorizedUser('isolado', ['documentos:ler', 'documentos:gerir']);

  assert.equal((await get(app, documentsPath, reader)).status, 200);
  assert.equal((await app.request(`/api/documentos/${uploadedId}/conteudo`, { headers: reader })).status, 200);
  assert.equal((await upload(new File([PDF_BYTES], 'sem-escrita.pdf', { type: 'application/pdf' }), 'property-documentation', reader)).status, 403);
  assert.equal((await app.request(`${documentsPath}/${uploadedId}`, { method: 'DELETE', headers: reader })).status, 403);

  assert.equal((await get(app, documentsPath, documentsOnly)).status, 403);
  assert.equal((await app.request(`/api/documentos/${uploadedId}/conteudo`, { headers: documentsOnly })).status, 403);
  assert.equal((await get(app, documentsPath)).status, 401);
});

test('imóvel: retirada é lógica, some da listagem e bloqueia o download', async () => {
  const removed = await app.request(`${documentsPath}/${uploadedId}`, { method: 'DELETE', headers: admin });
  assert.equal(removed.status, 204, await removed.text());
  assert.deepEqual((await get(app, documentsPath, admin)).body.data, []);
  assert.equal((await app.request(`/api/documentos/${uploadedId}/conteudo`, { headers: admin })).status, 404);
});

test('unidade: anexa múltiplos documentos, aplica permissão do pai e retira logicamente', async () => {
  const uploadUnit = async (name, headers = admin) => {
    const body = new FormData(); body.set('arquivo', new File([PDF_BYTES], name, { type: 'application/pdf' }));
    const response = await app.request(unitDocumentsPath, { method: 'POST', headers, body });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const first = await uploadUnit('vistoria.pdf');
  const second = await uploadUnit('planta.pdf');
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal(second.status, 201, JSON.stringify(second.body));
  assert.equal(first.body.papel, 'anexo');
  assert.deepEqual((await get(app, unitDocumentsPath, admin)).body.data.map((document) => document.nome), ['vistoria.pdf', 'planta.pdf']);

  const reader = await createAuthorizedUser('unidade', ['unidades:ler']);
  assert.equal((await get(app, unitDocumentsPath, reader)).status, 200);
  assert.equal((await app.request(`/api/documentos/${first.body.id}/conteudo`, { headers: reader })).status, 200);
  assert.equal((await uploadUnit('bloqueado.pdf', reader)).status, 403);

  const removed = await app.request(`${unitDocumentsPath}/${first.body.id}`, { method: 'DELETE', headers: admin });
  assert.equal(removed.status, 204);
  assert.deepEqual((await get(app, unitDocumentsPath, admin)).body.data.map((document) => document.id), [second.body.id]);
  assert.equal((await app.request(`/api/documentos/${first.body.id}/conteudo`, { headers: admin })).status, 404);
});
