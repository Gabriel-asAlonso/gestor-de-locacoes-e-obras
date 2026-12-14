import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../common/types.ts';
import { created, noContent, ok } from '../common/http.ts';
import { NotFoundError, ValidationError } from '../common/errors.ts';
import { readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { tenantCreateSchema, tenantIdSchema, tenantListQuerySchema, tenantPatchSchema } from './dto.ts';
import { createTenant, findTenant, listTenants, updateTenant } from './tenants.service.ts';
import { addLinkedDocument, listLinkedDocuments, retireLinkedDocument } from '../documents/documents.service.ts';

export const tenantsRoutes = new Hono<AppEnv>();
tenantsRoutes.use('*', requireAuth);
businessRoute(tenantsRoutes, 'GET', '/', PERMISSIONS.LOCATARIOS_LER, { query: tenantListQuerySchema }, async (c, { query }) => c.json(await listTenants(query)));
businessRoute(tenantsRoutes, 'GET', '/:id', PERMISSIONS.LOCATARIOS_LER, { params: tenantIdSchema }, async (c, { params }) => { const row = await findTenant(params.id); if (!row) throw new NotFoundError('Locatário não encontrado.'); return ok(c, row); });
businessRoute(tenantsRoutes, 'POST', '/', PERMISSIONS.LOCATARIOS_CRIAR, { body: tenantCreateSchema }, async (c, { body }) => created(c, await createTenant(body, { actorId: c.get('user').id })));
businessRoute(tenantsRoutes, 'PATCH', '/:id', PERMISSIONS.LOCATARIOS_EDITAR, { params: tenantIdSchema, body: tenantPatchSchema }, async (c, { params, body }) => {
  const expected = c.req.header('If-Match');
  if (expected !== undefined && !/^"[^"]+"$/.test(expected)) throw new ValidationError('A versão informada para o cadastro é inválida.');
  return ok(c, await updateTenant(params.id, body, { actorId: c.get('user').id }, expected?.slice(1, -1)));
});
tenantsRoutes.get('/:id/documentos', requirePermission(PERMISSIONS.LOCATARIOS_LER), async (c) => c.json(await listLinkedDocuments({ kind: 'locatario', id: readParams(c, tenantIdSchema).id })));
tenantsRoutes.post('/:id/documentos', requirePermission(PERMISSIONS.LOCATARIOS_EDITAR), async (c) => { const { id } = readParams(c, tenantIdSchema); const body = await c.req.parseBody(); if (!(body.arquivo instanceof File)) throw new ValidationError('Informe um arquivo válido.'); return created(c, await addLinkedDocument({ kind: 'locatario', id }, body.arquivo, { actorId: c.get('user').id })); });
tenantsRoutes.delete('/:id/documentos/:documentId', requirePermission(PERMISSIONS.LOCATARIOS_EDITAR), async (c) => { const params = readParams(c, z.object({ id: z.string().uuid(), documentId: z.string().uuid() }).strict()); await retireLinkedDocument({ kind: 'locatario', id: params.id }, params.documentId, { actorId: c.get('user').id }); return noContent(c); });
