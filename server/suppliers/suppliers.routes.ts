import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { NotFoundError } from '../common/errors.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { supplierCreateSchema, supplierIdSchema, supplierListQuerySchema } from './dto.ts';
import { createSupplier, findSupplier, listSuppliers } from './suppliers.service.ts';

export const suppliersRoutes = new Hono<AppEnv>();
suppliersRoutes.use('*', requireAuth);
businessRoute(suppliersRoutes, 'GET', '/', PERMISSIONS.FORNECEDORES_LER, { query: supplierListQuerySchema }, async (c, { query }) => c.json(await listSuppliers(query)));
businessRoute(suppliersRoutes, 'GET', '/:id', PERMISSIONS.FORNECEDORES_LER, { params: supplierIdSchema }, async (c, { params }) => { const row = await findSupplier(params.id); if (!row) throw new NotFoundError('Fornecedor não encontrado.'); return ok(c, row); });
businessRoute(suppliersRoutes, 'POST', '/', PERMISSIONS.FORNECEDORES_CRIAR, { body: supplierCreateSchema }, async (c, { body }) => created(c, await createSupplier(body, { actorId: c.get('user').id })));
