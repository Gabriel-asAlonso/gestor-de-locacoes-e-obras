import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { prepare, post, get, bearer, loginAs, ADMIN } from '../server/setup.mjs';

mkdirSync('.tmp', { recursive: true });
const bundle = resolve('.tmp', `work-payments-${randomUUID()}.mjs`);
await build({ stdin: { contents: `export {registryService, PartialWorkUploadError} from './app/services/registry.service'; export {apiClient} from './app/services/auth.service'; export * from './app/work-payments-model';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: bundle });
const { registryService: registry, apiClient, PartialWorkUploadError, filterWorkPayments, groupWorkSuppliers } = await import(pathToFileURL(bundle).href);
const { app } = await prepare();
const originalFetch = globalThis.fetch;
globalThis.fetch = (url, options) => app.request(url, options);
after(() => { globalThis.fetch = originalFetch; unlinkSync(bundle); });
await apiClient.login(ADMIN.email, ADMIN.senha);
const auth = bearer(await loginAs(app, ADMIN));
const carteira = (await post(app, '/api/carteiras', { nome: 'Obras UX', titularNome: 'T', titularDocumento: '10' }, auth)).body;
const imovel = (await post(app, '/api/imoveis', { carteiraId: carteira.id, nome: 'Imóvel UX', endereco: 'Rua UX' }, auth)).body;
const prof = (await post(app, '/api/profissionais', { nome: 'Responsável UX' }, auth)).body;
const makeWork = async title => (await post(app, '/api/obras', { titulo: title, imovelId: imovel.id, responsavelProfissionalId: prof.id, descricao: 'Escopo', inicioPrevisto: '2026-01-01', terminoPrevisto: '2027-12-31', orcamento: '10000.00' }, auth)).body;
const work = await makeWork('Obra UX');
const otherWork = await makeWork('Outra obra UX');
const supplier = await registry.createSupplier('Fornecedor Único UX', '(11) 99911-1122');
const create = async (description, amount = 100) => {
  const rows = await registry.createWorkContract(work.id, { supplierId: supplier.databaseId, supplyType: 'Serviço', description, contractedAmount: amount, contractDateIso: '2026-11-01', dueDateIso: '2026-11-30', documentNumber: '001/ABC', documentType: 'NF', expenseKind: 'tributo' });
  return rows.find(row => row.description === description);
};
const filters = extra => ({ query: '', month: '', status: 'all', supplier: '', kind: '', origin: '', ...extra });

test('NF, classificação e referências de pagamentos parciais persistem individualmente', async () => {
  const row = await create('Dois pagamentos');
  await registry.payWorkContract(work.id, row.databaseId, { amount: 30.01, dateIso: '2026-11-10', reference: 'RC 0001', origin: 'Caixa A' });
  await registry.payWorkContract(work.id, row.databaseId, { amount: 20.02, dateIso: '2026-11-11', reference: 'RC 0002', origin: 'Caixa B' });
  const saved = (await registry.listWorkContracts(work.id)).find(item => item.id === row.id);
  assert.equal(saved.documentNumber, '001/ABC');
  assert.equal(saved.expenseKind, 'tributo');
  assert.equal(saved.paidAmount, 50.03);
  assert.deepEqual(saved.payments.map(p => [p.reference, p.origin]), [['RC 0001', 'Caixa A'], ['RC 0002', 'Caixa B']]);
  assert.equal(filterWorkPayments([saved], filters({ query: 'rc 0001' })).length, 1);
  assert.equal(filterWorkPayments([saved], filters({ origin: 'Caixa A', status: 'pending' })).length, 1);
  assert.equal(filterWorkPayments([saved], filters({ month: '2026-12' })).length, 0);
  assert.equal(filterWorkPayments([saved], filters({ kind: 'Material' })).length, 0);
});

test('agrupamento por fornecedor preserva centavos e não confunde contratações distintas', () => {
  const base = { supplierDatabaseId: 's', name: 'Fornecedor', dueDateIso: '2026-11-30', payments: [], supplyType: 'Serviço', description: '', status: 'Pendente' };
  const rows = [{ ...base, id: 'a', contractedAmount: 0.1, paidAmount: 0 }, { ...base, id: 'b', contractedAmount: 0.2, paidAmount: 0.1 }, { ...base, id: 'c', supplierDatabaseId: 'outro', contractedAmount: 1, paidAmount: 0 }];
  const group = groupWorkSuppliers(rows).find(group => group.key === 's');
  assert.deepEqual([group.count, group.contractedCents, group.paidCents, group.pendingCents], [2, 30, 10, 20]);
  assert.equal(groupWorkSuppliers(rows).length, 2);
});

test('caixa reúne saídas e estornos sem duplicar a entrada nem alterar o saldo', async () => {
  const row = await create('Saída e estorno', 200);
  const before = await registry.getWorkFinance(work.id);
  const paid = await registry.payWorkContract(work.id, row.databaseId, { amount: 50, dateIso: '2026-11-12', reference: 'RC EST', origin: 'Caixa EST' });
  const payment = paid.find(item => item.id === row.id).payments[0];
  const finance = await registry.getWorkFinance(work.id);
  assert.equal(finance.availableCash, before.availableCash - 50);
  assert.equal(finance.entries.find(entry => entry.databaseId === payment.id).amount, -50);
  const reversed = await registry.reverseWorkContractPayment(work.id, row.databaseId, payment.id, 'Conferência do lançamento');
  const reloaded = reversed.find(item => item.id === row.id);
  assert.equal(reloaded.paidAmount, 0);
  assert.ok(reloaded.paymentHistory.find(p => p.id === payment.id).reversed);
  assert.equal(filterWorkPayments([reloaded], filters({ origin: 'Caixa EST' })).length, 0);
  const after = await registry.getWorkFinance(work.id);
  assert.equal(after.availableCash, before.availableCash);
  assert.equal(Math.round(after.entries.reduce((total, entry) => total + entry.amount, 0) * 100), Math.round(after.availableCash * 100));
});

test('comprovantes preservam bytes e vínculo ao pagamento e recusam outra obra', async () => {
  const row = await create('Comprovante');
  const rows = await registry.payWorkContract(work.id, row.databaseId, { amount: 10, dateIso: '2026-11-13', proof: new File(['%PDF-1.7 prova'], 'comprovante.pdf', { type: 'application/pdf' }) });
  const payment = rows.find(item => item.id === row.id).payments[0];
  const documents = await registry.listWorkDocuments(work.id, row.databaseId, payment.id);
  assert.equal(documents[0].name, 'comprovante.pdf');
  const response = await app.request(`/api/documentos/${documents[0].id}/conteudo`, { headers: auth });
  assert.equal(await response.text(), '%PDF-1.7 prova');
  assert.equal((await get(app, `/api/obras/${otherWork.id}/contratacoes/${row.databaseId}/pagamentos/${payment.id}/documentos`, auth)).status, 404);
  assert.equal((await get(app, `/api/obras/${work.id}/contratacoes/${row.databaseId}/documentos`)).status, 401);
});

test('consulta de obra permite ler comprovante da obra sem autorizar escrita ou documento financeiro alheio', async () => {
  const row = await create('Permissão de comprovante');
  const rows = await registry.payWorkContract(work.id, row.databaseId, { amount: 10, dateIso: '2026-11-13', proof: new File(['%PDF-1.7 restrito'], 'restrito.pdf', { type: 'application/pdf' }) });
  const payment = rows.find(item => item.id === row.id).payments[0];
  const documents = await registry.listWorkDocuments(work.id, row.databaseId, payment.id);
  const creds = { email: 'consulta-obras@teste.com', senha: 'consulta-obras-1234' };
  const registration = await post(app, '/api/auth/register', { nome: 'Consulta Obras', ...creds });
  assert.equal((await post(app, `/api/users/${registration.body.id}/approve`, { permissoes: ['obras:ler'] }, auth)).status, 200);
  const reader = bearer(await loginAs(app, creds));
  assert.equal((await app.request(`/api/documentos/${documents[0].id}/conteudo`, { headers: reader })).status, 200);
  assert.equal((await post(app, `/api/obras/${work.id}/contratacoes/${row.databaseId}/pagamentos`, { valor: '1.00', dataPagamento: '2026-11-14' }, reader)).status, 403);
  assert.equal((await get(app, '/api/despesas', reader)).status, 403);
  const form = new FormData(); form.append('arquivo', new File(['%PDF'], 'prova.pdf', { type: 'application/pdf' }));
  assert.equal((await app.request(`/api/obras/${work.id}/contratacoes/${row.databaseId}/pagamentos/${payment.id}/documentos`, { method: 'POST', headers: reader, body: form })).status, 403);
});

test('falha de comprovante retorna pagamento salvo e permite anexar novamente sem nova baixa', async () => {
  const row = await create('Upload interrompido');
  const appFetch = globalThis.fetch;
  globalThis.fetch = (url, options) => String(url).endsWith('/documentos') && options?.method === 'POST' ? Promise.resolve(new Response(JSON.stringify({ error: { message: 'Falha de envio' } }), { status: 500, headers: { 'content-type': 'application/json' } })) : appFetch(url, options);
  let failure;
  try { await registry.payWorkContract(work.id, row.databaseId, { amount: 15, dateIso: '2026-11-14', proof: new File(['%PDF-1'], 'arquivo.pdf', { type: 'application/pdf' }) }); } catch (error) { failure = error; } finally { globalThis.fetch = appFetch; }
  assert.ok(failure instanceof PartialWorkUploadError);
  assert.equal(failure.suppliers.find(item => item.id === row.id).paidAmount, 15);
  await registry.uploadWorkDocument(work.id, row.databaseId, new File(['%PDF-1 retry'], 'arquivo.pdf', { type: 'application/pdf' }), failure.paymentId);
  const saved = (await registry.listWorkContracts(work.id)).find(item => item.id === row.id);
  assert.equal(saved.payments.length, 1);
  assert.equal(saved.paidAmount, 15);
});

test('validação rejeita valor excedente e referência extensa sem alterar o histórico', async () => {
  const row = await create('Validação');
  await assert.rejects(registry.payWorkContract(work.id, row.databaseId, { amount: 101, dateIso: '2026-11-15' }), error => error.status === 422);
  await assert.rejects(registry.payWorkContract(work.id, row.databaseId, { amount: 10, dateIso: '2026-11-15', reference: 'x'.repeat(101) }), error => error.status === 400);
  const saved = (await registry.listWorkContracts(work.id)).find(item => item.id === row.id);
  assert.equal(saved.payments.length, 0);
});
