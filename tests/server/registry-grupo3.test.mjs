import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, post, patch, get, bearer, loginAs, ADMIN } from './setup.mjs';

const { app } = await prepare();
const token = await loginAs(app, ADMIN);
const auth = bearer(token);

const carteira = (await post(app, '/api/carteiras', { nome: 'Carteira G3', titularNome: 'T', titularDocumento: '10' }, auth)).body;
const imovel = (await post(app, '/api/imoveis', { carteiraId: carteira.id, nome: 'Ed G3', endereco: 'Rua G3' }, auth)).body;
const imovel2 = (await post(app, '/api/imoveis', { carteiraId: carteira.id, nome: 'Ed G3 B', endereco: 'Rua G3 B' }, auth)).body;
const unit1 = (await post(app, '/api/unidades', { imovelId: imovel.id, nome: 'Sala 101', areaPrivativa: '40.00' }, auth)).body;
const unit2 = (await post(app, '/api/unidades', { imovelId: imovel.id, nome: 'Sala 102', areaPrivativa: '35.00' }, auth)).body;
const unitOther = (await post(app, '/api/unidades', { imovelId: imovel2.id, nome: 'Sala X', areaPrivativa: '20.00' }, auth)).body;

const agencyCreate = await post(app, '/api/imobiliarias', { razaoSocial: 'Central Imóveis Ltda', nomeFantasia: 'Central', documento: '11.444.777/0001-61', creci: 'CRECI-1', contatoNome: 'Ana', telefone: '(31) 3000-0000', email: 'a@central.com', observacoes: 'Atendimento em horário comercial.' }, auth);
const agencyDup = await post(app, '/api/imobiliarias', { razaoSocial: 'Outra', documento: '11.444.777/0001-61', creci: 'CRECI-2', contatoNome: 'B' }, auth);
const agency = agencyCreate.body;
const tenant = (await post(app, '/api/locatarios', { tipoPessoa: 'PJ', nome: 'Loja Sol Ltda', documento: '33.333.333/0001-33', imobiliariaId: agency.id }, auth)).body;
const unitList = (await get(app, `/api/unidades?imovelId=${imovel.id}`, auth)).body.data;

const contractBody = {
  imovelId: imovel.id, locatarioId: tenant.id, unidadeIds: unitList.map((u) => u.id),
  alugueisPorUnidade: [{ unidadeId: unit1.id, aluguelMensal: '1600.00' }, { unidadeId: unit2.id, aluguelMensal: '1600.00' }],
  inicio: '2026-02-01', terminoPrevisto: '2027-01-31', aluguelMensal: '3200.00', diaVencimento: 10,
  indiceReajuste: 'IPCA', mesReajuste: 2, formaPagamentoPrevista: 'boleto', formaPagamentoTexto: 'Débito automático',
  finalidade: 'Comercial', multaAtrasoPercentual: '2.00', jurosMensalPercentual: '1.00', garantiaTipo: 'Fiador', garantiaDetalhe: 'João',
  encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }, { nome: 'Condomínio', natureza: 'encargo', valorBase: '450.00' }],
};

test('imobiliária: cria (201) com código gerado', () => {
  assert.equal(agencyCreate.status, 201);
  assert.match(agencyCreate.body.codigo, /^IMB-\d+$/);
  assert.equal(agencyCreate.body.razaoSocial, 'Central Imóveis Ltda');
  assert.equal(agencyCreate.body.observacoes, 'Atendimento em horário comercial.');
});

test('imobiliária: documento duplicado devolve 409', () => {
  assert.equal(agencyDup.status, 409);
});

test('contrato: cria (201) com unidades, encargos e campos preservados', async () => {
  const res = await post(app, '/api/contratos', contractBody, auth);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.match(res.body.codigo, /^CTR-\d+$/);
  assert.equal(res.body.estado, 'ativo');
  assert.equal(res.body.aluguelMensal, '3200.00');
  assert.equal(res.body.imovelNome, 'Ed G3');
  assert.equal(res.body.locatarioNome, 'Loja Sol Ltda');
  assert.equal(res.body.unidades.length, 2);
  assert.equal(res.body.encargos.length, 2);
  assert.equal(res.body.multaAtrasoPercentual, '2.00');
  assert.equal(res.body.formaPagamentoTexto, 'Débito automático');
  const aluguel = res.body.encargos.find((e) => e.natureza === 'aluguel');
  assert.equal(aluguel.valorBase, null);
});

test('contrato: unidade de outro imóvel devolve 422', async () => {
  const res = await post(app, '/api/contratos', { ...contractBody, unidadeIds: [unitOther.id], alugueisPorUnidade: [{ unidadeId: unitOther.id, aluguelMensal: '3200.00' }] }, auth);
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'REGRA_NEGOCIO');
});

test('contrato: sem unidades devolve 400', async () => {
  const res = await post(app, '/api/contratos', { ...contractBody, unidadeIds: [] }, auth);
  assert.equal(res.status, 400);
});

test('contrato: lista e filtra por locatário (persistência)', async () => {
  const res = await get(app, `/api/contratos?locatarioId=${tenant.id}`, auth);
  assert.equal(res.status, 200);
  assert.ok(res.body.data.some((c) => c.locatarioNome === 'Loja Sol Ltda' && c.unidades.length === 2));
});

test('contrato: sem autenticação devolve 401', async () => {
  const res = await get(app, '/api/contratos');
  assert.equal(res.status, 401);
});

test('contrato: edita condições (vigência, aluguel, garantia, multa, documento) sem tocar vínculos', async () => {
  const contract = (await post(app, '/api/contratos', { ...contractBody, garantiaTipo: null, garantiaDetalhe: null, multaAtrasoPercentual: null }, auth)).body;
  const res = await patch(app, `/api/contratos/${contract.id}`, {
    inicio: '2026-03-01', terminoPrevisto: '2029-02-28', aluguelMensal: '3500.50', diaVencimento: 5, garantiaTipo: 'Caução', garantiaDetalhe: '3 aluguéis',
    alugueisPorUnidade: [{ unidadeId: unit1.id, aluguelMensal: '1750.25' }, { unidadeId: unit2.id, aluguelMensal: '1750.25' }],
    multaAtrasoPercentual: '10.00', nomeDocumento: 'contrato-assinado.pdf', mesReajuste: 3,
  }, auth);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.inicio, '2026-03-01');
  assert.equal(res.body.terminoPrevisto, '2029-02-28');
  assert.equal(res.body.aluguelMensal, '3500.50');
  assert.equal(res.body.diaVencimento, 5);
  assert.equal(res.body.garantiaTipo, 'Caução');
  assert.equal(res.body.multaAtrasoPercentual, '10.00');
  assert.equal(res.body.nomeDocumento, 'contrato-assinado.pdf');
  assert.equal(res.body.indiceReajuste, 'IPCA', 'campos não enviados ficam como estavam');
  assert.equal(res.body.unidades.length, 2);
  assert.equal(res.body.encargos.length, 2);
  const cleared = await patch(app, `/api/contratos/${contract.id}`, { observacoes: null }, auth);
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.observacoes, null);
});

test('contrato: edição recusa vínculos, período invertido, aluguel zerado e corpo vazio', async () => {
  const contract = (await post(app, '/api/contratos', contractBody, auth)).body;
  assert.equal((await patch(app, `/api/contratos/${contract.id}`, { unidadeIds: [unitOther.id] }, auth)).status, 400);
  assert.equal((await patch(app, `/api/contratos/${contract.id}`, { locatarioId: tenant.id }, auth)).status, 400);
  assert.equal((await patch(app, `/api/contratos/${contract.id}`, { aluguelMensal: '0.00' }, auth)).status, 400);
  assert.equal((await patch(app, `/api/contratos/${contract.id}`, {}, auth)).status, 400);
  const inverted = await patch(app, `/api/contratos/${contract.id}`, { terminoPrevisto: '2025-12-31' }, auth);
  assert.equal(inverted.status, 422);
  assert.equal(inverted.body.error.code, 'REGRA_NEGOCIO');
  assert.equal((await patch(app, '/api/contratos/00000000-0000-4000-8000-000000000000', { diaVencimento: 3 }, auth)).status, 404);
});

test('contrato: com cobrança emitida, a vigência precisa continuar cobrindo a competência', async () => {
  const contract = (await post(app, '/api/contratos', contractBody, auth)).body;
  const charge = await post(app, '/api/cobrancas', { contratoId: contract.id, competencia: '2026-04-01', itens: [{ ordem: 1, nome: 'Aluguel', natureza: 'aluguel', vencimento: '2026-04-10', valor: '3200.00' }] }, auth);
  assert.equal(charge.status, 201, JSON.stringify(charge.body));
  const late = await patch(app, `/api/contratos/${contract.id}`, { inicio: '2026-05-01' }, auth);
  assert.equal(late.status, 422);
  assert.match(late.body.error.message, /04\/2026/);
  const early = await patch(app, `/api/contratos/${contract.id}`, { terminoPrevisto: '2026-03-31' }, auth);
  assert.equal(early.status, 422);
  const sameMonth = await patch(app, `/api/contratos/${contract.id}`, { inicio: '2026-04-15', aluguelMensal: '3300.00',
    alugueisPorUnidade: [{ unidadeId: unit1.id, aluguelMensal: '1650.00' }, { unidadeId: unit2.id, aluguelMensal: '1650.00' }] }, auth);
  assert.equal(sameMonth.status, 200, JSON.stringify(sameMonth.body));
  const chargeAfter = await get(app, `/api/cobrancas/${charge.body.id}`, auth);
  assert.equal(chargeAfter.body.total, '3200.00', 'cobrança emitida mantém o próprio valor');
});

test('contrato: editar exige a permissão contratos:editar', async () => {
  const contract = (await post(app, '/api/contratos', contractBody, auth)).body;
  const registration = await post(app, '/api/auth/register', { nome: 'Leitor de contratos', email: 'leitor-contratos@teste.com', senha: 'senha-usuario-1234' });
  await app.request(`/api/users/${registration.body.id}/approve`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ permissoes: ['contratos:ler'] }) });
  const reader = bearer((await post(app, '/api/auth/login', { email: 'leitor-contratos@teste.com', senha: 'senha-usuario-1234' })).body.token);
  assert.equal((await get(app, `/api/contratos/${contract.id}`, reader)).status, 200);
  assert.equal((await patch(app, `/api/contratos/${contract.id}`, { diaVencimento: 3 }, reader)).status, 403);
  assert.equal((await patch(app, `/api/contratos/${contract.id}`, { diaVencimento: 3 })).status, 401);
});
