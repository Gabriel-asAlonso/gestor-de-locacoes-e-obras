import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';

import { seed } from '../../db/seed.ts';
import { persistLinkedFile } from '../../server/documents/documents.service.ts';
import { ADMIN, bearer, get, loginAs, post, prepare } from './setup.mjs';

const { app } = await prepare();
await seed();
const admin = bearer(await loginAs(app, ADMIN));
const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0x25, 0x45, 0x4f, 0x46]);

const portfolio = (await post(app, '/api/carteiras', { nome: 'Carteira D16', titularNome: 'Titular', titularDocumento: 'D16-01' }, admin)).body;
const property = (await post(app, '/api/imoveis', { carteiraId: portfolio.id, nome: 'Edifício D16', endereco: 'Rua da Persistência, 16' }, admin)).body;
const unit = (await post(app, '/api/unidades', { imovelId: property.id, nome: 'Sala D16', areaPrivativa: '32.00' }, admin)).body;
const tenant = (await post(app, '/api/locatarios', { tipoPessoa: 'PJ', nome: 'Locatária D16', documento: '12.345.678/0001-90' }, admin)).body;
const contract = (await post(app, '/api/contratos', {
  imovelId: property.id, locatarioId: tenant.id, unidadeIds: [unit.id], inicio: '2026-01-01', terminoPrevisto: '2026-12-31',
  alugueisPorUnidade: [{ unidadeId: unit.id, aluguelMensal: '2200.00' }],
  aluguelMensal: '2200.00', diaVencimento: 10, encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }],
}, admin)).body;
const charge = (await post(app, '/api/cobrancas', {
  contratoId: contract.id, competencia: '2026-05-01', itens: [{ ordem: 1, nome: 'Aluguel', natureza: 'aluguel', vencimento: '2026-05-10', valor: '2200.00' }],
}, admin)).body;
const receipt = (await post(app, '/api/recebimentos', {
  cobrancaId: charge.id, dataRecebimento: '2026-05-11', valor: '200.00', alocacoes: [{ cobrancaItemId: charge.itens[0].id, valor: '200.00' }],
}, admin)).body;
const negotiatedCharge = (await post(app, '/api/cobrancas', {
  contratoId: contract.id, competencia: '2026-06-01', itens: [{ ordem: 1, nome: 'Aluguel', natureza: 'aluguel', vencimento: '2026-06-10', valor: '2200.00' }],
}, admin)).body;
const negotiation = (await post(app, '/api/negociacoes', {
  cobrancaId: negotiatedCharge.id, desconto: '0.00', acrescimo: '0.00', entradaPrevista: '0.00', quantidadeParcelas: 2,
  primeiroVencimento: '2026-07-10', dataAcordo: '2026-06-11', motivo: 'inadimplencia_temporaria',
}, admin)).body;
const category = (await get(app, '/api/categorias-despesa', admin)).body.data[0];
const supplier = (await post(app, '/api/fornecedores', { nome: 'Fornecedor D16' }, admin)).body;
const expense = (await post(app, '/api/despesas', {
  fornecedorId: supplier.id, categoriaId: category.id, descricao: 'Despesa documental', valor: '120.00', vencimento: '2026-06-12',
}, admin)).body;

const resources = [
  ['locatário', `/api/locatarios/${tenant.id}/documentos`],
  ['contrato', `/api/contratos/${contract.id}/documentos`],
  ['cobrança', `/api/cobrancas/${charge.id}/documentos`],
  ['item de cobrança', `/api/cobrancas/${charge.id}/itens/${charge.itens[0].id}/documentos`],
  ['recebimento', `/api/recebimentos/${receipt.id}/documentos`],
  ['negociação', `/api/negociacoes/${negotiation.id}/documentos`],
  ['despesa', `/api/despesas/${expense.id}/documentos`],
];

async function upload(path, name, headers = admin) {
  const body = new FormData();
  body.set('arquivo', new File([PDF_BYTES], name, { type: 'application/pdf' }));
  const response = await app.request(path, { method: 'POST', headers, body });
  return { status: response.status, body: await response.json().catch(() => null) };
}

test('D16: todos os vínculos documentais persistem bytes, listam, baixam e retiram logicamente', async () => {
  for (const [label, path] of resources) {
    const created = await upload(path, `${label}.pdf`);
    assert.equal(created.status, 201, `${label}: ${JSON.stringify(created.body)}`);
    const listed = await get(app, path, admin);
    assert.equal(listed.status, 200, label);
    assert.deepEqual(listed.body.data.map((document) => document.id), [created.body.id], label);
    const download = await app.request(`/api/documentos/${created.body.id}/conteudo`, { headers: admin });
    assert.equal(download.status, 200, label);
    assert.deepEqual(new Uint8Array(await download.arrayBuffer()), PDF_BYTES, label);
    const removed = await app.request(`${path}/${created.body.id}`, { method: 'DELETE', headers: admin });
    assert.equal(removed.status, 204, label);
    assert.deepEqual((await get(app, path, admin)).body.data, [], label);
    assert.equal((await app.request(`/api/documentos/${created.body.id}/conteudo`, { headers: admin })).status, 404, label);
  }
});

test('D16: instrumento contratual substitui a versão ativa e mantém somente a versão nova disponível', async () => {
  const path = `/api/contratos/${contract.id}/documentos`;
  const first = await upload(path, 'instrumento-v1.pdf');
  const second = await upload(path, 'instrumento-v2.pdf');
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.deepEqual((await get(app, path, admin)).body.data.map((document) => document.nome), ['instrumento-v2.pdf']);
  assert.equal((await app.request(`/api/documentos/${first.body.id}/conteudo`, { headers: admin })).status, 404);
});

test('D16: o servidor rejeita conteúdo incompatível antes de criar o vínculo', async () => {
  const path = `/api/despesas/${expense.id}/documentos`;
  const body = new FormData();
  body.set('arquivo', new File(['não é PDF'], 'invalido.pdf', { type: 'application/pdf' }));
  const response = await app.request(path, { method: 'POST', headers: admin, body });
  assert.equal(response.status, 400);
  assert.deepEqual((await get(app, path, admin)).body.data, []);
});

test('D16: limite de 10 MB e falha do vínculo não deixam arquivo disponível ou órfão', async () => {
  const path = `/api/despesas/${expense.id}/documentos`;
  const oversized = new FormData();
  oversized.set('arquivo', new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'grande.pdf', { type: 'application/pdf' }));
  assert.equal((await app.request(path, { method: 'POST', headers: admin, body: oversized })).status, 400);
  assert.deepEqual((await get(app, path, admin)).body.data, []);

  const filesBeforeFailure = await readdir(process.env.UPLOADS_PATH).catch(() => []);
  await assert.rejects(() => persistLinkedFile(
    new File([PDF_BYTES], 'vinculo-falho.pdf', { type: 'application/pdf' }),
    { system: 'test:d16-orphan' },
    async () => { throw new Error('falha de vínculo simulada'); },
  ));
  assert.deepEqual(await readdir(process.env.UPLOADS_PATH).catch(() => []), filesBeforeFailure);
});

test('D16: leitura do recurso pai libera consulta e bloqueia upload e retirada', async () => {
  const credentials = { email: 'leitura-d16@teste.com', senha: 'senha-leitura-1234' };
  const registration = await post(app, '/api/auth/register', { nome: 'Leitura D16', ...credentials });
  const approval = await post(app, `/api/users/${registration.body.id}/approve`, {
    permissoes: ['locatarios:ler', 'contratos:ler', 'cobrancas:ler', 'recebimentos:ler', 'negociacoes:ler', 'despesas:ler'],
  }, admin);
  assert.equal(approval.status, 200, JSON.stringify(approval.body));
  const reader = bearer(await loginAs(app, credentials));

  for (const [label, path] of resources) {
    const created = await upload(path, `permissao-${label}.pdf`);
    assert.equal(created.status, 201, `${label}: ${JSON.stringify(created.body)}`);
    assert.equal((await get(app, path, reader)).status, 200, label);
    assert.equal((await app.request(`/api/documentos/${created.body.id}/conteudo`, { headers: reader })).status, 200, label);
    assert.equal((await upload(path, `bloqueado-${label}.pdf`, reader)).status, 403, label);
    assert.equal((await app.request(`${path}/${created.body.id}`, { method: 'DELETE', headers: reader })).status, 403, label);
  }
});
