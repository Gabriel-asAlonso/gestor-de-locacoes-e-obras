import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../common/types.ts';
import { collection, created, ok } from '../common/http.ts';
import { readJson, readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { expenseCreateSchema } from '../expenses/dto.ts';
import { countPendingIntake, discardIntake, intakeAttachmentPath, listPendingIntake, registerIntakeAsExpense } from './intake.service.ts';

const idSchema = z.object({ id: z.string().uuid() }).strict();
const discardSchema = z.object({ motivo: z.string().trim().min(1).max(1000) }).strict();

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
};

export const financialIntakeRoutes = new Hono<AppEnv>();
financialIntakeRoutes.use('*', requireAuth);

financialIntakeRoutes.get('/', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async (c) => collection(c, await listPendingIntake()));

financialIntakeRoutes.get('/count', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async (c) => ok(c, { count: await countPendingIntake() }));

financialIntakeRoutes.get('/:id/anexo', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async (c) => {
  const { id } = readParams(c, idSchema);
  const { path, fileName } = await intakeAttachmentPath(id);
  const bytes = await readFile(path);
  const safeName = fileName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/[\r\n"]/g, '_');
  return new Response(new Uint8Array(bytes), { headers: {
    'Content-Type': MIME_BY_EXT[extname(fileName).toLowerCase()] ?? 'application/octet-stream',
    'Content-Disposition': `inline; filename="${safeName}"`,
    'Cache-Control': 'private, no-store',
  } });
});

financialIntakeRoutes.post('/:id/cadastrar', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async (c) => {
  const { id } = readParams(c, idSchema);
  const body = await readJson(c, expenseCreateSchema);
  return created(c, await registerIntakeAsExpense(id, body, { actorId: c.get('user').id }));
});

financialIntakeRoutes.post('/:id/descartar', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async (c) => {
  const { id } = readParams(c, idSchema);
  const { motivo } = await readJson(c, discardSchema);
  return ok(c, await discardIntake(id, motivo, { actorId: c.get('user').id }));
});
