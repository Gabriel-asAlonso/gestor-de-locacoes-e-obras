import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { allocationCreateSchema, allocationParamsSchema, worksNestParamsSchema } from './dto.ts';
import { createAllocation, listTeam, removeAllocation } from './team.service.ts';

// Montado em /obras/:obraId/equipe.
export const workTeamRoutes = new Hono<AppEnv>();
workTeamRoutes.use('*', requireAuth);
businessRoute(workTeamRoutes, 'GET', '/', PERMISSIONS.OBRAS_LER, { params: worksNestParamsSchema }, async (c, { params }) => c.json(await listTeam(params.obraId)));
businessRoute(workTeamRoutes, 'POST', '/', PERMISSIONS.OBRAS_EDITAR, { params: worksNestParamsSchema, body: allocationCreateSchema }, async (c, { params, body }) => created(c, await createAllocation(params.obraId, body, { actorId: c.get('user').id })));
workTeamRoutes.delete('/:id', requirePermission(PERMISSIONS.OBRAS_EDITAR), async (c) => { const p = readParams(c, allocationParamsSchema); return ok(c, await removeAllocation(p.obraId, p.id, { actorId: c.get('user').id })); });
