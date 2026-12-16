import { assertSchemaReady } from '../server/database/connection.ts';
import { ingestFinancialEmails } from '../server/financial-intake/intake.service.ts';

try {
  await assertSchemaReady();
  const result = await ingestFinancialEmails();
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (result.falhas) process.exitCode = 1;
} catch (error) {
  process.stderr.write(`Ingestão de boletos por e-mail falhou: ${error instanceof Error ? error.message : 'falha desconhecida'}\n`);
  process.exitCode = 1;
}
