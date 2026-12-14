import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { ValidationError } from '../common/errors.ts';
import { readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { journalCreateSchema, journalEntryParams, journalParams, journalQuerySchema, pendingCreateSchema } from './dto.ts';
import { addJournalFile, createJournalEntry, createPending, findJournalEntry, listJournal, listPending, resolvePending } from './journal.service.ts';

export const journalRoutes = new Hono<AppEnv>();
journalRoutes.use('*', requireAuth);
businessRoute(journalRoutes, 'GET', '/', PERMISSIONS.OBRAS_LER, { params: journalParams, query: journalQuerySchema }, async (c, { params, query }) => c.json(await listJournal(params.obraId, query)));
businessRoute(journalRoutes, 'GET', '/:id', PERMISSIONS.OBRAS_LER, { params: journalEntryParams }, async (c, { params }) => {
  const p = params; return ok(c, await findJournalEntry(p.obraId, p.id));
});
businessRoute(journalRoutes, 'POST', '/', PERMISSIONS.OBRAS_EDITAR, { params: journalParams, body: journalCreateSchema }, async (c, { params, body }) => created(c,
  await createJournalEntry(params.obraId, body, { actorId: c.get('user').id })));
journalRoutes.post('/:id/documentos', requirePermission(PERMISSIONS.DOCUMENTOS_GERIR), async (c) => {
  const p = readParams(c, journalEntryParams);
  const body = await c.req.parseBody();
  if (!(body.arquivo instanceof File)) throw new ValidationError('Informe um arquivo válido.');
  return created(c, await addJournalFile(p.obraId, p.id, body.arquivo, { actorId: c.get('user').id }));
});

export const pendingRoutes = new Hono<AppEnv>();
pendingRoutes.use('*', requireAuth);
businessRoute(pendingRoutes, 'GET', '/', PERMISSIONS.OBRAS_LER, { params: journalParams }, async (c, { params }) => c.json(await listPending(params.obraId)));
businessRoute(pendingRoutes, 'POST', '/', PERMISSIONS.OBRAS_EDITAR, { params: journalParams, body: pendingCreateSchema }, async (c, { params, body }) => created(c,
  await createPending(params.obraId, body, { actorId: c.get('user').id })));
businessRoute(pendingRoutes, 'POST', '/:id/resolver', PERMISSIONS.OBRAS_EDITAR, { params: journalEntryParams }, async (c, { params }) => {
  const p = params; return ok(c, await resolvePending(p.obraId, p.id, { actorId: c.get('user').id }));
});
