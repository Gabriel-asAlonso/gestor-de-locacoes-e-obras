import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { ok } from '../common/http.ts';
import { readJson, readParams, readQuery } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { issueIdSchema, issueListQuerySchema, issueResolveSchema } from './dto.ts';
import { listIssues, reopenIssue, resolveIssue } from './issues.service.ts';
import { GAP_ENTITY_PERMISSION, listRecordGaps, type GapEntity } from './gaps.service.ts';
import { hasPermission } from '../roles/roles.ts';

export const migrationIssuesRoutes = new Hono<AppEnv>();
migrationIssuesRoutes.use('*', requireAuth);
// Each record page shows its own gaps, so this only needs read access to that kind of record.
migrationIssuesRoutes.get('/cadastros-incompletos', async (c) => {
  const user = c.get('user');
  const granted = c.get('permissions');
  return c.json({ data: await listRecordGaps((entity: GapEntity) => hasPermission(user.perfilCodigo, granted, GAP_ENTITY_PERMISSION[entity])) });
});
migrationIssuesRoutes.get('/', requirePermission(PERMISSIONS.MIGRACOES_LER), async (c) => c.json(await listIssues(readQuery(c, issueListQuerySchema))));
migrationIssuesRoutes.post('/:id/resolver', requirePermission(PERMISSIONS.MIGRACOES_RESOLVER), async (c) =>
  ok(c, await resolveIssue(readParams(c, issueIdSchema).id, await readJson(c, issueResolveSchema), { actorId: c.get('user').id })));
migrationIssuesRoutes.post('/:id/reabrir', requirePermission(PERMISSIONS.MIGRACOES_RESOLVER), async (c) =>
  ok(c, await reopenIssue(readParams(c, issueIdSchema).id, { actorId: c.get('user').id })));
