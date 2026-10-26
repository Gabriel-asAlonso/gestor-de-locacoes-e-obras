import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, post, get, bearer, loginAs, loginFirstAccess, ADMIN } from './setup.mjs';
import { createUser } from '../../server/users/users.service.ts';

const { app } = await prepare();
const masterToken = await loginAs(app, ADMIN);

async function request(method, path, token, body) {
  const response = await app.request(path, {
    method,
    headers: { ...bearer(token), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function createAccount(token, nome, papel = 'usuario', permissoes = []) {
  const email = `${nome.toLowerCase().replace(/\s+/g, '.')}@teste.com`;
  const res = await request('POST', '/api/users', token, { nome, email, senha: 'senha-inicial-1234', papel, permissoes });
  return { ...res, creds: { email, senha: 'senha-inicial-1234' } };
}

const gestorPaula = await createAccount(masterToken, 'Paula Gestora', 'gestor', ['painel:ler', 'contratos:ler', 'contratos:criar']);
const gestorRicardo = await createAccount(masterToken, 'Ricardo Gestor', 'gestor', ['painel:ler']);
const paulaToken = await loginFirstAccess(app, gestorPaula.creds);
const ricardoToken = await loginFirstAccess(app, gestorRicardo.creds);

test('a conta Master é única em qualquer fluxo', async () => {
  await assert.rejects(
    createUser({ nome: 'Outro Master', email: 'outro.master@teste.com', senha: 'senha-master-1234', papelCodigo: 'master', status: 'ativo' }, { system: 'test:master' }),
    error => error.statusCode === 409,
  );
  assert.equal((await request('POST', '/api/users', masterToken, { nome: 'M', email: 'm@teste.com', senha: 'senha-1234-xyz', papel: 'master' })).status, 400);
  const regular = await createAccount(masterToken, 'Promover Master');
  assert.equal((await request('PATCH', `/api/users/${regular.body.id}`, masterToken, { papel: 'master' })).status, 400);
});

test('somente o Master cria gestores; o gestor recebe a gestão pelo nível', async () => {
  assert.equal(gestorPaula.status, 201);
  assert.equal(gestorPaula.body.perfilCodigo, 'gestor');
  assert.equal(gestorPaula.body.status, 'ativo');
  const session = await get(app, '/api/auth/me', bearer(paulaToken));
  assert.ok(session.body.permissoes.includes('usuarios:criar'));
  assert.ok(session.body.permissoes.includes('contratos:ler'));
  assert.ok(!session.body.permissoes.includes('usuarios:aprovar'), 'solicitações públicas ficam com o Master');
  assert.equal((await createAccount(paulaToken, 'Gestor Indevido', 'gestor')).status, 403);
});

test('cada gestor vê e altera apenas os usuários que criou', async () => {
  const ana = await createAccount(paulaToken, 'Ana Equipe Paula', 'usuario', ['contratos:ler']);
  const diego = await createAccount(ricardoToken, 'Diego Equipe Ricardo');
  const fabio = await createAccount(masterToken, 'Fabio Do Master');
  assert.equal(ana.status, 201);
  assert.equal(ana.body.createdBy, gestorPaula.body.id);

  const paulaList = await get(app, '/api/users', bearer(paulaToken));
  assert.deepEqual(paulaList.body.data.map(user => user.id), [ana.body.id]);
  assert.deepEqual(paulaList.body.data[0].permissoes, ['contratos:ler']);
  const masterList = await get(app, '/api/users', bearer(masterToken));
  assert.ok([ana.body.id, diego.body.id, fabio.body.id, gestorPaula.body.id].every(id => masterList.body.data.some(user => user.id === id)));

  for (const foreign of [diego.body.id, fabio.body.id, gestorRicardo.body.id, gestorPaula.body.id]) {
    assert.equal((await get(app, `/api/users/${foreign}`, bearer(paulaToken))).status, 404);
    assert.equal((await get(app, `/api/users/${foreign}/permissions`, bearer(paulaToken))).status, 404);
    assert.equal((await request('PUT', `/api/users/${foreign}/permissions`, paulaToken, { permissoes: [] })).status, 404);
    assert.equal((await request('PATCH', `/api/users/${foreign}`, paulaToken, { nome: 'Invasão' })).status, 404);
    assert.equal((await request('POST', `/api/users/${foreign}/deactivate`, paulaToken)).status, 404);
  }
  const masterRow = masterList.body.data.find(user => user.perfilCodigo === 'master');
  assert.equal((await get(app, `/api/users/${masterRow.id}`, bearer(paulaToken))).status, 404);

  assert.equal((await request('PATCH', `/api/users/${ana.body.id}`, paulaToken, { nome: 'Ana Souza' })).status, 200);
  assert.equal((await request('POST', `/api/users/${ana.body.id}/deactivate`, paulaToken)).status, 200);
  assert.equal((await request('POST', `/api/users/${ana.body.id}/activate`, paulaToken)).status, 200);
});

test('o gestor só concede acessos que possui e não altera níveis', async () => {
  const bruno = await createAccount(paulaToken, 'Bruno Equipe Paula');
  assert.equal((await request('PUT', `/api/users/${bruno.body.id}/permissions`, paulaToken, { permissoes: ['imoveis:ler'] })).status, 403);
  assert.equal((await createAccount(paulaToken, 'Carla Equipe Paula', 'usuario', ['despesas:ler'])).status, 403);
  const granted = await request('PUT', `/api/users/${bruno.body.id}/permissions`, paulaToken, { permissoes: ['contratos:ler', 'contratos:criar'] });
  assert.equal(granted.status, 200);
  assert.equal((await request('PATCH', `/api/users/${bruno.body.id}`, paulaToken, { papel: 'gestor' })).status, 403);
  assert.equal((await request('PATCH', `/api/users/${gestorPaula.body.id}`, paulaToken, { nome: 'Paula' })).status, 404);
  assert.equal((await request('PUT', `/api/users/${gestorPaula.body.id}/permissions`, paulaToken, { permissoes: ['imoveis:ler'] })).status, 404);
});

test('gestão de contas nunca é concedida a um usuário comum', async () => {
  const comum = await createAccount(masterToken, 'Usuario Comum', 'usuario', ['painel:ler']);
  for (const code of ['usuarios:ler', 'permissoes:editar']) {
    assert.equal((await request('PUT', `/api/users/${comum.body.id}/permissions`, masterToken, { permissoes: [code] })).status, 400);
  }
  const comumToken = await loginFirstAccess(app, comum.creds);
  assert.equal((await get(app, '/api/users', bearer(comumToken))).status, 403);
  assert.equal((await get(app, '/api/permissions', bearer(comumToken))).status, 403);
  assert.equal((await createAccount(comumToken, 'Criado Por Comum')).status, 403);
  const catalog = await get(app, '/api/permissions', bearer(masterToken));
  assert.ok(!catalog.body.data.includes('usuarios:ler'));
});

test('solicitações públicas ficam com o Master', async () => {
  const registration = await post(app, '/api/auth/register', { nome: 'Pedido Publico', email: 'pedido@teste.com', senha: 'senha-pedido-1234' });
  assert.ok(!(await get(app, '/api/users', bearer(paulaToken))).body.data.some(user => user.id === registration.body.id));
  assert.equal((await request('POST', `/api/users/${registration.body.id}/approve`, paulaToken, { permissoes: [] })).status, 403);
  assert.equal((await request('POST', `/api/users/${registration.body.id}/approve`, masterToken, { permissoes: ['painel:ler'] })).status, 200);
});

test('o Master promove e rebaixa níveis; reativar preserva o nível', async () => {
  const elisa = await createAccount(ricardoToken, 'Elisa Equipe Ricardo');
  const promoted = await request('PATCH', `/api/users/${elisa.body.id}`, masterToken, { papel: 'gestor' });
  assert.equal(promoted.status, 200);
  assert.equal(promoted.body.perfilCodigo, 'gestor');
  assert.equal((await get(app, `/api/users/${elisa.body.id}`, bearer(ricardoToken))).status, 404, 'um gestor deixa de gerir quem virou gestor');

  assert.equal((await request('POST', `/api/users/${elisa.body.id}/deactivate`, masterToken)).status, 200);
  const reactivated = await request('POST', `/api/users/${elisa.body.id}/activate`, masterToken);
  assert.equal(reactivated.body.perfilCodigo, 'gestor');
  assert.equal((await request('PATCH', `/api/users/${elisa.body.id}`, masterToken, { papel: 'usuario' })).body.perfilCodigo, 'usuario');
});

test('ninguém altera a própria conta nem a conta Master', async () => {
  const me = await get(app, '/api/auth/me', bearer(masterToken));
  assert.equal((await request('PATCH', `/api/users/${me.body.usuario.id}`, masterToken, { nome: 'Novo nome' })).status, 403);
  assert.equal((await request('PUT', `/api/users/${me.body.usuario.id}/permissions`, masterToken, { permissoes: [] })).status, 403);
});
