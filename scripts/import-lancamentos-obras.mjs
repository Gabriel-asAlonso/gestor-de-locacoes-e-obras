// Importa o histórico de pagamentos das obras (planilhas do cliente) no banco de DATABASE_PATH.
// Uso: node --env-file-if-exists=.env scripts/import-lancamentos-obras.mjs <arquivo.json> [--apply]
// Sem --apply apenas simula e mostra o que seria criado.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { databasePath, openSqlite } from '../db/local.ts';
import { importWorkLedger } from '../server/migration-issues/import-work-ledger.ts';
import { workFinance } from '../server/work-finance/finance.service.ts';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const file = args.find((arg) => !arg.startsWith('--'));

try {
  if (!file) throw new Error('Informe o arquivo do lote.');
  const batch = JSON.parse(readFileSync(resolve(file), 'utf8'));
  const report = await importWorkLedger(batch, { apply, context: { system: `migracao:${batch.lote}`, reason: 'Importação de pagamentos das obras' } });
  console.log(`Banco: ${databasePath()}`);
  console.log(`Lote: ${report.lote} — ${apply ? 'APLICADO' : 'SIMULAÇÃO (use --apply para gravar)'}${report.jaAplicado ? ' — já aplicado antes; lançamentos não foram repetidos' : ''}`);
  console.log(`  fornecedores novos: ${report.fornecedores.novos}; já existentes: ${report.fornecedores.existentes}`);
  for (const work of report.obras) {
    console.log(`  ${work.codigo} ${work.titulo}: ${work.contratacoes} contratações, ${work.pagamentos} pagamentos, pago ${work.pago}, saldo ${work.saldo}`);
  }
  console.log(`  pendências ${JSON.stringify(report.pendencias)}`);
  const sqlite = openSqlite();
  const works = (() => {
    try { return sqlite.prepare('SELECT id, codigo FROM obras ORDER BY codigo').all(); } finally { sqlite.close(); }
  })();
  for (const work of works) {
    const finance = await workFinance(work.id);
    console.log(`  financeiro ${work.codigo}: contratado ${finance.fornecedoresContratado}, pago ${finance.fornecedoresPago}, pendente ${finance.fornecedoresPendente}, ajustes ${finance.ajustesLiquidos}, aportes ${finance.aportesRecebidos}, caixa ${finance.caixaDisponivel}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
