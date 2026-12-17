import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { despesa_classificacoes, despesa_rateio_unidades, despesas, fornecedores, imoveis, rateio_regra_socios, rateio_regras, socios, unidades } from '../../db/schema.ts';
import { fromHundredths } from '../../db/fixed-point.ts';
import { cents } from '../charges/derive.ts';
import { BusinessRuleError, NotFoundError } from '../common/errors.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import type { ExpenseUnitSplitDto, RateioRuleCreateDto } from './dto.ts';

type RuleRow = {
  id: string; alvoTipo: 'imovel' | 'unidade'; imovelId: string; unidadeId: string | null;
  vigenteDesde: string; vigenteAte: string | null; socioId: string | null; socioNome: string | null;
  percentual: string | null; ordem: number | null;
};

export async function getConfiguration() {
  return withRead(async db => {
    const [properties, unitRows, partners, rows] = await Promise.all([
      db.select({ id: imoveis.id, nome: imoveis.nome, codigo: imoveis.codigo }).from(imoveis)
        .where(eq(imoveis.ativo, true)).orderBy(asc(imoveis.nome)),
      db.select({ id: unidades.id, imovelId: unidades.imovel_id, nome: unidades.nome, codigo: unidades.codigo })
        .from(unidades).innerJoin(imoveis, eq(imoveis.id, unidades.imovel_id))
        .where(and(eq(unidades.ativo, true), eq(imoveis.ativo, true))).orderBy(asc(unidades.nome)),
      db.select({ id: socios.id, nome: socios.nome }).from(socios).where(eq(socios.ativo, true)).orderBy(asc(socios.nome)),
      db.select({ id: rateio_regras.id, alvoTipo: rateio_regras.alvo_tipo, imovelId: rateio_regras.imovel_id,
        unidadeId: rateio_regras.unidade_id, vigenteDesde: rateio_regras.vigente_desde, vigenteAte: rateio_regras.vigente_ate,
        socioId: rateio_regra_socios.socio_id, socioNome: socios.nome, percentual: rateio_regra_socios.percentual,
        ordem: rateio_regra_socios.ordem })
        .from(rateio_regras).leftJoin(rateio_regra_socios, eq(rateio_regra_socios.regra_id, rateio_regras.id))
        .leftJoin(socios, eq(socios.id, rateio_regra_socios.socio_id))
        .orderBy(asc(rateio_regras.vigente_desde), asc(rateio_regra_socios.ordem)),
    ]);
    const rules = new Map<string, { id: string; alvoTipo: string; imovelId: string; unidadeId: string | null; vigenteDesde: string; vigenteAte: string | null; distribuicoes: Array<{ socioId: string; socioNome: string; percentual: string }> }>();
    for (const row of rows as RuleRow[]) {
      let rule = rules.get(row.id);
      if (!rule) {
        rule = { id: row.id, alvoTipo: row.alvoTipo, imovelId: row.imovelId, unidadeId: row.unidadeId,
          vigenteDesde: row.vigenteDesde, vigenteAte: row.vigenteAte, distribuicoes: [] };
        rules.set(row.id, rule);
      }
      if (row.socioId && row.socioNome && row.percentual != null) rule.distribuicoes.push({ socioId: row.socioId, socioNome: row.socioNome, percentual: row.percentual });
    }
    return {
      imoveis: properties.map(property => ({ ...property, unidades: unitRows.filter(unit => unit.imovelId === property.id) })),
      socios: partners,
      regras: [...rules.values()],
    };
  });
}

export async function saveRule(input: RateioRuleCreateDto, context: WriteContext) {
  const totalCents = input.distribuicoes.reduce((sum, row) => sum + cents(row.percentual), 0);
  if (input.distribuicoes.some(row => cents(row.percentual) <= 0) || totalCents > 10_000) {
    throw new BusinessRuleError('A regra pode ficar incompleta, mas não pode exceder 100% nem conter percentuais zerados.');
  }

  await withTransaction(context, async (db, audit) => {
    const [property] = await db.select({ id: imoveis.id }).from(imoveis)
      .where(and(eq(imoveis.id, input.imovelId), eq(imoveis.ativo, true))).limit(1);
    if (!property) throw new NotFoundError('Imóvel não encontrado ou inativo.');
    if (input.alvoTipo === 'unidade') {
      const [unit] = await db.select({ id: unidades.id, imovelId: unidades.imovel_id }).from(unidades)
        .where(and(eq(unidades.id, input.unidadeId!), eq(unidades.ativo, true))).limit(1);
      if (!unit || unit.imovelId !== input.imovelId) throw new NotFoundError('Unidade não encontrada neste imóvel ou inativa.');
    }
    if (input.distribuicoes.length) {
      const active = await db.select({ id: socios.id }).from(socios)
        .where(and(inArray(socios.id, input.distribuicoes.map(row => row.socioId)), eq(socios.ativo, true)));
      if (active.length !== input.distribuicoes.length) throw new NotFoundError('Um ou mais sócios não foram encontrados ou estão inativos.');
    }

    const sameTarget = input.alvoTipo === 'imovel'
      ? and(eq(rateio_regras.alvo_tipo, 'imovel'), eq(rateio_regras.imovel_id, input.imovelId))
      : and(eq(rateio_regras.alvo_tipo, 'unidade'), eq(rateio_regras.unidade_id, input.unidadeId!));
    const versions = await db.select({ id: rateio_regras.id, vigenteDesde: rateio_regras.vigente_desde })
      .from(rateio_regras).where(sameTarget).orderBy(asc(rateio_regras.vigente_desde));
    const existing = versions.find(row => row.vigenteDesde === input.vigenteDesde);
    let ruleId: string;
    if (existing) {
      ruleId = existing.id;
      await db.update(rateio_regras).set({ imovel_id: input.imovelId, unidade_id: input.unidadeId,
        updated_at: audit.updated_at, updated_by: audit.updated_by }).where(eq(rateio_regras.id, existing.id));
    } else {
      const previous = versions.filter(row => row.vigenteDesde < input.vigenteDesde).at(-1);
      const next = versions.find(row => row.vigenteDesde > input.vigenteDesde);
      if (previous) await db.update(rateio_regras).set({ vigente_ate: input.vigenteDesde,
        updated_at: audit.updated_at, updated_by: audit.updated_by }).where(eq(rateio_regras.id, previous.id));
      const [inserted] = await db.insert(rateio_regras).values({ alvo_tipo: input.alvoTipo, imovel_id: input.imovelId,
        unidade_id: input.unidadeId, vigente_desde: input.vigenteDesde, vigente_ate: next?.vigenteDesde ?? null,
        created_by: audit.created_by, updated_by: audit.updated_by }).returning({ id: rateio_regras.id });
      ruleId = inserted!.id;
    }

    await db.delete(rateio_regra_socios).where(eq(rateio_regra_socios.regra_id, ruleId));
    if (input.distribuicoes.length) await db.insert(rateio_regra_socios).values(input.distribuicoes.map((row, index) => ({
      regra_id: ruleId, socio_id: row.socioId, percentual: row.percentual, ordem: index + 1,
      created_by: audit.created_by, updated_by: audit.updated_by,
    })));
  });
  return getConfiguration();
}

export async function listPropertyExpenses(propertyId: string) {
  return withRead(async db => {
    const [property] = await db.select({ id: imoveis.id }).from(imoveis).where(eq(imoveis.id, propertyId)).limit(1);
    if (!property) throw new NotFoundError('Imóvel não encontrado.');
    const expenses = await db.select({ id: despesas.id, codigo: despesas.codigo, descricao: despesas.descricao,
      fornecedor: fornecedores.nome, valor: despesas.valor, vencimento: despesas.vencimento })
      .from(despesas).innerJoin(despesa_classificacoes, eq(despesa_classificacoes.despesa_id, despesas.id))
      .innerJoin(fornecedores, eq(fornecedores.id, despesas.fornecedor_id))
      .where(and(eq(despesa_classificacoes.imovel_id, propertyId), isNull(despesa_classificacoes.unidade_id)))
      .orderBy(desc(despesas.vencimento), asc(despesas.descricao));
    const expenseIds = expenses.map(row => row.id);
    const allocations = expenseIds.length ? await db.select({ despesaId: despesa_rateio_unidades.despesa_id,
      unidadeId: despesa_rateio_unidades.unidade_id, unidadeNome: unidades.nome, valor: despesa_rateio_unidades.valor })
      .from(despesa_rateio_unidades).innerJoin(unidades, eq(unidades.id, despesa_rateio_unidades.unidade_id))
      .where(inArray(despesa_rateio_unidades.despesa_id, expenseIds)).orderBy(asc(unidades.nome)) : [];
    return expenses.map(expense => ({ ...expense, alocacoes: allocations.filter(row => row.despesaId === expense.id) }));
  });
}

export async function saveExpenseUnitSplit(expenseId: string, input: ExpenseUnitSplitDto, context: WriteContext) {
  await withTransaction(context, async (db, audit) => {
    const [expense] = await db.select({ id: despesas.id, imovelId: despesa_classificacoes.imovel_id,
      unidadeId: despesa_classificacoes.unidade_id, valor: despesas.valor })
      .from(despesas).innerJoin(despesa_classificacoes, eq(despesa_classificacoes.despesa_id, despesas.id))
      .where(eq(despesas.id, expenseId)).limit(1);
    if (!expense) throw new NotFoundError('Despesa não encontrada.');
    if (!expense.imovelId || expense.unidadeId) throw new BusinessRuleError('Somente uma despesa vinculada diretamente a um imóvel pode ser dividida entre unidades.');
    const sum = input.alocacoes.reduce((total, row) => total + cents(row.valor), 0);
    if (input.alocacoes.length && sum !== cents(expense.valor)) throw new BusinessRuleError('A soma das unidades deve ser exatamente igual ao valor total da despesa.');
    if (input.alocacoes.some(row => cents(row.valor) <= 0)) throw new BusinessRuleError('Informe valores maiores que zero para cada unidade incluída.');
    if (input.alocacoes.length) {
      const selected = await db.select({ id: unidades.id }).from(unidades)
        .where(and(inArray(unidades.id, input.alocacoes.map(row => row.unidadeId)), eq(unidades.imovel_id, expense.imovelId), eq(unidades.ativo, true)));
      if (selected.length !== input.alocacoes.length) throw new BusinessRuleError('Todas as unidades devem pertencer ao imóvel da despesa e estar ativas.');
    }
    await db.delete(despesa_rateio_unidades).where(eq(despesa_rateio_unidades.despesa_id, expenseId));
    if (input.alocacoes.length) await db.insert(despesa_rateio_unidades).values(input.alocacoes.map(row => ({
      despesa_id: expenseId, unidade_id: row.unidadeId, valor: row.valor,
      created_by: audit.created_by, updated_by: audit.updated_by,
    })));
  });
  const propertyId = await withRead(async db => {
    const [row] = await db.select({ id: despesa_classificacoes.imovel_id }).from(despesa_classificacoes).where(eq(despesa_classificacoes.despesa_id, expenseId)).limit(1);
    return row?.id ?? null;
  });
  if (!propertyId) return { id: expenseId, alocacoes: [] };
  const updated = (await listPropertyExpenses(propertyId)).find(row => row.id === expenseId);
  return { id: expenseId, alocacoes: updated?.alocacoes ?? [] };
}
