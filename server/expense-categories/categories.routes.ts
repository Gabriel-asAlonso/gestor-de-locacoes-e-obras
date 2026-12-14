import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../common/types.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { listExpenseCategories } from './categories.service.ts';

const querySchema = z.object({ search: z.string().trim().max(200).optional() }).strict();

export const expenseCategoriesRoutes = new Hono<AppEnv>();
expenseCategoriesRoutes.use('*', requireAuth);
businessRoute(expenseCategoriesRoutes, 'GET', '/', PERMISSIONS.CATEGORIAS_DESPESA_LER, { query: querySchema }, async (c, { query }) => c.json(await listExpenseCategories(query.search)));
