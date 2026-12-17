import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { NotFoundError } from '../common/errors.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { portfolioCreateSchema, portfolioIdSchema, portfolioListQuerySchema, portfolioPatchSchema } from './dto.ts';
import { createPortfolio, findPortfolio, listPortfolios, updatePortfolio } from './portfolios.service.ts';

export const portfoliosRoutes = new Hono<AppEnv>();
portfoliosRoutes.use('*', requireAuth);
businessRoute(portfoliosRoutes, 'GET', '/', PERMISSIONS.CARTEIRAS_LER, { query: portfolioListQuerySchema }, async (c, { query }) => c.json(await listPortfolios(query)));
businessRoute(portfoliosRoutes, 'GET', '/:id', PERMISSIONS.CARTEIRAS_LER, { params: portfolioIdSchema }, async (c, { params }) => { const row = await findPortfolio(params.id); if (!row) throw new NotFoundError('Carteira não encontrada.'); return ok(c, row); });
businessRoute(portfoliosRoutes, 'POST', '/', PERMISSIONS.CARTEIRAS_CRIAR, { body: portfolioCreateSchema }, async (c, { body }) => created(c, await createPortfolio(body, { actorId: c.get('user').id })));
businessRoute(portfoliosRoutes, 'PATCH', '/:id', PERMISSIONS.CARTEIRAS_EDITAR, { params: portfolioIdSchema, body: portfolioPatchSchema }, async (c, { params, body }) => ok(c, await updatePortfolio(params.id, body, { actorId: c.get('user').id })));
