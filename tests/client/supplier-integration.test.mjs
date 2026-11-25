import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { prepare, post, patch, get, bearer, loginAs, ADMIN } from '../server/setup.mjs';
import { seed } from '../../db/seed.ts';
import { openSqlite } from '../../db/local.ts';
import { withTransaction } from '../../server/database/connection.ts';
import { fornecedores } from '../../db/schema.ts';
import { eq } from 'drizzle-orm';

// Execute the real frontend adapters and React components against Hono + migrated SQLite.
mkdirSync('.tmp', { recursive: true });
const bundle = resolve('.tmp', `supplier-integration-${randomUUID()}.mjs`);
await build({ stdin: { contents: `export { registryService } from './app/services/registry.service'; export { apiClient } from './app/services/auth.service'; export { SupplierSelect } from './app/supplier-select'; export { FinanceSuppliersPage } from './app/finance-suppliers-page';`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: bundle });
const { registryService: registry, apiClient, SupplierSelect, FinanceSuppliersPage } = await import(pathToFileURL(bundle).href);
const { app } = await prepare();
await seed();
const originalFetch = globalThis.fetch;
globalThis.fetch = (url, options) => app.request(url, options);
after(() => { globalThis.fetch = originalFetch; unlinkSync(bundle); });
await apiClient.login(ADMIN.email, ADMIN.senha);
const auth = bearer(await loginAs(app, ADMIN));
const first = await registry.createSupplier('Elétrica Integração', '(11) 99874-2210');
const second = await registry.createSupplier('Hidráulica Integração', '(11) 97731-9002');

test('cadastro: frontend → API → banco, recarga, telefone e busca sem acentos', async () => {
  assert.ok((await registry.listSuppliers()).some(row => row.databaseId === first.databaseId && row.phone === '(11) 99874-2210'));
  assert.equal((await registry.listSuppliers('eletrica integracao'))[0].databaseId, first.databaseId);
  assert.equal((await registry.listSuppliers('11998742210'))[0].databaseId, first.databaseId);
  const db = openSqlite();
  try { assert.equal(db.prepare('SELECT telefone FROM fornecedores WHERE id=?').get(first.databaseId).telefone, '(11) 99874-2210'); } finally { db.close(); }
});

test('cadastro: rejeita duplicata normalizada, dados inválidos e requisição não autenticada', async () => {
  await assert.rejects(registry.createSupplier('  ELETRICA   INTEGRACAO ', '(11) 99874-2210'), error => error.status === 409);
  await assert.rejects(registry.createSupplier('  ', '11999999999'), error => error.status === 400);
  await assert.rejects(registry.createSupplier('Telefone inválido', 'abc'), error => error.status === 400);
  await assert.rejects(registry.createSupplier('Telefone curto', '123'), error => error.status === 400);
  assert.equal((await post(app, '/api/fornecedores', { nome: 'Sem acesso' })).status, 401);
  assert.equal((await get(app, '/api/fornecedores?page=1&limit=1', auth)).body.pagination.total, 2);
  assert.equal((await get(app, '/api/fornecedores?page=1', auth)).status, 400);
});

let expense;
test('despesa: Select envia ID, edição persiste o vínculo e rejeita texto livre/ID inexistente', async () => {
  const categories = await registry.listExpenseCategories();
  const data = new FormData();
  for (const [key, value] of Object.entries({ expenseSupplier: first.databaseId, expenseCategory: categories[0].name, expenseDescription: 'Despesa da integração', expenseAmount: '100', expenseDueDate: '2027-12-01' })) data.set(key, value);
  expense = await registry.saveExpense(data, categories, await registry.listSuppliers());
  assert.equal(expense.supplierId, first.databaseId);
  expense = await registry.updateExpenseSupplier(expense.databaseId, second.databaseId);
  assert.equal((await registry.getExpense(expense.databaseId)).supplier, second.name);
  data.set('expenseSupplier', 'Nome livre');
  await assert.rejects(registry.saveExpense(data, categories, await registry.listSuppliers()), /Selecione um fornecedor cadastrado/);
  assert.equal((await patch(app, `/api/despesas/${expense.databaseId}`, { fornecedorId: randomUUID() }, auth)).status, 404);
  assert.equal((await patch(app, `/api/despesas/${expense.databaseId}`, { fornecedorId: 'texto' }, auth)).status, 400);
});

test('pagamento de despesa: histórico/saldo persistem, credor fica protegido inclusive após estorno', async () => {
  expense = await registry.payExpense(expense, '2026-11-02');
  assert.equal(expense.balance, 0);
  assert.equal(expense.payments[0].amount, 100);
  assert.equal(expense.supplierLocked, true);
  await assert.rejects(registry.updateExpenseSupplier(expense.databaseId, first.databaseId), error => error.status === 422);
  expense = await registry.reopenExpense(expense, 'Teste de preservação');
  assert.equal(expense.balance, 100);
  assert.equal(expense.payments.length, 0);
  assert.equal(expense.supplierLocked, true);
  await assert.rejects(registry.updateExpenseSupplier(expense.databaseId, first.databaseId), error => error.status === 422);
});

let work, contract;
test('obra: usa a mesma base, edita fornecedor e preserva separação do Financeiro', async () => {
  const portfolio = (await post(app, '/api/carteiras', { nome: 'Carteira fornecedores', titularNome: 'Titular', titularDocumento: 'INTEGRACAO-FORNECEDORES' }, auth)).body;
  const property = (await post(app, '/api/imoveis', { carteiraId: portfolio.id, nome: 'Imóvel fornecedores', endereco: 'Rua de teste' }, auth)).body;
  const professional = (await post(app, '/api/profissionais', { nome: 'Responsável fornecedores' }, auth)).body;
  work = (await post(app, '/api/obras', { titulo: 'Obra fornecedores', imovelId: property.id, responsavelProfissionalId: professional.id, descricao: 'Escopo', inicioPrevisto: '2026-11-01', terminoPrevisto: '2027-12-01', orcamento: '10000.00' }, auth)).body;
  contract = (await registry.createWorkContract(work.id, { supplierId: first.databaseId, supplyType: 'Serviço', description: 'Contrato integração', contractedAmount: 500, contractDateIso: '2026-11-02', dueDateIso: '2027-12-01' }))[0];
  assert.equal(contract.supplierDatabaseId, first.databaseId);
  contract = (await registry.updateWorkContractSupplier(work.id, contract.databaseId, second.databaseId))[0];
  assert.equal((await registry.listWorkContracts(work.id))[0].name, second.name);
  assert.equal((await registry.listSuppliers()).length, 2);
  assert.ok((await registry.listExpenses()).every(row => row.databaseId !== contract.databaseId));
  assert.equal((await patch(app, `/api/despesas/${contract.databaseId}`, { fornecedorId: first.databaseId }, auth)).status, 404);
  assert.equal((await patch(app, `/api/obras/${randomUUID()}/contratacoes/${contract.databaseId}`, { fornecedorId: first.databaseId }, auth)).status, 404);
  const invalid = await post(app, `/api/obras/${work.id}/contratacoes`, { fornecedorNome: 'Não cadastrado', descricao: 'Não criar implicitamente', valorContratado: '10.00', dataContratacao: '2026-11-02', vencimento: '2027-12-01' }, auth);
  assert.equal(invalid.status, 404);
  assert.equal((await registry.listSuppliers()).length, 2);
});

test('obra: pagamento, histórico e proteção do fornecedor permanecem após recarga', async () => {
  contract = (await registry.payWorkContract(work.id, contract.databaseId, { amount: 125, dateIso: '2026-11-02' }))[0];
  assert.equal(contract.paidAmount, 125);
  assert.equal(contract.payments[0].amount, 125);
  assert.equal(contract.supplierLocked, true);
  await assert.rejects(registry.updateWorkContractSupplier(work.id, contract.databaseId, first.databaseId), error => error.status === 422);
  const db = openSqlite();
  try {
    assert.equal(db.prepare('SELECT fornecedor_id FROM despesas WHERE id=?').get(contract.databaseId).fornecedor_id, second.databaseId);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM fornecedores').get().n, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pagamentos_despesa WHERE despesa_id=?').get(contract.databaseId).n, 1);
  } finally { db.close(); }
});

test('Select: cadastro novo aparece e vínculo legado ausente da lista continua selecionado', () => {
  const html = renderToStaticMarkup(createElement(SupplierSelect, { suppliers: [first, second], defaultValue: second.databaseId }));
  assert.ok(html.includes(`value="${second.databaseId}" selected=""`));
  const legacy = renderToStaticMarkup(createElement(SupplierSelect, { suppliers: [first], currentId: 'legado', currentName: 'Fornecedor legado', defaultValue: 'legado' }));
  assert.ok(legacy.includes('Fornecedor legado (cadastro existente)'));
  assert.ok(legacy.includes('value="legado" selected=""'));
});

test('tela: lista real, filtros e estado vazio são renderizados', () => {
  const props = { suppliers: [first, second], expenses: [], showWorks: true, canCreate: true, onCreate: async () => {} };
  const html = renderToStaticMarkup(createElement(FinanceSuppliersPage, props));
  assert.ok(html.includes('Elétrica Integração'));
  assert.ok(html.includes('Filtrar fornecedores por vínculo'));
  assert.ok(html.includes('tel:11998742210'));
  const empty = renderToStaticMarkup(createElement(FinanceSuppliersPage, { ...props, suppliers: [] }));
  assert.ok(empty.includes('Sua base começa aqui'));
});

test('permissões: consulta permitida não autoriza cadastro nem alteração de vínculos', async () => {
  const registration = await post(app, '/api/auth/register', { nome: 'Consulta fornecedores', email: 'consulta-fornecedores@teste.com', senha: 'consulta-senha-1234' });
  assert.equal((await post(app, `/api/users/${registration.body.id}/approve`, { permissoes: ['fornecedores:ler', 'despesas:ler', 'obras:ler'] }, auth)).status, 200);
  const readOnly = bearer(await loginAs(app, { email: 'consulta-fornecedores@teste.com', senha: 'consulta-senha-1234' }));
  assert.equal((await get(app, '/api/fornecedores', readOnly)).status, 200);
  assert.equal((await post(app, '/api/fornecedores', { nome: 'Não autorizado' }, readOnly)).status, 403);
  assert.equal((await patch(app, `/api/despesas/${expense.databaseId}`, { fornecedorId: first.databaseId }, readOnly)).status, 403);
  assert.equal((await patch(app, `/api/obras/${work.id}/contratacoes/${contract.databaseId}`, { fornecedorId: first.databaseId }, readOnly)).status, 403);
});

test('vínculos antigos: fornecedor inativo continua nos registros e não aceita novos vínculos', async () => {
  await withTransaction({ system: 'test:inactivate-supplier' }, async (db, audit) => {
    await db.update(fornecedores).set({ ativo: false, updated_at: audit.updated_at, updated_by: audit.updated_by }).where(eq(fornecedores.id, second.databaseId));
  });
  assert.ok(!(await registry.listSuppliers()).some(row => row.databaseId === second.databaseId));
  assert.equal((await registry.getExpense(expense.databaseId)).supplier, second.name);
  assert.equal((await registry.listWorkContracts(work.id))[0].name, second.name);
  const categories = await registry.listExpenseCategories();
  assert.equal((await post(app, '/api/despesas', { fornecedorId: second.databaseId, categoriaId: categories[0].databaseId, descricao: 'Fornecedor inativo', valor: '10.00', vencimento: '2027-12-01' }, auth)).status, 404);
});
