import { and, asc, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import {
  cobranca_item_unidades, cobranca_itens, cobrancas, contrato_unidades, contratos, despesa_classificacoes,
  despesa_rateio_unidades, despesas, imoveis, negociacao_parcelas, negociacoes, obra_contratacoes, obras,
  pagamentos_despesa, rateio_fechamento_versoes, rateio_regra_socios, rateio_regras, recebimento_alocacoes,
  recebimentos, socios, unidades,
} from '../../db/schema.ts';
import { cents, money } from '../charges/derive.ts';
import { BusinessRuleError } from '../common/errors.ts';
import { withRead, withTransaction, type ReadDb, type WriteContext } from '../database/connection.ts';

type Weight = { key: string; weight: number };
type UnitShare = { unidadeId: string; weight: number };
type TargetKind = 'imovel' | 'unidade';
type Distribution = { socioId: string; socioNome: string; percentualCentesimos: number; valorCents: number };
type Target = {
  key: string; tipo: TargetKind; imovelId: string; imovelNome: string; unidadeId: string | null; unidadeNome: string | null;
  receitasCents: number; despesasCents: number; resultadoCents: number; saldoAnteriorCents: number;
  resultadoDisponivelCents: number; saldoNegativoSeguinteCents: number; regraId: string | null;
  regraCompleta: boolean; regraDistribuicoes: Distribution[];
  movimentos: Array<{ tipo: 'receita' | 'despesa'; descricao: string; referencia: string; data: string; valorCents: number }>;
};
type Apuration = {
  competencia: string; geradaEm: string; estado: 'aberto' | 'fechado'; versaoFechamento: number | null;
  totalReceitasCents: number; totalDespesasCents: number; resultadoCents: number;
  receitasAlocadasCents: number; despesasAlocadasCents: number;
  pendencias: string[]; avisos: string[]; alvos: Target[];
  socios: Array<{ socioId: string; socioNome: string; totalCents: number; itens: Array<{ alvoKey: string; alvoNome: string; valorCents: number; percentualCentesimos: number }> }>;
};

const targetKey = (tipo: TargetKind, propertyId: string, unitId: string | null) => `${tipo}:${propertyId}:${unitId ?? '-'}`;
const dateRange = (period: string) => {
  const [year, month] = period.split('-').map(Number);
  const next = month === 12 ? `${year! + 1}-01-01` : `${year}-${String(month! + 1).padStart(2, '0')}-01`;
  return { start: `${period}-01`, end: next };
};

function allocateCents(total: number, weights: Weight[]): Array<{ key: string; value: number }> {
  const usable = weights.filter(row => row.weight > 0);
  const sum = usable.reduce((value, row) => value + row.weight, 0);
  if (!usable.length || sum <= 0 || total === 0) return [];
  const amount = BigInt(Math.abs(total));
  const denominator = BigInt(sum);
  const rows = usable.map(row => {
    const numerator = amount * BigInt(row.weight);
    return { key: row.key, value: Number(numerator / denominator), remainder: numerator % denominator };
  });
  let pennies = Math.abs(total) - rows.reduce((value, row) => value + row.value, 0);
  const ranked = [...rows].sort((a, b) => a.remainder === b.remainder ? a.key.localeCompare(b.key) : a.remainder > b.remainder ? -1 : 1);
  for (let index = 0; pennies > 0; index++, pennies--) ranked[index % ranked.length]!.value++;
  const sign = total < 0 ? -1 : 1;
  return rows.filter(row => row.value > 0).map(row => ({ key: row.key, value: sign * row.value }));
}

function addWarning(list: Set<string>, message: string) { list.add(message); }

async function calculate(db: ReadDb, period: string): Promise<Apuration> {
  const { start, end } = dateRange(period);
  const targets = new Map<string, Target>();
  const blockers = new Set<string>();
  const warnings = new Set<string>();
  const ensureTarget = (kind: TargetKind, propertyId: string, propertyName: string, unitId: string | null, unitName: string | null) => {
    const key = targetKey(kind, propertyId, unitId);
    let row = targets.get(key);
    if (!row) {
      row = { key, tipo: kind, imovelId: propertyId, imovelNome: propertyName, unidadeId: unitId, unidadeNome: unitName,
        receitasCents: 0, despesasCents: 0, resultadoCents: 0, saldoAnteriorCents: 0, resultadoDisponivelCents: 0,
        saldoNegativoSeguinteCents: 0, regraId: null, regraCompleta: false, regraDistribuicoes: [], movimentos: [] };
      targets.set(key, row);
    }
    return row;
  };
  const receiptDate = sql<string>`coalesce(${recebimentos.data_credito}, ${recebimentos.data_recebimento})`;
  const receiptRows = await db.select({ id: recebimentos.id, codigo: recebimentos.codigo, chargeId: recebimentos.cobranca_id,
    cashDate: receiptDate, valor: recebimentos.valor, valorRecebido: recebimentos.valor_recebido, estornoDeId: recebimentos.estorno_de_id,
    propertyId: contratos.imovel_id, propertyName: imoveis.nome, contractId: contratos.id })
    .from(recebimentos).innerJoin(cobrancas, eq(cobrancas.id, recebimentos.cobranca_id))
    .innerJoin(contratos, eq(contratos.id, cobrancas.contrato_id)).innerJoin(imoveis, eq(imoveis.id, contratos.imovel_id))
    .where(and(gte(receiptDate, start), lt(receiptDate, end))).orderBy(asc(receiptDate), asc(recebimentos.id));
  const receiptIds = receiptRows.map(row => row.id);
  const chargeIds = [...new Set(receiptRows.map(row => row.chargeId))];
  const contractIds = [...new Set(receiptRows.map(row => row.contractId))];
  const allocations = receiptIds.length ? await db.select({ receiptId: recebimento_alocacoes.recebimento_id,
    itemId: recebimento_alocacoes.cobranca_item_id, installmentId: recebimento_alocacoes.negociacao_parcela_id, value: recebimento_alocacoes.valor })
    .from(recebimento_alocacoes).where(inArray(recebimento_alocacoes.recebimento_id, receiptIds)) : [];
  const itemRows = chargeIds.length ? await db.select({ id: cobranca_itens.id, chargeId: cobranca_itens.cobranca_id,
    value: cobranca_itens.valor, name: cobranca_itens.nome_emissao })
    .from(cobranca_itens).where(inArray(cobranca_itens.cobranca_id, chargeIds)) : [];
  const itemIds = itemRows.map(row => row.id);
  const savedItemShares = itemIds.length ? await db.select({ itemId: cobranca_item_unidades.cobranca_item_id,
    unitId: cobranca_item_unidades.unidade_id, value: cobranca_item_unidades.valor })
    .from(cobranca_item_unidades).where(inArray(cobranca_item_unidades.cobranca_item_id, itemIds)) : [];
  const contractUnits = contractIds.length ? await db.select({ contractId: contrato_unidades.contrato_id, unitId: contrato_unidades.unidade_id,
    rent: contrato_unidades.aluguel_mensal, unitName: unidades.nome })
    .from(contrato_unidades).innerJoin(unidades, eq(unidades.id, contrato_unidades.unidade_id))
    .where(inArray(contrato_unidades.contrato_id, contractIds)).orderBy(asc(contrato_unidades.unidade_id)) : [];
  const negotiationRows = chargeIds.length ? await db.select({ parcelId: negociacao_parcelas.id, chargeId: negociacoes.cobranca_id })
    .from(negociacao_parcelas).innerJoin(negociacoes, eq(negociacoes.id, negociacao_parcelas.negociacao_id))
    .where(inArray(negociacoes.cobranca_id, chargeIds)) : [];
  const itemById = new Map(itemRows.map(row => [row.id, row]));
  const contractByCharge = new Map(receiptRows.map(row => [row.chargeId, row.contractId]));
  const chargeByItem = new Map(itemRows.map(row => [row.id, row.chargeId]));
  const chargeByParcel = new Map(negotiationRows.map(row => [row.parcelId, row.chargeId]));
  const sharesByItem = new Map<string, UnitShare[]>();
  for (const row of savedItemShares) {
    const list = sharesByItem.get(row.itemId) ?? [];
    list.push({ unidadeId: row.unitId, weight: cents(row.value) });
    sharesByItem.set(row.itemId, list);
  }
  const unitsByContract = new Map<string, Array<{ unitId: string; rent: string | null; unitName: string }>>();
  for (const row of contractUnits) {
    const list = unitsByContract.get(row.contractId) ?? [];
    list.push({ unitId: row.unitId, rent: row.rent, unitName: row.unitName });
    unitsByContract.set(row.contractId, list);
  }
  const fallbackNoted = new Set<string>();
  const sharesForItem = (itemId: string, chargeId: string, contractId: string): UnitShare[] | null => {
    const saved = sharesByItem.get(itemId);
    if (saved?.length) return saved;
    const contractShares = unitsByContract.get(contractId) ?? [];
    if (contractShares.length === 1) return [{ unidadeId: contractShares[0]!.unitId, weight: 10_000 }];
    if (contractShares.length > 1 && contractShares.every(unit => unit.rent != null && cents(unit.rent) > 0)) {
      const weights = contractShares.map(unit => ({ key: unit.unitId, weight: cents(unit.rent!) }));
      const normalized = allocateCents(10_000, weights).map(row => ({ unidadeId: row.key, weight: row.value }));
      if (!fallbackNoted.has(chargeId)) {
        fallbackNoted.add(chargeId);
        addWarning(warnings, `Cobrança antiga ${chargeId} usa a divisão atual do aluguel por unidade; confira o demonstrativo antes de fechar.`);
      }
      return normalized;
    }
    addWarning(blockers, `O contrato ${contractId} precisa ter o aluguel definido para cada unidade para atribuir recebimentos parciais.`);
    return null;
  };
  const allItemShares = new Map<string, UnitShare[] | null>();
  for (const item of itemRows) {
    const contractId = contractByCharge.get(item.chargeId);
    if (contractId) allItemShares.set(item.id, sharesForItem(item.id, item.chargeId, contractId));
  }
  const chargeShareWeights = new Map<string, UnitShare[] | null>();
  for (const chargeId of chargeIds) {
    const chargeItems = itemRows.filter(item => item.chargeId === chargeId);
    const weightMap = new Map<string, number>();
    let hasUnknown = false;
    for (const item of chargeItems) {
      const shares = allItemShares.get(item.id);
      if (!shares) { hasUnknown = true; continue; }
      for (const share of allocateCents(cents(item.value), shares.map(row => ({ key: row.unidadeId, weight: row.weight })))) {
        weightMap.set(share.key, (weightMap.get(share.key) ?? 0) + Math.abs(share.value));
      }
    }
    chargeShareWeights.set(chargeId, weightMap.size ? [...weightMap].map(([unidadeId, weight]) => ({ unidadeId, weight })) : hasUnknown ? null : []);
  }
  const allocationsByReceipt = new Map<string, typeof allocations>();
  for (const row of allocations) {
    const list = allocationsByReceipt.get(row.receiptId) ?? [];
    list.push(row);
    allocationsByReceipt.set(row.receiptId, list);
  }
  let totalReceitasCents = 0;
  for (const receipt of receiptRows) {
    const amount = cents(receipt.valorRecebido) || cents(receipt.valor);
    const sign = receipt.estornoDeId ? -1 : 1;
    const cash = sign * amount;
    totalReceitasCents += cash;
    const receiptAllocations = allocationsByReceipt.get(receipt.id) ?? [];
    const targetsForReceipt = receiptAllocations.map(row => ({
      key: row.itemId ? `item:${row.itemId}` : `charge:${chargeByParcel.get(row.installmentId!) ?? receipt.chargeId}`,
      weight: cents(row.value), itemId: row.itemId,
      chargeId: row.itemId ? chargeByItem.get(row.itemId) ?? receipt.chargeId : chargeByParcel.get(row.installmentId!) ?? receipt.chargeId,
    }));
    const receiptSplits = targetsForReceipt.length
      ? allocateCents(Math.abs(cash), targetsForReceipt.map(row => ({ key: row.key, weight: row.weight })))
      : allocateCents(Math.abs(cash), [{ key: `charge:${receipt.chargeId}`, weight: 1 }]);
    for (const portion of receiptSplits) {
      const allocation = targetsForReceipt.find(row => row.key === portion.key);
      const chargeId = allocation?.chargeId ?? receipt.chargeId;
      const item = allocation?.itemId ? itemById.get(allocation.itemId) : undefined;
      const unitShares = item ? allItemShares.get(item.id) : chargeShareWeights.get(chargeId);
      const paymentSlice = sign * Math.abs(portion.value);
      if (unitShares?.length) {
        const pieces = allocateCents(paymentSlice, unitShares.map(row => ({ key: row.unidadeId, weight: row.weight })));
        const contractId = contractByCharge.get(chargeId);
        const unitNames = new Map((contractId ? unitsByContract.get(contractId) ?? [] : []).map(unit => [unit.unitId, unit.unitName]));
        for (const piece of pieces) {
          const target = ensureTarget('unidade', receipt.propertyId, receipt.propertyName, piece.key, unitNames.get(piece.key) ?? piece.key);
          target.receitasCents += piece.value;
          target.movimentos.push({ tipo: 'receita', descricao: item?.name ?? 'Recebimento de cobrança', referencia: receipt.codigo, data: receipt.cashDate, valorCents: piece.value });
        }
      } else {
        const target = ensureTarget('imovel', receipt.propertyId, receipt.propertyName, null, null);
        target.receitasCents += paymentSlice;
        target.movimentos.push({ tipo: 'receita', descricao: item?.name ?? 'Recebimento sem divisão por unidade', referencia: receipt.codigo, data: receipt.cashDate, valorCents: paymentSlice });
      }
    }
  }

  const paymentRows = await db.select({ id: pagamentos_despesa.id, despesaId: despesas.id, value: pagamentos_despesa.valor,
    data: pagamentos_despesa.data_pagamento, estornoDeId: pagamentos_despesa.estorno_de_id, description: despesas.descricao,
    codigo: despesas.codigo, origem: despesas.origem, allocationType: despesas.alocacao_tipo, allocationReference: despesas.alocacao_referencia,
    classPropertyId: despesa_classificacoes.imovel_id, classUnitId: despesa_classificacoes.unidade_id,
    workPropertyId: obras.imovel_id, workUnitId: obras.unidade_id })
    .from(pagamentos_despesa).innerJoin(despesas, eq(despesas.id, pagamentos_despesa.despesa_id))
    .leftJoin(despesa_classificacoes, eq(despesa_classificacoes.despesa_id, despesas.id))
    .leftJoin(obra_contratacoes, eq(obra_contratacoes.despesa_id, despesas.id)).leftJoin(obras, eq(obras.id, obra_contratacoes.obra_id))
    .where(and(gte(pagamentos_despesa.data_pagamento, start), lt(pagamentos_despesa.data_pagamento, end)))
    .orderBy(asc(pagamentos_despesa.data_pagamento), asc(pagamentos_despesa.id));
  const expenseIds = [...new Set(paymentRows.map(row => row.despesaId))];
  const expenseSplits = expenseIds.length ? await db.select({ expenseId: despesa_rateio_unidades.despesa_id,
    unitId: despesa_rateio_unidades.unidade_id, value: despesa_rateio_unidades.valor }).from(despesa_rateio_unidades)
    .where(inArray(despesa_rateio_unidades.despesa_id, expenseIds)) : [];
  const splitsByExpense = new Map<string, typeof expenseSplits>();
  for (const row of expenseSplits) { const list = splitsByExpense.get(row.expenseId) ?? []; list.push(row); splitsByExpense.set(row.expenseId, list); }
  const activePropertyRows = await db.select({ id: imoveis.id, code: imoveis.codigo, name: imoveis.nome }).from(imoveis);
  const activeUnitRows = await db.select({ id: unidades.id, code: unidades.codigo, name: unidades.nome, propertyId: unidades.imovel_id }).from(unidades);
  const propertyByReference = new Map(activePropertyRows.flatMap(row => [[row.id, row], [row.code, row]] as const));
  const unitByReference = new Map(activeUnitRows.flatMap(row => [[row.id, row], [row.code, row]] as const));
  let totalDespesasCents = 0;
  for (const payment of paymentRows) {
    const signed = (payment.estornoDeId ? -1 : 1) * cents(payment.value);
    totalDespesasCents += signed;
    let propertyId = payment.classPropertyId ?? payment.workPropertyId ?? null;
    let unitId = payment.classUnitId ?? payment.workUnitId ?? null;
    if (!propertyId && payment.allocationType) {
      const type = payment.allocationType.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (type.includes('imovel')) propertyId = propertyByReference.get(payment.allocationReference ?? '')?.id ?? null;
      if (type.includes('unidade')) {
        const unit = unitByReference.get(payment.allocationReference ?? '');
        if (unit) { propertyId = unit.propertyId; unitId = unit.id; }
      }
    }
    if (!propertyId) {
      addWarning(blockers, `A despesa ${payment.codigo ?? payment.despesaId} tem pagamento no período sem vínculo com imóvel ou unidade.`);
      continue;
    }
    const propertyName = activePropertyRows.find(row => row.id === propertyId)?.name ?? 'Imóvel';
    if (unitId) {
      const unit = activeUnitRows.find(row => row.id === unitId);
      const target = ensureTarget('unidade', propertyId, propertyName, unitId, unit?.name ?? unitId);
      target.despesasCents += signed;
      target.movimentos.push({ tipo: 'despesa', descricao: payment.description, referencia: payment.codigo ?? payment.despesaId, data: payment.data, valorCents: signed });
      continue;
    }
    const split = splitsByExpense.get(payment.despesaId) ?? [];
    if (split.length) {
      const pieces = allocateCents(signed, split.map(row => ({ key: row.unitId, weight: cents(row.value) })));
      for (const piece of pieces) {
        const unit = activeUnitRows.find(row => row.id === piece.key);
        const target = ensureTarget('unidade', propertyId, propertyName, piece.key, unit?.name ?? piece.key);
        target.despesasCents += piece.value;
        target.movimentos.push({ tipo: 'despesa', descricao: payment.description, referencia: payment.codigo ?? payment.despesaId, data: payment.data, valorCents: piece.value });
      }
    } else {
      const target = ensureTarget('imovel', propertyId, propertyName, null, null);
      target.despesasCents += signed;
      target.movimentos.push({ tipo: 'despesa', descricao: payment.description, referencia: payment.codigo ?? payment.despesaId, data: payment.data, valorCents: signed });
    }
  }

  const [previous] = await db.select({ competencia: rateio_fechamento_versoes.competencia, snapshot: rateio_fechamento_versoes.snapshot_json })
    .from(rateio_fechamento_versoes).where(lt(rateio_fechamento_versoes.competencia, period))
    .orderBy(desc(rateio_fechamento_versoes.competencia), desc(rateio_fechamento_versoes.versao)).limit(1);
  if (previous) {
    const snapshot = JSON.parse(previous.snapshot) as { alvos?: Array<Pick<Target, 'key' | 'tipo' | 'imovelId' | 'imovelNome' | 'unidadeId' | 'unidadeNome' | 'saldoNegativoSeguinteCents'>> };
    for (const prior of snapshot.alvos ?? []) {
      if (prior.saldoNegativoSeguinteCents >= 0) continue;
      const target = ensureTarget(prior.tipo, prior.imovelId, prior.imovelNome, prior.unidadeId, prior.unidadeNome);
      target.saldoAnteriorCents = prior.saldoNegativoSeguinteCents;
    }
  }

  const ruleRows = await db.select({ id: rateio_regras.id, tipo: rateio_regras.alvo_tipo, propertyId: rateio_regras.imovel_id,
    unitId: rateio_regras.unidade_id, from: rateio_regras.vigente_desde, until: rateio_regras.vigente_ate,
    partnerId: rateio_regra_socios.socio_id, partnerName: socios.nome, percent: rateio_regra_socios.percentual, order: rateio_regra_socios.ordem })
    .from(rateio_regras).leftJoin(rateio_regra_socios, eq(rateio_regra_socios.regra_id, rateio_regras.id))
    .leftJoin(socios, eq(socios.id, rateio_regra_socios.socio_id)).orderBy(asc(rateio_regras.vigente_desde), asc(rateio_regra_socios.ordem));
  const rules = new Map<string, { id: string; type: TargetKind; propertyId: string; unitId: string | null; from: string; until: string | null; partners: Array<{ id: string; name: string; percent: number; order: number }> }>();
  for (const row of ruleRows) {
    let rule = rules.get(row.id);
    if (!rule) { rule = { id: row.id, type: row.tipo as TargetKind, propertyId: row.propertyId, unitId: row.unitId, from: row.from, until: row.until, partners: [] }; rules.set(row.id, rule); }
    if (row.partnerId && row.partnerName && row.percent != null) rule.partners.push({ id: row.partnerId, name: row.partnerName, percent: cents(row.percent), order: row.order ?? 0 });
  }
  const activeRules = [...rules.values()].filter(rule => rule.from <= period && (!rule.until || period < rule.until));
  const partners = new Map<string, { socioId: string; socioNome: string; totalCents: number; itens: Array<{ alvoKey: string; alvoNome: string; valorCents: number; percentualCentesimos: number }> }>();
  for (const target of targets.values()) {
    target.resultadoCents = target.receitasCents - target.despesasCents;
    const hasActivity = target.receitasCents !== 0 || target.despesasCents !== 0 || target.saldoAnteriorCents < 0;
    const propertyRule = activeRules.filter(rule => rule.type === 'imovel' && rule.propertyId === target.imovelId).at(-1);
    const unitRule = target.unidadeId ? activeRules.filter(rule => rule.type === 'unidade' && rule.unitId === target.unidadeId).at(-1) : undefined;
    const rule = unitRule ?? propertyRule;
    target.regraId = rule?.id ?? null;
    const totalPercent = rule?.partners.reduce((sum, partner) => sum + partner.percent, 0) ?? 0;
    target.regraCompleta = Boolean(rule && rule.partners.length && totalPercent === 10_000);
    target.resultadoDisponivelCents = target.resultadoCents + target.saldoAnteriorCents;
    target.saldoNegativoSeguinteCents = Math.min(0, target.resultadoDisponivelCents);
    const distributable = Math.max(0, target.resultadoDisponivelCents);
    if (hasActivity && !target.regraCompleta) {
      addWarning(blockers, !rule
        ? `Cadastre uma regra de participação para ${target.unidadeNome ? `${target.imovelNome} · ${target.unidadeNome}` : target.imovelNome}.`
        : `Complete a regra de participação de ${target.unidadeNome ? `${target.imovelNome} · ${target.unidadeNome}` : target.imovelNome} até 100%.`);
    }
    const amounts = target.regraCompleta && distributable > 0
      ? allocateCents(distributable, rule!.partners.map(row => ({ key: row.id, weight: row.percent }))) : [];
    target.regraDistribuicoes = rule?.partners.map(partner => ({ socioId: partner.id, socioNome: partner.name,
      percentualCentesimos: partner.percent, valorCents: amounts.find(row => row.key === partner.id)?.value ?? 0 })) ?? [];
    for (const allocation of target.regraDistribuicoes) {
      const partner = partners.get(allocation.socioId) ?? { socioId: allocation.socioId, socioNome: allocation.socioNome, totalCents: 0, itens: [] };
      partner.totalCents += allocation.valorCents;
      partner.itens.push({ alvoKey: target.key, alvoNome: target.unidadeNome ? `${target.imovelNome} · ${target.unidadeNome}` : target.imovelNome,
        valorCents: allocation.valorCents, percentualCentesimos: allocation.percentualCentesimos });
      partners.set(allocation.socioId, partner);
    }
  }
  const alvos = [...targets.values()].sort((a, b) => a.imovelNome.localeCompare(b.imovelNome) || (a.unidadeNome ?? '').localeCompare(b.unidadeNome ?? ''));
  const receitasAlocadasCents = alvos.reduce((sum, target) => sum + target.receitasCents, 0);
  const despesasAlocadasCents = alvos.reduce((sum, target) => sum + target.despesasCents, 0);
  if (receitasAlocadasCents !== totalReceitasCents) addWarning(blockers, `Há diferença de ${money(totalReceitasCents - receitasAlocadasCents)} entre recebimentos do mês e receitas atribuídas a imóveis/unidades.`);
  if (despesasAlocadasCents !== totalDespesasCents) addWarning(blockers, `Há diferença de ${money(totalDespesasCents - despesasAlocadasCents)} entre pagamentos do mês e despesas atribuídas a imóveis/unidades.`);
  const [close] = await db.select({ version: rateio_fechamento_versoes.versao }).from(rateio_fechamento_versoes)
    .where(eq(rateio_fechamento_versoes.competencia, period)).orderBy(desc(rateio_fechamento_versoes.versao)).limit(1);
  return {
    competencia: period, geradaEm: new Date().toISOString(), estado: close ? 'fechado' : 'aberto', versaoFechamento: close?.version ?? null,
    totalReceitasCents, totalDespesasCents, resultadoCents: totalReceitasCents - totalDespesasCents,
    receitasAlocadasCents, despesasAlocadasCents, pendencias: [...blockers], avisos: [...warnings], alvos,
    socios: [...partners.values()].sort((a, b) => a.socioNome.localeCompare(b.socioNome)),
  };
}

function publicClose(row: { id: string; competencia: string; versao: number; motivo: string | null; created_at: string; total_receitas: string; total_despesas: string; resultado_liquido: string; snapshot_json: string }) {
  return { id: row.id, competencia: row.competencia, versao: row.versao, motivo: row.motivo, fechadoEm: row.created_at,
    totalReceitasCents: cents(row.total_receitas), totalDespesasCents: cents(row.total_despesas), resultadoCents: cents(row.resultado_liquido),
    demonstrativo: JSON.parse(row.snapshot_json) as Apuration };
}

export async function getApuration(period: string) {
  return withRead(async db => {
    const apuration = await calculate(db, period);
    const [close] = await db.select().from(rateio_fechamento_versoes).where(eq(rateio_fechamento_versoes.competencia, period))
      .orderBy(desc(rateio_fechamento_versoes.versao)).limit(1);
    return { ...apuration, fechamentoAtual: close ? publicClose(close) : null };
  });
}

export async function getCloseHistory(period: string) {
  return withRead(async db => {
    const rows = await db.select().from(rateio_fechamento_versoes).where(eq(rateio_fechamento_versoes.competencia, period)).orderBy(desc(rateio_fechamento_versoes.versao));
    return rows.map(publicClose);
  });
}

export async function closePeriod(period: string, motivo: string | null, context: WriteContext) {
  return withTransaction(context, async (db, audit) => {
    const [latest] = await db.select({ versao: rateio_fechamento_versoes.versao }).from(rateio_fechamento_versoes)
      .where(eq(rateio_fechamento_versoes.competencia, period)).orderBy(desc(rateio_fechamento_versoes.versao)).limit(1);
    if (latest && (!motivo || motivo.trim().length < 8)) throw new BusinessRuleError('Informe o motivo da correção com pelo menos 8 caracteres para criar uma nova versão do fechamento.');
    const apuration = await calculate(db, period);
    if (apuration.pendencias.length) throw new BusinessRuleError(`A apuração tem pendências que impedem o fechamento: ${apuration.pendencias.slice(0, 3).join(' ')}`);
    const version = (latest?.versao ?? 0) + 1;
    const [row] = await db.insert(rateio_fechamento_versoes).values({ competencia: period, versao: version,
      motivo: latest ? motivo!.trim() : (motivo?.trim() || null), snapshot_json: JSON.stringify({ ...apuration, estado: 'fechado', versaoFechamento: version }),
      total_receitas: money(apuration.totalReceitasCents), total_despesas: money(apuration.totalDespesasCents), resultado_liquido: money(apuration.resultadoCents),
      created_by: audit.created_by, }).returning();
    return publicClose(row!);
  });
}
