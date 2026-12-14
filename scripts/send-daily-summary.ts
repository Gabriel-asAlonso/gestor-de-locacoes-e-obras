import { assertSchemaReady } from '../server/database/connection.ts';
import { sendDailyFinancialSummaries } from '../server/email/daily-summary.service.ts';

try {
  await assertSchemaReady();
  const result = await sendDailyFinancialSummaries();
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (result.falhas) process.exitCode = 1;
} catch (error) {
  process.stderr.write(`Resumo financeiro diário falhou: ${error instanceof Error ? error.message : 'falha desconhecida'}\n`);
  process.exitCode = 1;
}
