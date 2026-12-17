import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, post, get, loginAs, bearer, ADMIN } from './setup.mjs';

const { createUser } = await import('../../server/users/users.service.ts');

const { app } = await prepare();

let counter = 0;
async function makeMember(nome) {
  counter += 1;
  const creds = { email: `membro${counter}-${Date.now()}@teste.com`, senha: `senha-membro-${counter}-1234` };
  await createUser({ nome, email: creds.email, senha: creds.senha, perfilCodigo: 'usuario', status: 'ativo' }, { system: 'test:membro' });
  return creds;
}

test('o Master responde e a pessoa vê a resposta em /mine', async () => {
  const member = await makeMember('Equipe Um');
  const masterToken = await loginAs(app, ADMIN);
  const memberToken = await loginAs(app, member);

  const created = await post(app, '/api/assistant/escalations',
    { screen: 'Contratos', question: 'Como registro um reajuste?' }, bearer(memberToken));
  assert.equal(created.status, 201);
  const id = created.body.id;
  assert.ok(id);

  const mineBefore = await get(app, '/api/assistant/escalations/mine', bearer(memberToken));
  assert.equal(mineBefore.status, 200);
  const rowBefore = mineBefore.body.data.find((item) => item.id === id);
  assert.ok(rowBefore, 'a pessoa deve ver o próprio pedido');
  assert.equal(rowBefore.answer, null);
  assert.equal(rowBefore.status, 'nova');

  const replied = await post(app, `/api/assistant/escalations/${id}/reply`,
    { resposta: 'Use a tela de Contratos e edite o aluguel mensal.' }, bearer(masterToken));
  assert.equal(replied.status, 200);
  assert.equal(replied.body.answer, 'Use a tela de Contratos e edite o aluguel mensal.');
  assert.equal(replied.body.status, 'resolvida');
  assert.ok(replied.body.resolvedAt);

  const mineAfter = await get(app, '/api/assistant/escalations/mine', bearer(memberToken));
  const rowAfter = mineAfter.body.data.find((item) => item.id === id);
  assert.equal(rowAfter.answer, 'Use a tela de Contratos e edite o aluguel mensal.');
  assert.equal(rowAfter.status, 'resolvida');
});

test('resposta vazia é rejeitada e um pedido resolvido não aceita nova resposta', async () => {
  const member = await makeMember('Equipe Dois');
  const masterToken = await loginAs(app, ADMIN);
  const memberToken = await loginAs(app, member);

  const created = await post(app, '/api/assistant/escalations',
    { screen: 'Imóveis', question: 'Posso cadastrar várias unidades?' }, bearer(memberToken));
  const id = created.body.id;

  const empty = await post(app, `/api/assistant/escalations/${id}/reply`, { resposta: '   ' }, bearer(masterToken));
  assert.equal(empty.status, 400);

  const first = await post(app, `/api/assistant/escalations/${id}/reply`, { resposta: 'Sim, pela importação em lote.' }, bearer(masterToken));
  assert.equal(first.status, 200);

  const again = await post(app, `/api/assistant/escalations/${id}/reply`, { resposta: 'Outra resposta.' }, bearer(masterToken));
  assert.equal(again.status, 409);
});

test('quem não é Master não pode responder nem ver os pedidos de outra pessoa', async () => {
  const author = await makeMember('Autora');
  const other = await makeMember('Outra');
  const masterToken = await loginAs(app, ADMIN);
  const authorToken = await loginAs(app, author);
  const otherToken = await loginAs(app, other);

  const created = await post(app, '/api/assistant/escalations',
    { screen: 'Cobranças', question: 'Como emito a segunda via?' }, bearer(authorToken));
  const id = created.body.id;

  const forbidden = await post(app, `/api/assistant/escalations/${id}/reply`, { resposta: 'Resposta indevida.' }, bearer(otherToken));
  assert.equal(forbidden.status, 403);

  // A listagem /mine só mostra os próprios pedidos: a outra pessoa não vê o pedido da autora.
  const otherMine = await get(app, '/api/assistant/escalations/mine', bearer(otherToken));
  assert.equal(otherMine.status, 200);
  assert.ok(!otherMine.body.data.some((item) => item.id === id), 'não deve vazar pedidos de outra pessoa');

  // O Master responde normalmente.
  const replied = await post(app, `/api/assistant/escalations/${id}/reply`, { resposta: 'Pela tela de Cobranças.' }, bearer(masterToken));
  assert.equal(replied.status, 200);
});
