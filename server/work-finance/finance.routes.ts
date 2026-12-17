import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { readJson, readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { adjustmentCreateSchema, adjustmentParams, adjustmentReverseSchema, workFinanceParams } from './dto.ts';
import { createAdjustment, listAdjustments, reverseAdjustment, workFinance } from './finance.service.ts';

export const financeRoutes = new Hono<AppEnv>();
financeRoutes.use('*', requireAuth);
businessRoute(financeRoutes, 'GET', '/', PERMISSIONS.OBRAS_LER, { params: workFinanceParams }, async (c, { params }) => ok(c, await workFinance(params.obraId)));
businessRoute(financeRoutes, 'GET', '/ajustes-caixa', PERMISSIONS.OBRAS_LER, { params: workFinanceParams }, async (c, { params }) => c.json(await listAdjustments(params.obraId)));
businessRoute(financeRoutes, 'POST', '/ajustes-caixa', PERMISSIONS.OBRAS_EDITAR, { params: workFinanceParams, body: adjustmentCreateSchema }, async (c, { params, body }) => created(c, await createAdjustment(params.obraId, body, { actorId: c.get('user').id })));
financeRoutes.post('/ajustes-caixa/:id/estornar', requirePermission(PERMISSIONS.OBRAS_EDITAR), async (c) => {
  const params = readParams(c, adjustmentParams);
  return ok(c, await reverseAdjustment(params.obraId, params.id, (await readJson(c, adjustmentReverseSchema)).motivo, { actorId: c.get('user').id }));
});
