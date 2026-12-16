import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../common/types.ts';
import { created, noContent, ok } from '../common/http.ts';
import { ForbiddenError, NotFoundError, ValidationError } from '../common/errors.ts';
import { readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { hasPermission } from '../roles/roles.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { propertyCreateSchema, propertyIdSchema, propertyListQuerySchema, propertyPatchSchema, propertyWithUnitsCreateSchema } from './dto.ts';
import { createProperty, createPropertyWithUnits, findProperty, listProperties, updateProperty } from './properties.service.ts';
import { addPropertyDocument, listPropertyDocuments, PROPERTY_DOCUMENT_TOPICS, retirePropertyDocument } from '../documents/documents.service.ts';

export const propertiesRoutes = new Hono<AppEnv>();
propertiesRoutes.use('*', requireAuth);
businessRoute(propertiesRoutes, 'GET', '/', PERMISSIONS.IMOVEIS_LER, { query: propertyListQuerySchema }, async (c, { query }) => c.json(await listProperties(query)));
businessRoute(propertiesRoutes, 'GET', '/:id', PERMISSIONS.IMOVEIS_LER, { params: propertyIdSchema }, async (c, { params }) => { const row = await findProperty(params.id); if (!row) throw new NotFoundError('Imóvel não encontrado.'); return ok(c, row); });
businessRoute(propertiesRoutes, 'POST', '/', PERMISSIONS.IMOVEIS_CRIAR, { body: propertyCreateSchema }, async (c, { body }) => created(c, await createProperty(body, { actorId: c.get('user').id })));
businessRoute(propertiesRoutes, 'POST', '/com-unidades', PERMISSIONS.IMOVEIS_CRIAR, { body: propertyWithUnitsCreateSchema }, async (c, { body }) => {
  // Criar unidades junto exige também a permissão de unidades, não só a de imóveis.
  if (!hasPermission(c.get('user').perfilCodigo, c.get('permissions'), PERMISSIONS.UNIDADES_CRIAR)) throw new ForbiddenError('Você não possui permissão para cadastrar unidades.');
  return created(c, await createPropertyWithUnits(body, { actorId: c.get('user').id }));
});
businessRoute(propertiesRoutes, 'PATCH', '/:id', PERMISSIONS.IMOVEIS_EDITAR, { params: propertyIdSchema, body: propertyPatchSchema }, async (c, { params, body }) => ok(c, await updateProperty(params.id, body, { actorId: c.get('user').id })));
propertiesRoutes.get('/:id/documentos', requirePermission(PERMISSIONS.IMOVEIS_LER), async (c) => {
  const { id } = readParams(c, propertyIdSchema);
  return c.json(await listPropertyDocuments(id));
});
propertiesRoutes.post('/:id/documentos', requirePermission(PERMISSIONS.IMOVEIS_EDITAR), async (c) => {
  const { id } = readParams(c, propertyIdSchema);
  const body = await c.req.parseBody();
  const topic = z.enum(PROPERTY_DOCUMENT_TOPICS).safeParse(body.topico);
  if (!topic.success || !(body.arquivo instanceof File)) throw new ValidationError('Informe o tópico e um arquivo válido.');
  return created(c, await addPropertyDocument(id, topic.data, body.arquivo, { actorId: c.get('user').id }));
});
propertiesRoutes.delete('/:id/documentos/:documentId', requirePermission(PERMISSIONS.IMOVEIS_EDITAR), async (c) => {
  const params = readParams(c, z.object({ id: z.string().uuid(), documentId: z.string().uuid() }).strict());
  await retirePropertyDocument(params.id, params.documentId, { actorId: c.get('user').id });
  return noContent(c);
});
