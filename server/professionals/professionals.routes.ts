import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { NotFoundError } from '../common/errors.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { createProfessional, findProfessional, listProfessionals, professionalCreateSchema, professionalIdSchema, professionalListQuerySchema } from './professionals.service.ts';

export const professionalsRoutes = new Hono<AppEnv>();
professionalsRoutes.use('*', requireAuth);
businessRoute(professionalsRoutes, 'GET', '/', PERMISSIONS.PROFISSIONAIS_LER, { query: professionalListQuerySchema }, async (c, { query }) => c.json(await listProfessionals(query)));
businessRoute(professionalsRoutes, 'GET', '/:id', PERMISSIONS.PROFISSIONAIS_LER, { params: professionalIdSchema }, async (c, { params }) => { const row = await findProfessional(params.id); if (!row) throw new NotFoundError('Profissional não encontrado.'); return ok(c, row); });
businessRoute(professionalsRoutes, 'POST', '/', PERMISSIONS.PROFISSIONAIS_CRIAR, { body: professionalCreateSchema }, async (c, { body }) => created(c, await createProfessional(body, { actorId: c.get('user').id })));
