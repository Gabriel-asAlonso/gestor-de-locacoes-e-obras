import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, post, get, bearer, loginAs, ADMIN } from './setup.mjs';

const { app } = await prepare();
const { importBatch } = await import('../../server/migration-issues/import-batch.ts');
const auth = bearer(await loginAs(app, ADMIN));
const system = { system: 'migracao:teste', reason: 'Importação de teste' };

const batch = {
  lote: 'lote-teste',
  carteiras: [{ chave: 'c1', nome: 'Carteira Migração', titularNome: 'Titular Ltda', titularDocumento: '11.222.333/0001-81' }],
  imoveis: [{ chave: 'i1', carteira: 'c1', nome: 'Galpões Teste', endereco: 'Rua Teste, 1', tipo: 'complexo_logistico' }],
  unidades: [{ chave: 'u1', imovel: 'i1', nome: 'Área Única', tipo: 'galpao', areaPrivativa: '0' }],
  locatarios: [{ chave: 'l1', tipoPessoa: 'PJ', nome: 'Locatária Teste Ltda', documento: '11.444.777/0001-61' }],
  contratos: [{
    chave: 'k1', imovel: 'i1', locatario: 'l1', unidades: ['u1'], inicio: '2020-01-01', terminoPrevisto: '2022-12-31',
    aluguelMensal: '10000.00', diaVencimento: 10, indiceReajuste: 'IGP-M', mesReajuste: 1, nomeDocumento: 'contrato.pdf',
    encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }, { nome: 'IPTU', natureza: 'encargo', valorBase: '500.00' }],
  }],
  pendencias: [
    { codigo: 'TST-001', categoria: 'documento', severidade: 'critica', titulo: 'Contrato vencido', descricao: 'Sem aditivo.', registro: 'contrato:k1' },
    { codigo: 'TST-002', categoria: 'sem_local', severidade: 'informativa', titulo: 'Planilha de obra', descricao: 'Sem local.', arquivo: 'obra.xlsx' },
  ],
};

test('importador: simulação não grava; aplicação cria tudo e repetir não duplica', async () => {
  const dry = await importBatch(batch, { apply: false, context: system });
  assert.equal(dry.aplicado, false);
  assert.ok(dry.passos.every((step) => step.acao === 'criar'));
  assert.equal((await get(app, '/api/migracoes?situacao=todas', auth)).body.resumo.total, 0);

  const applied = await importBatch(batch, { apply: true, context: system });
  assert.deepEqual(applied.pendencias, { inseridas: 2, atualizadas: 0, existentes: 0 });
  const contract = applied.passos.find((step) => step.entidade === 'contrato');
  assert.match(contract.codigo, /^CTR-/);

  const again = await importBatch(batch, { apply: true, context: system });
  assert.ok(again.passos.every((step) => step.acao === 'existente'));
  assert.deepEqual(again.pendencias, { inseridas: 0, atualizadas: 0, existentes: 2 });
  assert.equal((await get(app, '/api/contratos', auth)).body.data.length, 1);
  const [stored] = (await get(app, '/api/contratos', auth)).body.data;
  assert.equal(stored.aluguelMensal, '10000.00');
  assert.equal(stored.unidades[0].aluguelMensal, '10000.00', 'em contrato de unidade única, o aluguel total pode ser atribuído sem ambiguidade');
  assert.equal(stored.encargos.length, 2);
});

test('importador: exige a divisão explícita do aluguel quando o contrato tem várias unidades', async () => {
  const multiUnit = {
    lote: 'lote-aluguel-multi-unidade',
    carteiras: [{ chave: 'c', nome: 'Carteira Multi Unidade', titularNome: 'Titular Multi', titularDocumento: '31.222.333/0001-02' }],
    imoveis: [{ chave: 'i', carteira: 'c', nome: 'Imóvel Multi Unidade', endereco: 'Rua Multi, 1', tipo: 'outro' }],
    unidades: [
      { chave: 'u1', imovel: 'i', nome: 'Loja 1', tipo: 'sala_comercial', areaPrivativa: '40.00' },
      { chave: 'u2', imovel: 'i', nome: 'Loja 2', tipo: 'sala_comercial', areaPrivativa: '45.00' },
    ],
    locatarios: [{ chave: 'l', tipoPessoa: 'PJ', nome: 'Lojas Multi Ltda', documento: '31.222.333/0001-03' }],
    contratos: [{ chave: 'k', imovel: 'i', locatario: 'l', unidades: ['u1', 'u2'], inicio: '2026-01-01', terminoPrevisto: '2026-12-31',
      aluguelMensal: '3000.00', diaVencimento: 10, encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }] }],
  };
  await assert.rejects(() => importBatch(multiUnit, { apply: true, context: system }), /não será dividido automaticamente/);

  const batchWithAllocation = { ...multiUnit, contratos: [{ ...multiUnit.contratos[0], alugueisPorUnidade: [
    { unidade: 'u1', aluguelMensal: '1750.00' }, { unidade: 'u2', aluguelMensal: '1250.00' },
  ] }] };
  await importBatch(batchWithAllocation, { apply: true, context: system });
  const stored = (await get(app, '/api/contratos?search=Lojas Multi', auth)).body.data[0];
  assert.equal(stored.aluguelMensal, '3000.00');
  assert.deepEqual(stored.unidades.map((unit) => [unit.nome, unit.aluguelMensal]).sort(([a], [b]) => a.localeCompare(b)), [['Loja 1', '1750.00'], ['Loja 2', '1250.00']]);
});

test('importador: reimportação preserva complemento do cliente mesmo com sincronizar legado', async () => {
  const preservation = {
    lote: 'lote-preservacao',
    carteiras: [{ chave: 'c', nome: 'Carteira Preservada', titularNome: 'Titular Preservado', titularDocumento: '31.222.333/0001-01' }],
    imoveis: [{ chave: 'i', carteira: 'c', nome: 'Imóvel Preservado', endereco: 'Rua do lote, 10', tipo: 'outro' }],
  };
  const first = await importBatch(preservation, { apply: true, context: system });
  const property = first.passos.find((step) => step.entidade === 'imovel');
  const created = (await get(app, '/api/imoveis', auth)).body.data.find((row) => row.codigo === property.codigo);
  const complement = await app.request(`/api/imoveis/${created.id}`, {
    method: 'PATCH', headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ endereco: 'Rua complementada pelo cliente, 20' }),
  });
  assert.equal(complement.status, 200);

  const repeated = await importBatch({ ...preservation, imoveis: [{ ...preservation.imoveis[0], endereco: 'Rua antiga do lote, 99', sincronizar: true }] }, { apply: true, context: system });
  assert.equal(repeated.passos.find((step) => step.entidade === 'imovel').acao, 'existente');
  const stored = (await get(app, '/api/imoveis', auth)).body.data.find((row) => row.codigo === property.codigo);
  assert.equal(stored.endereco, 'Rua complementada pelo cliente, 20');
});

test('importador: lote com referência inexistente é rejeitado antes de gravar', async () => {
  const broken = { ...batch, lote: 'lote-quebrado', contratos: [{ ...batch.contratos[0], locatario: 'inexistente' }], pendencias: [] };
  await assert.rejects(() => importBatch(broken, { apply: true, context: system }), /locatário "inexistente"/);
});

test('API de migrações: lista, resume, resolve e reabre com auditoria', async () => {
  const list = await get(app, '/api/migracoes', auth);
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 2);
  assert.equal(list.body.data[0].codigo, 'TST-001', 'críticas primeiro');
  assert.match(list.body.data[0].registroCodigo, /^CTR-/);
  assert.deepEqual(list.body.resumo, { total: 2, abertas: 2, resolvidas: 0, criticas: 1, porCategoria: { documento: 1, sem_local: 1 } });

  const filtered = await get(app, '/api/migracoes?categoria=sem_local&search=obra', auth);
  assert.deepEqual(filtered.body.data.map((row) => row.codigo), ['TST-002']);

  const id = list.body.data[0].id;
  const resolved = await post(app, `/api/migracoes/${id}/resolver`, { resolucao: 'Aditivo recebido.' }, auth);
  assert.equal(resolved.status, 200, JSON.stringify(resolved.body));
  assert.ok(resolved.body.resolvidaEm);
  assert.equal(resolved.body.resolucao, 'Aditivo recebido.');
  assert.equal((await post(app, `/api/migracoes/${id}/resolver`, {}, auth)).status, 422);

  const open = await get(app, '/api/migracoes', auth);
  assert.deepEqual(open.body.data.map((row) => row.codigo), ['TST-002']);
  assert.equal(open.body.resumo.resolvidas, 1);
  assert.deepEqual((await get(app, '/api/migracoes?situacao=resolvidas', auth)).body.data.map((row) => row.codigo), ['TST-001']);

  const reopened = await post(app, `/api/migracoes/${id}/reabrir`, {}, auth);
  assert.equal(reopened.status, 200);
  assert.equal(reopened.body.resolvidaEm, null);
  assert.equal(reopened.body.resolucao, null);

  const audit = await get(app, '/api/logs/audit?entity=migracao_pendencias&limit=50&page=1', auth);
  assert.equal(audit.status, 200);
  assert.ok(audit.body.data.filter((row) => row.operation === 'update').length >= 2);
});

test('API de migrações: exige autenticação e permissão', async () => {
  assert.equal((await get(app, '/api/migracoes')).status, 401);
  const registration = await post(app, '/api/auth/register', { nome: 'Sem migração', email: 'sem-migracao@teste.com', senha: 'senha-usuario-1234' });
  await app.request(`/api/users/${registration.body.id}/approve`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ permissoes: ['painel:ler'] }) });
  const limited = bearer((await post(app, '/api/auth/login', { email: 'sem-migracao@teste.com', senha: 'senha-usuario-1234' })).body.token);
  assert.equal((await get(app, '/api/migracoes', limited)).status, 403);
  const [first] = (await get(app, '/api/migracoes', auth)).body.data;
  assert.equal((await post(app, `/api/migracoes/${first.id}/resolver`, {}, limited)).status, 403);
});

test('importador: cadastros provisórios, obra concluída e pendências sincronizadas aparecem como cadastros incompletos', async () => {
  const provisional = {
    lote: 'lote-provisorio',
    carteiras: [{ chave: 'c', nome: 'Titular a confirmar', titularNome: 'Titular não informado', titularDocumento: 'Não informado' }],
    imoveis: [{ chave: 'i', carteira: 'c', nome: 'Imóvel – Planilha', endereco: 'Endereço não informado', tipo: 'outro' }],
    unidades: [{ chave: 'u1', imovel: 'i', nome: 'Sala 1', tipo: 'sala_comercial', areaPrivativa: '0' }, { chave: 'u2', imovel: 'i', nome: 'Sala 2', tipo: 'sala_comercial', areaPrivativa: '0' }],
    locatarios: [{ chave: 'l', tipoPessoa: 'PF', nome: 'Teodoro (nome completo não informado)', documento: 'Não informado 01' }],
    contratos: ['u1', 'u2'].map((unit) => ({ chave: `k-${unit}`, imovel: 'i', locatario: 'l', unidades: [unit], inicio: '2026-01-01', terminoPrevisto: '2026-12-31',
      aluguelMensal: unit === 'u1' ? '1700.00' : '0', diaVencimento: 30, encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }] })),
    profissionais: [{ chave: 'p', nome: 'Responsável a definir' }],
    obras: [{ chave: 'o', imovel: 'i', responsavel: 'p', titulo: 'Obra finalizada', concluida: true, inicioPrevisto: '2023-01-01', terminoPrevisto: '2026-04-23', orcamento: '0', descricao: 'Obra antiga.' }],
    pendencias: [{ codigo: 'PRV-001', categoria: 'documento', severidade: 'atencao', titulo: 'Cadastro provisório', descricao: 'Texto antigo.', registro: 'contrato:k-u1' }],
  };
  const first = await importBatch(provisional, { apply: true, context: system });
  assert.equal(first.passos.filter((step) => step.entidade === 'contrato' && step.acao === 'criar').length, 2, 'duas salas do mesmo locatário viram dois contratos');
  const importedContracts = (await get(app, '/api/contratos', auth)).body.data.filter((row) => row.locatarioNome === 'Teodoro (nome completo não informado)');
  assert.equal(importedContracts.find((row) => row.aluguelMensal === '1700.00').unidades[0].aluguelMensal, '1700.00');
  assert.equal(importedContracts.find((row) => row.aluguelMensal === '0.00').unidades[0].aluguelMensal, null, 'aluguel ausente permanece incompleto para correção pelo usuário');
  const again = await importBatch({ ...provisional, pendencias: [{ ...provisional.pendencias[0], descricao: 'Texto novo.' }] }, { apply: true, context: system });
  assert.ok(again.passos.every((step) => step.acao === 'existente'), JSON.stringify(again.passos.filter((step) => step.acao !== 'existente')));
  assert.deepEqual(again.pendencias, { inseridas: 0, atualizadas: 1, existentes: 0 });

  const works = (await get(app, '/api/obras', auth)).body.data;
  const work = works.find((row) => row.titulo === 'Obra finalizada');
  assert.equal(work.estado, 'concluida');

  const gaps = await get(app, '/api/migracoes/cadastros-incompletos', auth);
  assert.equal(gaps.status, 200);
  const find = (entidade, nome) => gaps.body.data.find((row) => row.entidade === entidade && row.registroNome.startsWith(nome));
  const titles = (row) => row.itens.map((item) => item.titulo);
  assert.ok(titles(find('carteiras', 'Titular a confirmar')).includes('Documento (CPF/CNPJ) do titular não informado'));
  assert.ok(titles(find('imoveis', 'Imóvel – Planilha')).includes('Endereço completo não informado'));
  assert.ok(titles(find('unidades', 'Sala 1')).includes('Área privativa não informada'));
  assert.deepEqual(titles(find('locatarios', 'Teodoro')).sort(), ['CPF/CNPJ não informado', 'Nome ou razão social não informado']);
  const contractRows = gaps.body.data.filter((row) => row.entidade === 'contratos' && row.registroNome.startsWith('Teodoro'));
  assert.equal(contractRows.length, 2);
  const linked = contractRows.flatMap((row) => row.itens).find((item) => item.origem === 'pendencia');
  assert.equal(linked.descricao, 'Texto novo.');
  assert.ok(contractRows.some((row) => titles(row).includes('Valor do aluguel não informado')));
  assert.deepEqual(titles(find('obras', 'Obra finalizada')).sort(), ['Orçamento não informado', 'Responsável técnico não definido']);
  const journal = (await get(app, `/api/obras/${work.id}/diario`, auth)).body.data;
  assert.ok(journal.some((entry) => /concluida/.test(entry.titulo)));
});

test('cadastros incompletos: cada usuário só vê os tipos de cadastro que pode ler', async () => {
  const registration = await post(app, '/api/auth/register', { nome: 'Só carteiras', email: 'so-carteiras@teste.com', senha: 'senha-usuario-1234' });
  await app.request(`/api/users/${registration.body.id}/approve`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ permissoes: ['carteiras:ler'] }) });
  const limited = bearer((await post(app, '/api/auth/login', { email: 'so-carteiras@teste.com', senha: 'senha-usuario-1234' })).body.token);
  const gaps = await get(app, '/api/migracoes/cadastros-incompletos', limited);
  assert.equal(gaps.status, 200);
  assert.ok(gaps.body.data.length > 0);
  assert.ok(gaps.body.data.every((row) => row.entidade === 'carteiras'));
  assert.equal((await get(app, '/api/migracoes/cadastros-incompletos')).status, 401);
});
