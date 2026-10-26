import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, post, get, bearer, loginAs, loginFirstAccess, ADMIN } from './setup.mjs';
import { findUserById } from '../../server/users/users.service.ts';
import { verifyPassword } from '../../server/auth/password.ts';

const { app } = await prepare();
const masterToken = await loginAs(app, ADMIN);
const PROVISORIA = 'provisoria-1234';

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
  const res = await request('POST', '/api/users', token, { nome, email, senha: PROVISORIA, papel, permissoes });
  assert.equal(res.status, 201);
  return { id: res.body.id, body: res.body, creds: { email, senha: PROVISORIA } };
}

const login = (creds) => post(app, '/api/auth/login', { email: creds.email, senha: creds.senha });
const noSecrets = (value) => !/senha_hash|scrypt\$|provisoria-1234/.test(JSON.stringify(value));

test('conta nova entra com a senha provisória, mas só alcança as rotas de sessão', async () => {
  const ana = await createAccount(masterToken, 'Ana Primeiro Acesso', 'usuario', ['carteiras:ler']);
  assert.equal(ana.body.trocaSenhaObrigatoria, true);
  assert.ok(noSecrets(ana.body));

  const first = await login(ana.creds);
  assert.equal(first.status, 200);
  assert.equal(first.body.usuario.trocaSenhaObrigatoria, true);
  const token = first.body.token;
  const me = await get(app, '/api/auth/me', bearer(token));
  assert.equal(me.status, 200);
  assert.equal(me.body.usuario.trocaSenhaObrigatoria, true);
  for (const path of ['/api/carteiras', '/api/users', '/api/permissions']) {
    const blocked = await get(app, path, bearer(token));
    assert.equal(blocked.status, 403, path);
    assert.equal(blocked.body.error.code, 'TROCA_SENHA_OBRIGATORIA');
  }
});

test('a senha pessoal precisa ser forte e diferente da provisória', async () => {
  const bruno = await createAccount(masterToken, 'Bruno Regras');
  const token = (await login(bruno.creds)).body.token;
  for (const novaSenha of ['curta1', 'somenteletras', '1234567890']) {
    assert.equal((await post(app, '/api/auth/password', { novaSenha }, bearer(token))).status, 400, novaSenha);
  }
  assert.equal((await post(app, '/api/auth/password', { novaSenha: PROVISORIA }, bearer(token))).status, 422);
  assert.equal((await post(app, '/api/auth/password', { novaSenha: 'Nova-senha-9', extra: true }, bearer(token))).status, 400);
});

test('cadastrar a senha pessoal libera o sistema e invalida a provisória e as outras sessões', async () => {
  const carla = await createAccount(masterToken, 'Carla Libera', 'usuario', ['carteiras:ler']);
  const firstSession = (await login(carla.creds)).body;
  const otherSession = (await login(carla.creds)).body;

  const changed = await post(app, '/api/auth/password', { novaSenha: 'Carla-pessoal-2026' }, bearer(firstSession.token));
  assert.equal(changed.status, 200);
  assert.equal(changed.body.usuario.trocaSenhaObrigatoria, false);
  assert.ok(noSecrets(changed.body));
  assert.equal((await get(app, '/api/carteiras', bearer(changed.body.token))).status, 200, 'a nova sessão continua sem novo login');

  assert.equal((await get(app, '/api/auth/me', bearer(firstSession.token))).status, 401);
  assert.equal((await get(app, '/api/auth/me', bearer(otherSession.token))).status, 401);
  assert.equal((await post(app, '/api/auth/refresh', { refreshToken: otherSession.refreshToken })).status, 401);
  assert.equal((await login(carla.creds)).status, 401, 'a senha provisória deixou de funcionar');

  const row = await findUserById(carla.id);
  assert.equal(row.troca_senha_obrigatoria, false);
  assert.ok(row.senha_hash.startsWith('scrypt$'));
  assert.equal(await verifyPassword('Carla-pessoal-2026', row.senha_hash), true);
  assert.equal((await login({ email: carla.creds.email, senha: 'Carla-pessoal-2026' })).body.usuario.trocaSenhaObrigatoria, false);
});

test('com senha pessoal, a troca exige a senha atual', async () => {
  const token = await loginAs(app, ADMIN);
  assert.equal((await post(app, '/api/auth/password', { novaSenha: 'Outra-senha-9' }, bearer(token))).status, 422);
  assert.equal((await post(app, '/api/auth/password', { senhaAtual: 'errada', novaSenha: 'Outra-senha-9' }, bearer(token))).status, 422);
});

test('o Master redefine a senha de qualquer conta: sessões caem e a troca volta a ser obrigatória', async () => {
  const gestor = await createAccount(masterToken, 'Gestor Esquecido', 'gestor', ['painel:ler']);
  const gestorToken = await loginFirstAccess(app, gestor.creds);
  const refreshToken = (await login(gestor.creds)).body.refreshToken;

  const reset = await request('POST', `/api/users/${gestor.id}/password-reset`, masterToken, { senha: 'Redefinida-123' });
  assert.equal(reset.status, 200);
  assert.equal(reset.body.trocaSenhaObrigatoria, true);
  assert.ok(noSecrets(reset.body) && !JSON.stringify(reset.body).includes('Redefinida-123'));

  assert.equal((await get(app, '/api/auth/me', bearer(gestorToken))).status, 401);
  assert.equal((await post(app, '/api/auth/refresh', { refreshToken })).status, 401);
  assert.equal((await login(gestor.creds)).status, 401, 'a senha anterior deixou de funcionar');
  const relogin = await login({ email: gestor.creds.email, senha: 'Redefinida-123' });
  assert.equal(relogin.body.usuario.trocaSenhaObrigatoria, true);
  assert.equal((await get(app, '/api/users', bearer(relogin.body.token))).status, 403);
});

test('o gestor redefine só a senha dos usuários que criou', async () => {
  const paula = await createAccount(masterToken, 'Paula Redefine', 'gestor');
  const ricardo = await createAccount(masterToken, 'Ricardo Redefine', 'gestor');
  const paulaToken = await loginFirstAccess(app, paula.creds);
  const ricardoToken = await loginFirstAccess(app, ricardo.creds);
  const daPaula = await createAccount(paulaToken, 'Usuario Da Paula');
  const doRicardo = await createAccount(ricardoToken, 'Usuario Do Ricardo');
  const doMaster = await createAccount(masterToken, 'Usuario Do Master');
  const master = (await get(app, '/api/auth/me', bearer(masterToken))).body.usuario;

  assert.equal((await request('POST', `/api/users/${daPaula.id}/password-reset`, paulaToken, { senha: 'Nova-provisoria-1' })).status, 200);
  for (const alvo of [doRicardo.id, doMaster.id, ricardo.id, paula.id, master.id]) {
    assert.equal((await request('POST', `/api/users/${alvo}/password-reset`, paulaToken, { senha: 'Nova-provisoria-1' })).status, 404, alvo);
  }
  assert.equal((await request('POST', `/api/users/${master.id}/password-reset`, masterToken, { senha: 'Nova-provisoria-1' })).status, 403, 'nem o Master redefine a própria conta por aqui');

  const comumToken = await loginFirstAccess(app, { ...daPaula.creds, senha: 'Nova-provisoria-1' });
  assert.equal((await request('POST', `/api/users/${doMaster.id}/password-reset`, comumToken, { senha: 'Nova-provisoria-1' })).status, 403);
});

test('redefinição recusa solicitações pendentes e senha provisória curta', async () => {
  const registration = await post(app, '/api/auth/register', { nome: 'Pedido Senha', email: 'pedido.senha@teste.com', senha: 'senha-pedido-1234' });
  assert.equal((await request('POST', `/api/users/${registration.body.id}/password-reset`, masterToken, { senha: 'Nova-provisoria-1' })).status, 422);
  const conta = await createAccount(masterToken, 'Senha Curta');
  assert.equal((await request('POST', `/api/users/${conta.id}/password-reset`, masterToken, { senha: 'curta' })).status, 400);
});
