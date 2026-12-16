import { and, asc, desc, eq, inArray, like, or } from 'drizzle-orm';
import { carteiras, cobrancas, contratos, contrato_encargos, contrato_unidades, imoveis, locatarios, unidades } from '../../db/schema.ts';
import { nextCode } from '../common/codes.ts';
import { rethrowConflict } from '../common/database-errors.ts';
import { BusinessRuleError, NotFoundError, ValidationError } from '../common/errors.ts';
import { withRead, withTransaction, type Audit, type ReadDb, type WriteContext, type WriteDb } from '../database/connection.ts';
import { cents } from '../charges/derive.ts';
import { findProperty, insertPropertyWithUnits } from '../properties/properties.service.ts';
import type { PropertyWithContractCreateDto } from './dto.ts';
import type { ContractCreateDto, ContractListQuery, ContractPatchDto } from './dto.ts';

const selection = {
  id: contratos.id, codigo: contratos.codigo, imovelId: contratos.imovel_id, imovelNome: imoveis.nome,
  carteiraId: imoveis.carteira_id, carteiraNome: carteiras.nome, locatarioId: contratos.locatario_id, locatarioNome: locatarios.nome,
  inicio: contratos.inicio, terminoPrevisto: contratos.termino_previsto, aluguelMensal: contratos.aluguel_mensal,
  diaVencimento: contratos.dia_vencimento, indiceReajuste: contratos.indice_reajuste, mesReajuste: contratos.mes_reajuste,
  formaPagamentoPrevista: contratos.forma_pagamento_prevista, formaPagamentoTexto: contratos.forma_pagamento_texto,
  observacoes: contratos.observacoes, estado: contratos.estado, encerradoEm: contratos.encerrado_em, finalidade: contratos.finalidade,
  dataOcupacao: contratos.data_ocupacao, dataAssinatura: contratos.data_assinatura, referenciaPagamento: contratos.referencia_pagamento,
  periodicidadeReajusteMeses: contratos.periodicidade_reajuste_meses, multaAtrasoPercentual: contratos.multa_atraso_percentual,
  jurosMensalPercentual: contratos.juros_mensal_percentual, canalEnvio: contratos.canal_envio, garantiaTipo: contratos.garantia_tipo,
  garantiaDetalhe: contratos.garantia_detalhe, regraPrimeiraCobranca: contratos.regra_primeira_cobranca, nomeDocumento: contratos.nome_documento,
  createdAt: contratos.created_at, updatedAt: contratos.updated_at,
};

type ContractRow = Record<string, unknown> & { id: string };
type ContractImportDto = Omit<ContractCreateDto, 'alugueisPorUnidade'> & {
  alugueisPorUnidade: Array<{ unidadeId: string; aluguelMensal: string | null }>;
};

async function attachComposition(db: ReadDb, rows: ContractRow[]) {
  if (!rows.length) return rows;
  const ids = rows.map((row) => row.id);
  const unitRows = await db.select({ contratoId: contrato_unidades.contrato_id, unidadeId: unidades.id, unidadeNome: unidades.nome, aluguelMensal: contrato_unidades.aluguel_mensal })
    .from(contrato_unidades).innerJoin(unidades, eq(unidades.id, contrato_unidades.unidade_id)).where(inArray(contrato_unidades.contrato_id, ids));
  const encargoRows = await db.select({ contratoId: contrato_encargos.contrato_id, ordem: contrato_encargos.ordem, nome: contrato_encargos.nome, natureza: contrato_encargos.natureza, valorBase: contrato_encargos.valor_base })
    .from(contrato_encargos).where(inArray(contrato_encargos.contrato_id, ids)).orderBy(contrato_encargos.ordem);
  return rows.map((row) => ({
    ...row,
    unidades: unitRows.filter((item) => item.contratoId === row.id).map((item) => ({ id: item.unidadeId, nome: item.unidadeNome, aluguelMensal: item.aluguelMensal })),
    encargos: encargoRows.filter((item) => item.contratoId === row.id).map((item) => ({ nome: item.nome, natureza: item.natureza, valorBase: item.valorBase })),
  }));
}

function order(query: ContractListQuery) {
  const column = query.sortBy === 'codigo' ? contratos.codigo : query.sortBy === 'createdAt' ? contratos.created_at : contratos.inicio;
  return query.sortOrder === 'desc' ? desc(column) : asc(column);
}

export async function listContracts(query: ContractListQuery) {
  const term = query.search ? `%${query.search}%` : null;
  const result = await withRead(async (db) => {
    const rows = await db.select(selection).from(contratos)
      .innerJoin(imoveis, eq(imoveis.id, contratos.imovel_id)).innerJoin(carteiras, eq(carteiras.id, imoveis.carteira_id))
      .innerJoin(locatarios, eq(locatarios.id, contratos.locatario_id))
      .where(and(
        query.estado ? eq(contratos.estado, query.estado) : undefined,
        query.carteiraId ? eq(imoveis.carteira_id, query.carteiraId) : undefined,
        query.imovelId ? eq(contratos.imovel_id, query.imovelId) : undefined,
        query.locatarioId ? eq(contratos.locatario_id, query.locatarioId) : undefined,
        term ? or(like(contratos.codigo, term), like(locatarios.nome, term), like(imoveis.nome, term), like(carteiras.nome, term)) : undefined,
      )).orderBy(order(query));
    return attachComposition(db, rows as ContractRow[]);
  });
  const total = result.length;
  if (!query.page || !query.limit) return { data: result };
  const start = (query.page - 1) * query.limit;
  return { data: result.slice(start, start + query.limit), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}

export async function findContract(id: string) {
  return withRead(async (db) => {
    const rows = await db.select(selection).from(contratos)
      .innerJoin(imoveis, eq(imoveis.id, contratos.imovel_id)).innerJoin(carteiras, eq(carteiras.id, imoveis.carteira_id))
      .innerJoin(locatarios, eq(locatarios.id, contratos.locatario_id)).where(eq(contratos.id, id)).limit(1);
    const [attached] = await attachComposition(db, rows as ContractRow[]);
    return attached ?? null;
  });
}

async function persistContract(input: ContractImportDto, context: WriteContext) {
  // Validate relations before writing so the client gets clear 404/422 instead of a constraint error.
  const [property] = await withRead((db) => db.select({ id: imoveis.id }).from(imoveis).where(and(eq(imoveis.id, input.imovelId), eq(imoveis.ativo, true))).limit(1));
  if (!property) throw new NotFoundError('Imóvel não encontrado ou inativo.');
  const [tenant] = await withRead((db) => db.select({ id: locatarios.id }).from(locatarios).where(and(eq(locatarios.id, input.locatarioId), eq(locatarios.ativo, true))).limit(1));
  if (!tenant) throw new NotFoundError('Locatário não encontrado ou inativo.');
  const chosenUnits = await withRead((db) => db.select({ id: unidades.id, imovelId: unidades.imovel_id }).from(unidades).where(inArray(unidades.id, input.unidadeIds)));
  if (chosenUnits.length !== input.unidadeIds.length) throw new NotFoundError('Uma ou mais unidades não foram encontradas.');
  if (chosenUnits.some((unit) => unit.imovelId !== input.imovelId)) throw new BusinessRuleError('Todas as unidades devem pertencer ao imóvel do contrato.');

  try {
    const id = await withTransaction(context, (db, audit) => insertContract(db, audit, input));
    return (await findContract(id))!;
  } catch (error) { rethrowConflict(error, 'Conflito ao criar o contrato (código ou composição duplicada).'); }
}

/** Insere o contrato (rascunho → ativo), a composição e os encargos dentro de uma transação já aberta.
 * As unidades e a composição só podem mudar enquanto o contrato é rascunho (trigger no banco), por isso
 * a composição é gravada antes de ativar. Reutilizável por criações compostas numa só transação. */
async function insertContract(db: WriteDb, audit: Audit, input: ContractImportDto): Promise<string> {
  const codes = await db.select({ codigo: contratos.codigo }).from(contratos);
  const [row] = await db.insert(contratos).values({
    codigo: nextCode('CTR', codes.map((item) => item.codigo)), imovel_id: input.imovelId, locatario_id: input.locatarioId,
    inicio: input.inicio, termino_previsto: input.terminoPrevisto, aluguel_mensal: input.aluguelMensal, dia_vencimento: input.diaVencimento,
    indice_reajuste: input.indiceReajuste, mes_reajuste: input.mesReajuste ?? null,
    forma_pagamento_prevista: input.formaPagamentoPrevista ?? null, forma_pagamento_texto: input.formaPagamentoTexto,
    observacoes: input.observacoes, estado: 'rascunho', finalidade: input.finalidade, data_ocupacao: input.dataOcupacao,
    data_assinatura: input.dataAssinatura, referencia_pagamento: input.referenciaPagamento,
    periodicidade_reajuste_meses: input.periodicidadeReajusteMeses ?? null, multa_atraso_percentual: input.multaAtrasoPercentual,
    juros_mensal_percentual: input.jurosMensalPercentual, canal_envio: input.canalEnvio, garantia_tipo: input.garantiaTipo,
    garantia_detalhe: input.garantiaDetalhe, regra_primeira_cobranca: input.regraPrimeiraCobranca, nome_documento: input.nomeDocumento,
    created_by: audit.created_by, updated_by: audit.updated_by,
  }).returning({ id: contratos.id });
  const contractId = row!.id;
  for (const allocation of input.alugueisPorUnidade) {
    await db.insert(contrato_unidades).values({ contrato_id: contractId, unidade_id: allocation.unidadeId, aluguel_mensal: allocation.aluguelMensal, created_by: audit.created_by });
  }
  let ordem = 0;
  for (const encargo of input.encargos) {
    ordem += 1;
    await db.insert(contrato_encargos).values({
      contrato_id: contractId, ordem, nome: encargo.nome, natureza: encargo.natureza,
      valor_base: encargo.natureza === 'aluguel' ? null : encargo.valorBase,
      created_by: audit.created_by, updated_by: audit.updated_by,
    });
  }
  await db.update(contratos).set({ estado: 'ativo', updated_at: audit.updated_at, updated_by: audit.updated_by }).where(eq(contratos.id, contractId));
  return contractId;
}

/** 3.2.3 — implantação completa numa ÚNICA transação: cria o imóvel, as suas unidades e o contrato de
 * locação (com o aluguel rateado pelas unidades criadas) para um locatário já existente. Se qualquer etapa
 * falhar, nada é gravado — sem imóvel, unidade ou contrato órfãos. Carteira e locatário devem existir. */
export async function createPropertyWithUnitsAndContract(input: PropertyWithContractCreateDto, context: WriteContext) {
  const [portfolio] = await withRead((db) => db.select({ id: carteiras.id }).from(carteiras).where(and(eq(carteiras.id, input.carteiraId), eq(carteiras.ativo, true))).limit(1));
  if (!portfolio) throw new NotFoundError('Carteira não encontrada ou inativa.');
  const [tenant] = await withRead((db) => db.select({ id: locatarios.id }).from(locatarios).where(and(eq(locatarios.id, input.locatarioId), eq(locatarios.ativo, true))).limit(1));
  if (!tenant) throw new NotFoundError('Locatário não encontrado ou inativo.');

  const totalCents = cents(input.aluguelMensal);
  if (totalCents <= 0) throw new ValidationError('O aluguel mensal deve ser maior que zero.');

  try {
    const { propertyId, contractId } = await withTransaction(context, async (db, audit) => {
      const { propertyId, unitIds } = await insertPropertyWithUnits(db, audit, input);
      // Rateio do aluguel pelas unidades recém-criadas: divisão igual, sobra de centavos nas primeiras.
      const base = Math.floor(totalCents / unitIds.length);
      const remainder = totalCents - base * unitIds.length;
      const alugueisPorUnidade = unitIds.map((unidadeId, index) => ({ unidadeId, aluguelMensal: ((base + (index < remainder ? 1 : 0)) / 100).toFixed(2) }));
      const contractInput: ContractImportDto = {
        imovelId: propertyId, locatarioId: input.locatarioId, unidadeIds: unitIds,
        alugueisPorUnidade, encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }],
        inicio: input.inicio, terminoPrevisto: input.terminoPrevisto, aluguelMensal: (totalCents / 100).toFixed(2), diaVencimento: input.diaVencimento,
        indiceReajuste: null, mesReajuste: null, formaPagamentoPrevista: null, formaPagamentoTexto: null, observacoes: null,
        finalidade: null, dataOcupacao: null, dataAssinatura: null, referenciaPagamento: null, periodicidadeReajusteMeses: null,
        multaAtrasoPercentual: null, jurosMensalPercentual: null, canalEnvio: null, garantiaTipo: null, garantiaDetalhe: null,
        regraPrimeiraCobranca: null, nomeDocumento: null,
      };
      const contractId = await insertContract(db, audit, contractInput);
      return { propertyId, contractId };
    });
    return { imovel: (await findProperty(propertyId))!, contrato: (await findContract(contractId))! };
  } catch (error) { rethrowConflict(error, 'Conflito ao implantar o imóvel com o contrato (código ou composição duplicada).'); }
}

export async function createContract(input: ContractCreateDto, context: WriteContext) {
  return persistContract(input, context);
}

/** Imports may preserve a legacy contract whose rental amount was never provided. Such rows stay visible as incomplete. */
export async function createImportedContract(input: ContractImportDto, context: WriteContext) {
  const unitIds = new Set(input.unidadeIds);
  if (input.alugueisPorUnidade.length !== unitIds.size || input.alugueisPorUnidade.some((item) => !unitIds.has(item.unidadeId)) ||
    new Set(input.alugueisPorUnidade.map((item) => item.unidadeId)).size !== input.alugueisPorUnidade.length) {
    throw new BusinessRuleError('A importação deve informar uma composição para cada unidade vinculada ao contrato.');
  }
  const rents = input.alugueisPorUnidade.map((item) => item.aluguelMensal);
  if (rents.some((rent) => rent === null)) {
    if (rents.some((rent) => rent !== null) || cents(input.aluguelMensal) !== 0) {
      throw new BusinessRuleError('Aluguéis por unidade ausentes só podem ser importados quando o aluguel total também estiver ausente.');
    }
  } else if (rents.some((rent) => cents(rent!) <= 0) || rents.reduce((sum, rent) => sum + cents(rent!), 0) !== cents(input.aluguelMensal)) {
    throw new BusinessRuleError('A soma dos aluguéis importados por unidade deve ser igual ao aluguel total do contrato.');
  }
  return persistContract(input, context);
}

const TERM_COLUMNS: Array<[keyof ContractPatchDto, keyof typeof contratos.$inferInsert]> = [
  ['inicio', 'inicio'], ['terminoPrevisto', 'termino_previsto'], ['aluguelMensal', 'aluguel_mensal'], ['diaVencimento', 'dia_vencimento'],
  ['indiceReajuste', 'indice_reajuste'], ['mesReajuste', 'mes_reajuste'], ['formaPagamentoPrevista', 'forma_pagamento_prevista'],
  ['formaPagamentoTexto', 'forma_pagamento_texto'], ['observacoes', 'observacoes'], ['finalidade', 'finalidade'], ['dataOcupacao', 'data_ocupacao'],
  ['dataAssinatura', 'data_assinatura'], ['referenciaPagamento', 'referencia_pagamento'], ['periodicidadeReajusteMeses', 'periodicidade_reajuste_meses'],
  ['multaAtrasoPercentual', 'multa_atraso_percentual'], ['jurosMensalPercentual', 'juros_mensal_percentual'], ['canalEnvio', 'canal_envio'],
  ['garantiaTipo', 'garantia_tipo'], ['garantiaDetalhe', 'garantia_detalhe'], ['regraPrimeiraCobranca', 'regra_primeira_cobranca'], ['nomeDocumento', 'nome_documento'],
];

/**
 * Corrects the terms of a contract (dates, values, adjustment, guarantee, document). Parties, unit links and
 * composition stay immutable once issued; the current rental value can be revised per linked unit. Issued charges keep their own values; the only constraint is
 * that the new period still covers every charged competence.
 */
export async function updateContract(id: string, input: ContractPatchDto, context: WriteContext) {
  const current = await withRead(async (db) => {
    const [contract] = await db.select({ estado: contratos.estado, inicio: contratos.inicio, termino: contratos.termino_previsto, aluguelMensal: contratos.aluguel_mensal }).from(contratos).where(eq(contratos.id, id)).limit(1);
    if (!contract) return null;
    const units = await db.select({ unidadeId: contrato_unidades.unidade_id, aluguelMensal: contrato_unidades.aluguel_mensal }).from(contrato_unidades).where(eq(contrato_unidades.contrato_id, id));
    return { ...contract, units };
  });
  if (!current) throw new NotFoundError('Contrato não encontrado.');
  if (current.estado !== 'ativo' && current.estado !== 'rascunho') throw new BusinessRuleError('Contrato encerrado ou cancelado não pode ser editado.');
  const inicio = input.inicio ?? current.inicio;
  const termino = input.terminoPrevisto ?? current.termino;
  if (termino < inicio) throw new BusinessRuleError('O término deve ser posterior ao início.');
  const allocations = input.alugueisPorUnidade ?? (input.aluguelMensal !== undefined && current.units.length === 1
    ? [{ unidadeId: current.units[0]!.unidadeId, aluguelMensal: input.aluguelMensal }]
    : undefined);
  if (input.aluguelMensal !== undefined && current.units.length > 1 && !allocations) {
    throw new BusinessRuleError('Informe o aluguel atualizado de cada unidade para manter a soma do contrato.');
  }
  if (allocations) {
    const currentIds = new Set(current.units.map((unit) => unit.unidadeId));
    if (allocations.length !== currentIds.size || new Set(allocations.map((item) => item.unidadeId)).size !== allocations.length || allocations.some((item) => !currentIds.has(item.unidadeId))) {
      throw new BusinessRuleError('A divisão deve conter exatamente as unidades já vinculadas ao contrato.');
    }
    const allocationTotal = allocations.reduce((sum, item) => sum + cents(item.aluguelMensal), 0);
    if (allocations.some((item) => cents(item.aluguelMensal) <= 0) || allocationTotal !== cents(input.aluguelMensal ?? current.aluguelMensal)) {
      throw new BusinessRuleError('A soma dos aluguéis por unidade deve ser igual ao aluguel total do contrato.');
    }
  }
  const charged = await withRead((db) => db.select({ competencia: cobrancas.competencia }).from(cobrancas).where(eq(cobrancas.contrato_id, id)).orderBy(asc(cobrancas.competencia)));
  if (charged.length) {
    // Competences are stored as the first day of the month, so compare at month precision.
    const first = charged[0]!.competencia.slice(0, 7);
    const last = charged[charged.length - 1]!.competencia.slice(0, 7);
    if (inicio.slice(0, 7) > first || termino.slice(0, 7) < last) {
      throw new BusinessRuleError(`Há cobranças emitidas de ${first.split('-').reverse().join('/')} a ${last.split('-').reverse().join('/')}; a vigência precisa continuar cobrindo esse período.`);
    }
  }
  await withTransaction(context, async (db, audit) => {
    const values: Partial<typeof contratos.$inferInsert> = { updated_at: audit.updated_at, updated_by: audit.updated_by };
    for (const [source, target] of TERM_COLUMNS) if (input[source] !== undefined) (values as Record<string, unknown>)[target] = input[source];
    await db.update(contratos).set(values).where(eq(contratos.id, id));
    if (allocations) {
      for (const allocation of allocations) {
        const oldValue = current.units.find(unit => unit.unidadeId === allocation.unidadeId)?.aluguelMensal;
        if (oldValue == null || cents(oldValue) !== cents(allocation.aluguelMensal)) {
          await db.update(contrato_unidades).set({ aluguel_mensal: allocation.aluguelMensal })
            .where(and(eq(contrato_unidades.contrato_id, id), eq(contrato_unidades.unidade_id, allocation.unidadeId)));
        }
      }
    }
  });
  return (await findContract(id))!;
}
