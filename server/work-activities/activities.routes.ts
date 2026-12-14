import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { activityBlockSchema, activityCreateSchema, activityParamsSchema, activityReprogramSchema, worksNestParamsSchema } from './dto.ts';
import { blockActivity, completeActivity, createActivity, listActivities, reprogramActivity } from './activities.service.ts';

// Montado em /obras/:obraId/atividades — o param obraId vem do caminho pai.
export const activitiesRoutes = new Hono<AppEnv>();
activitiesRoutes.use('*', requireAuth);
businessRoute(activitiesRoutes, 'GET', '/', PERMISSIONS.OBRAS_LER, { params: worksNestParamsSchema }, async (c, { params }) => c.json(await listActivities(params.obraId)));
businessRoute(activitiesRoutes, 'POST', '/', PERMISSIONS.OBRAS_EDITAR, { params: worksNestParamsSchema, body: activityCreateSchema }, async (c, { params, body }) => created(c, await createActivity(params.obraId, body, { actorId: c.get('user').id })));
businessRoute(activitiesRoutes, 'POST', '/:id/concluir', PERMISSIONS.OBRAS_EDITAR, { params: activityParamsSchema }, async (c, { params }) => { const p = params; return ok(c, await completeActivity(p.obraId, p.id, { actorId: c.get('user').id })); });
businessRoute(activitiesRoutes, 'POST', '/:id/bloquear', PERMISSIONS.OBRAS_EDITAR, { params: activityParamsSchema, body: activityBlockSchema }, async (c, { params, body }) => { const p = params; return ok(c, await blockActivity(p.obraId, p.id, body.motivo, { actorId: c.get('user').id })); });
businessRoute(activitiesRoutes, 'POST', '/:id/reprogramar', PERMISSIONS.OBRAS_EDITAR, { params: activityParamsSchema, body: activityReprogramSchema }, async (c, { params, body }) => { const p = params; return ok(c, await reprogramActivity(p.obraId, p.id, body, { actorId: c.get('user').id })); });
