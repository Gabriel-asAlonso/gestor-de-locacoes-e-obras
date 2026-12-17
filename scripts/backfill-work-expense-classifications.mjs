/**
 * Classify expenses already linked to a work under the property (and optional unit)
 * explicitly linked to that work. This uses existing foreign-key relationships only.
 * Usage: node --env-file-if-exists=.env scripts/backfill-work-expense-classifications.mjs [--apply]
 */
import { eq } from 'drizzle-orm';
import { despesa_classificacoes, despesas, obra_contratacoes, obras, unidades } from '../db/schema.ts';
import { withRead, withTransaction } from '../server/database/connection.ts';

const apply = process.argv.includes('--apply');
const systemContext = { system: 'migracao:classificacao-despesas-obras', reason: 'Classificação histórica por vínculo da obra' };

async function inspect(db) {
  const rows = await db.select({
    expenseId: despesas.id,
    workCode: obras.codigo,
    propertyId: obras.imovel_id,
    unitId: obras.unidade_id,
    unitPropertyId: unidades.imovel_id,
    classifiedPropertyId: despesa_classificacoes.imovel_id,
    classifiedUnitId: despesa_classificacoes.unidade_id,
  }).from(obra_contratacoes)
    .innerJoin(obras, eq(obras.id, obra_contratacoes.obra_id))
    .innerJoin(despesas, eq(despesas.id, obra_contratacoes.despesa_id))
    .leftJoin(unidades, eq(unidades.id, obras.unidade_id))
    .leftJoin(despesa_classificacoes, eq(despesa_classificacoes.despesa_id, despesas.id));

  const candidates = [];
  const conflicts = [];
  const existing = [];
  for (const row of rows) {
    if (row.unitId && row.unitPropertyId !== row.propertyId) {
      conflicts.push({ workCode: row.workCode, reason: 'unidade pertence a outro imóvel' });
      continue;
    }
    if (row.classifiedPropertyId) {
      if (row.classifiedPropertyId === row.propertyId && (row.classifiedUnitId ?? null) === (row.unitId ?? null)) existing.push(row);
      else conflicts.push({ workCode: row.workCode, reason: 'despesa já classificada em outro imóvel/unidade' });
      continue;
    }
    candidates.push(row);
  }
  return { candidates, conflicts, existing };
}

function summarize({ candidates, conflicts, existing }) {
  const porObra = {};
  for (const row of candidates) porObra[row.workCode] = (porObra[row.workCode] ?? 0) + 1;
  return { aplicado: false, novasClassificacoes: candidates.length, jaCorretas: existing.length, conflitos: conflicts.length, porObra };
}

if (!apply) {
  const report = await withRead(inspect);
  console.log(JSON.stringify(summarize(report)));
} else {
  const report = await withTransaction(systemContext, async (db, audit) => {
    const plan = await inspect(db);
    if (plan.conflicts.length) throw new Error(`Classificação interrompida: ${plan.conflicts.length} conflito(s) exigem revisão.`);
    for (const row of plan.candidates) {
      await db.insert(despesa_classificacoes).values({
        despesa_id: row.expenseId,
        imovel_id: row.propertyId,
        unidade_id: row.unitId,
        created_by: audit.created_by,
        updated_by: audit.updated_by,
      });
    }
    return summarize(plan);
  });
  console.log(JSON.stringify({ ...report, aplicado: true }));
}
