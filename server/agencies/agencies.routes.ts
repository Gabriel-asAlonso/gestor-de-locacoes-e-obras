import { businessRoute } from '../modules/business-routes.ts';
// Imobiliárias: read (auxiliary data for locatários) + create (Grupo 3). Edit/inactivate remain later.
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { NotFoundError } from '../common/errors.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { agencyCreateSchema, agencyIdSchema, agencyListQuerySchema, createAgency, findAgency, listAgencies } from './agencies.service.ts';

export const agenciesRoutes = new Hono<AppEnv>();
agenciesRoutes.use('*', requireAuth);
businessRoute(agenciesRoutes, 'GET', '/', PERMISSIONS.IMOBILIARIAS_LER, { query: agencyListQuerySchema }, async (c, { query }) => c.json(await listAgencies(query)));
businessRoute(agenciesRoutes, 'GET', '/:id', PERMISSIONS.IMOBILIARIAS_LER, { params: agencyIdSchema }, async (c, { params }) => { const row = await findAgency(params.id); if (!row) throw new NotFoundError('Imobiliária não encontrada.'); return ok(c, row); });
businessRoute(agenciesRoutes, 'POST', '/', PERMISSIONS.IMOBILIARIAS_CRIAR, { body: agencyCreateSchema }, async (c, { body }) => created(c, await createAgency(body, { actorId: c.get('user').id })));
