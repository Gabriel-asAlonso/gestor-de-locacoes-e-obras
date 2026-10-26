import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, post, patch, get, bearer, loginAs, ADMIN } from './setup.mjs';

const { app } = await prepare();
const { importBatch } = await import('../../server/migration-issues/import-batch.ts');
const auth = bearer(await loginAs(app, ADMIN));
const system = { system: 'migracao:teste', reason: 'Importação de teste' };

const provisional = {
  lote: 'lote-complementar',
  carteiras: [{ chave: 'c', nome: 'Titular a confirmar', titularNome: 'Titular não informado', titularDocumento: 'Não informado' }],
  imoveis: [{ chave: 'i', carteira: 'c', nome: 'Imóvel – Planilha', endereco: 'Endereço não informado', tipo: 'outro' }],
  unidades: [{ chave: 'u', imovel: 'i', nome: 'Sala 1', tipo: 'sala_comercial', areaPrivativa: '0' }],
  locatarios: [{ chave: 'l', tipoPessoa: 'PF', nome: 'Teodoro (nome completo não informado)', documento: 'Não informado 01' }],
  contratos: [{ chave: 'k', imovel: 'i', locatario: 'l', unidades: ['u'], inicio: '2025-01-01', terminoPrevisto: '2025-12-31',
    aluguelMensal: '0', diaVencimento: 10, encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }] }],
  profissionais: [{ chave: 'p', nome: 'Responsável a definir' }],
  obras: [{ chave: 'o', imovel: 'i', responsavel: 'p', titulo: 'Obra finalizada', concluida: true, inicioPrevisto: '2023-01-01', terminoPrevisto: '2026-04-23', orcamento: '0', descricao: 'Obra antiga.' }],
  pendencias: [{ codigo: 'CMP-001', categoria: 'documento', severidade: 'atencao', titulo: 'Confirmar reajuste com o cliente', descricao: 'Planilha sem índice.', registro: 'contrato:k' }],
};

const gaps = async () => (await get(app, '/api/migracoes/cadastros-incompletos', auth)).body.data;
const titles = (row) => row?.itens.map((item) => item.titulo).sort() ?? [];

test('cadastros incompletos: avisos de regra somem ao corrigir o dado; pendência vinculada só some ao ser resolvida', async () => {
  await importBatch(provisional, { apply: true, context: system });
  const before = await gaps();
  const byEntity = (entidade) => before.find((row) => row.entidade === entidade);
  for (const entidade of ['carteiras', 'imoveis', 'unidades', 'locatarios', 'contratos', 'obras']) assert.ok(byEntity(entidade), `${entidade} deveria começar incompleto`);
  assert.equal(titles(byEntity('contratos')).length, 6, JSON.stringify(titles(byEntity('contratos'))));

  const professional = await post(app, '/api/profissionais', { nome: 'Eng. Responsável' }, auth);
  assert.equal(professional.status, 201, JSON.stringify(professional.body));
  const updates = [
    ['carteiras', `/api/carteiras/${byEntity('carteiras').registroId}`, { titularDocumento: '11.222.333/0001-81' }],
    ['imoveis', `/api/imoveis/${byEntity('imoveis').registroId}`, { endereco: 'Rua Teste, 10' }],
    ['unidades', `/api/unidades/${byEntity('unidades').registroId}`, { areaPrivativa: '120.00' }],
    ['locatarios', `/api/locatarios/${byEntity('locatarios').registroId}`, { nome: 'Teodoro Souza', documento: '529.982.247-25' }],
    ['contratos', `/api/contratos/${byEntity('contratos').registroId}`, { aluguelMensal: '1500.00', terminoPrevisto: '2027-12-31', nomeDocumento: 'contrato.pdf', garantiaTipo: 'Caução', multaAtrasoPercentual: '2.00' }],
    ['obras', `/api/obras/${byEntity('obras').registroId}`, { responsavelProfissionalId: professional.body.id, orcamento: '50000.00' }],
  ];
  for (const [entidade, path, body] of updates) {
    const response = await patch(app, path, body, auth);
    assert.equal(response.status, 200, `${entidade}: ${JSON.stringify(response.body)}`);
  }

  const after = await gaps();
  assert.deepEqual(after.map((row) => row.entidade), ['contratos'], 'só a pendência manual do contrato deve restar');
  assert.deepEqual(after[0].itens.map((item) => item.origem), ['pendencia']);

  const resolved = await post(app, `/api/migracoes/${after[0].itens[0].pendenciaId}/resolver`, { resolucao: 'Confirmado.' }, auth);
  assert.equal(resolved.status, 200, JSON.stringify(resolved.body));
  assert.deepEqual(await gaps(), []);
});
