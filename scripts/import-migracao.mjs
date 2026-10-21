// Importa um lote de dados do cliente (cadastros + pendências de migração) no banco de DATABASE_PATH.
// Uso: npm run db:import -- [arquivo.json] [--apply]
// Sem --apply apenas simula e mostra o que seria criado ou reaproveitado.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { databasePath, openSqlite } from '../db/local.ts';
import { importBatch } from '../server/migration-issues/import-batch.ts';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const file = resolve(args.find((arg) => !arg.startsWith('--')) ?? 'migracao/dados/lote-cliente-2026-10.json');

try {
  const sqlite = openSqlite();
  try {
    const ready = sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='migracao_pendencias'").get();
    if (!ready) throw new Error('Banco sem a migration 0014 (migracao_pendencias). Aplique as migrations antes de importar.');
  } finally { sqlite.close(); }
  const batch = JSON.parse(readFileSync(file, 'utf8'));
  const report = await importBatch(batch, { apply, context: { system: `migracao:${batch.lote}`, reason: 'Importação de dados do cliente' } });
  const count = (entity, action) => report.passos.filter((step) => step.entidade === entity && step.acao === action).length;
  console.log(`Banco: ${databasePath()}`);
  console.log(`Lote: ${report.lote} — ${apply ? 'APLICADO' : 'SIMULAÇÃO (use --apply para gravar)'}`);
  for (const entity of ['carteira', 'imovel', 'unidade', 'locatario', 'contrato', 'profissional', 'obra']) {
    console.log(`  ${entity.padEnd(12)} criar: ${String(count(entity, 'criar')).padStart(3)}  atualizar: ${count(entity, 'atualizar')}  já existentes: ${count(entity, 'existente')}`);
  }
  console.log(`  pendências ${JSON.stringify(report.pendencias)}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
