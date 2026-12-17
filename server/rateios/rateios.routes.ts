import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { ok } from '../common/http.ts';
import { readJson, readParams, readQuery } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { apurationQuerySchema, closeHistoryParamsSchema, closePeriodSchema, expenseIdSchema, expenseUnitSplitSchema, propertyIdSchema, rateioRuleCreateSchema } from './dto.ts';
import { getConfiguration, listPropertyExpenses, saveExpenseUnitSplit, saveRule } from './rateios.service.ts';
import { closePeriod, getApuration, getCloseHistory } from './apuracao.service.ts';

export const rateiosRoutes = new Hono<AppEnv>();
rateiosRoutes.use('*', requireAuth);
rateiosRoutes.get('/apuracao', requirePermission(PERMISSIONS.RATEIOS_LER), async c => ok(c, await getApuration(readQuery(c, apurationQuerySchema).competencia)));
rateiosRoutes.post('/fechamentos', requirePermission(PERMISSIONS.RATEIOS_GERIR), async c => {
  const input = await readJson(c, closePeriodSchema);
  return ok(c, await closePeriod(input.competencia, input.motivo, { actorId: c.get('user').id,
    reason: input.motivo ?? 'Fechamento mensal', module: 'rateios' }));
});
rateiosRoutes.get('/fechamentos/:competencia', requirePermission(PERMISSIONS.RATEIOS_LER), async c => ok(c,
  await getCloseHistory(readParams(c, closeHistoryParamsSchema).competencia)));
rateiosRoutes.get('/configuracoes', requirePermission(PERMISSIONS.RATEIOS_LER), async c => ok(c, await getConfiguration()));
rateiosRoutes.post('/regras', requirePermission(PERMISSIONS.RATEIOS_GERIR), async c => ok(c, await saveRule(
  await readJson(c, rateioRuleCreateSchema), { actorId: c.get('user').id, reason: 'Salvar regra de participação', module: 'rateios' },
)));
rateiosRoutes.get('/imoveis/:imovelId/despesas', requirePermission(PERMISSIONS.RATEIOS_LER), async c => ok(c, {
  data: await listPropertyExpenses(readParams(c, propertyIdSchema).imovelId),
}));
rateiosRoutes.put('/despesas/:despesaId/unidades', requirePermission(PERMISSIONS.RATEIOS_GERIR), async c => ok(c, await saveExpenseUnitSplit(
  readParams(c, expenseIdSchema).despesaId, await readJson(c, expenseUnitSplitSchema),
  { actorId: c.get('user').id, reason: 'Distribuir despesa entre unidades', module: 'rateios' },
)));
