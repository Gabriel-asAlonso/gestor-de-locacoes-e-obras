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
import { contractCreateSchema, contractIdSchema, contractListQuerySchema, contractPatchSchema, propertyWithContractCreateSchema } from './dto.ts';
import { createContract, createPropertyWithUnitsAndContract, findContract, listContracts, updateContract } from './contracts.service.ts';
import { addLinkedDocument, listLinkedDocuments, retireLinkedDocument } from '../documents/documents.service.ts';

export const contractsRoutes = new Hono<AppEnv>();
contractsRoutes.use('*', requireAuth);
businessRoute(contractsRoutes, 'GET', '/', PERMISSIONS.CONTRATOS_LER, { query: contractListQuerySchema }, async (c, { query }) => c.json(await listContracts(query)));
businessRoute(contractsRoutes, 'GET', '/:id', PERMISSIONS.CONTRATOS_LER, { params: contractIdSchema }, async (c, { params }) => { const row = await findContract(params.id); if (!row) throw new NotFoundError('Contrato não encontrado.'); return ok(c, row); });
businessRoute(contractsRoutes, 'POST', '/', PERMISSIONS.CONTRATOS_CRIAR, { body: contractCreateSchema }, async (c, { body }) => created(c, await createContract(body, { actorId: c.get('user').id })));
businessRoute(contractsRoutes, 'POST', '/com-imovel', PERMISSIONS.CONTRATOS_CRIAR, { body: propertyWithContractCreateSchema }, async (c, { body }) => {
  // Implantação completa: além de contratos:criar, exige criar imóveis e unidades (tudo numa só transação).
  for (const permission of [PERMISSIONS.IMOVEIS_CRIAR, PERMISSIONS.UNIDADES_CRIAR]) {
    if (!hasPermission(c.get('user').perfilCodigo, c.get('permissions'), permission)) throw new ForbiddenError('Você não possui permissão para cadastrar imóveis e unidades.');
  }
  return created(c, await createPropertyWithUnitsAndContract(body, { actorId: c.get('user').id }));
});
businessRoute(contractsRoutes, 'PATCH', '/:id', PERMISSIONS.CONTRATOS_EDITAR, { params: contractIdSchema, body: contractPatchSchema }, async (c, { params, body }) => ok(c, await updateContract(params.id, body, { actorId: c.get('user').id })));
contractsRoutes.get('/:id/documentos', requirePermission(PERMISSIONS.CONTRATOS_LER), async (c) => c.json(await listLinkedDocuments({ kind: 'contrato', id: readParams(c, contractIdSchema).id })));
contractsRoutes.post('/:id/documentos', requirePermission(PERMISSIONS.CONTRATOS_EDITAR), async (c) => { const { id } = readParams(c, contractIdSchema); const body = await c.req.parseBody(); if (!(body.arquivo instanceof File)) throw new ValidationError('Informe um arquivo válido.'); return created(c, await addLinkedDocument({ kind: 'contrato', id }, body.arquivo, { actorId: c.get('user').id })); });
contractsRoutes.delete('/:id/documentos/:documentId', requirePermission(PERMISSIONS.CONTRATOS_EDITAR), async (c) => { const params = readParams(c, z.object({ id: z.string().uuid(), documentId: z.string().uuid() }).strict()); await retireLinkedDocument({ kind: 'contrato', id: params.id }, params.documentId, { actorId: c.get('user').id }); return noContent(c); });
