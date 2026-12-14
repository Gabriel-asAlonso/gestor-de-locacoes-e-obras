import { businessRoute } from '../modules/business-routes.ts';
import { ValidationError } from '../common/errors.ts';
import { addLinkedDocument, listLinkedDocuments } from '../documents/documents.service.ts';
import { assertContract, assertContractPayment } from './contracts.service.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { readJson, readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { contractCreateSchema, contractParamsSchema, contractPaymentParamsSchema, contractPaymentSchema, contractReversalSchema, worksNestParamsSchema } from './dto.ts';
import { createContract, listContracts, registerContractPayment, reverseContractPayment } from './contracts.service.ts';
import { expenseSupplierSchema } from '../expenses/dto.ts';
import { updateContractSupplier } from './contracts.service.ts';

// Montado em /obras/:obraId/contratacoes.
export const workContractsRoutes = new Hono<AppEnv>();
workContractsRoutes.use('*', requireAuth);
businessRoute(workContractsRoutes, 'GET', '/', PERMISSIONS.OBRAS_LER, { params: worksNestParamsSchema }, async (c, { params }) => c.json(await listContracts(params.obraId)));
businessRoute(workContractsRoutes, 'PATCH', '/:id', PERMISSIONS.DESPESAS_CRIAR, { params: contractParamsSchema, body: expenseSupplierSchema }, async (c, { params, body }) => { const p = params; return ok(c, await updateContractSupplier(p.obraId, p.id, body.fornecedorId, { actorId: c.get('user').id })); });
businessRoute(workContractsRoutes, 'POST', '/', PERMISSIONS.DESPESAS_CRIAR, { params: worksNestParamsSchema, body: contractCreateSchema }, async (c, { params, body }) => created(c, await createContract(params.obraId, body, { actorId: c.get('user').id })));
businessRoute(workContractsRoutes, 'POST', '/:id/pagamentos', PERMISSIONS.DESPESAS_PAGAR, { params: contractParamsSchema, body: contractPaymentSchema }, async (c, { params, body }) => { const p = params; return created(c, await registerContractPayment(p.obraId, p.id, body, { actorId: c.get('user').id })); });
workContractsRoutes.post('/:id/pagamentos/:pagId/estornar', requirePermission(PERMISSIONS.DESPESAS_ESTORNAR), async (c) => { const p = readParams(c, contractPaymentParamsSchema); return ok(c, await reverseContractPayment(p.obraId, p.id, p.pagId, (await readJson(c, contractReversalSchema)).motivo, { actorId: c.get('user').id })); });

// Documentos permanecem vinculados à despesa ou ao pagamento da obra.
workContractsRoutes.get('/:id/documentos', requirePermission(PERMISSIONS.OBRAS_LER), async c => { const p=readParams(c,contractParamsSchema); await assertContract(p.obraId,p.id); return c.json(await listLinkedDocuments({kind:'despesa',id:p.id})); });
workContractsRoutes.post('/:id/documentos', requirePermission(PERMISSIONS.DESPESAS_CRIAR), async c => { const p=readParams(c,contractParamsSchema); await assertContract(p.obraId,p.id); const body=await c.req.parseBody(); if (!(body.arquivo instanceof File)) throw new ValidationError('Informe um arquivo válido.'); return created(c,await addLinkedDocument({kind:'despesa',id:p.id},body.arquivo,{actorId:c.get('user').id})); });
workContractsRoutes.get('/:id/pagamentos/:pagId/documentos', requirePermission(PERMISSIONS.OBRAS_LER), async c => { const p=readParams(c,contractPaymentParamsSchema); await assertContractPayment(p.obraId,p.id,p.pagId); return c.json(await listLinkedDocuments({kind:'pagamento_despesa',id:p.pagId})); });
workContractsRoutes.post('/:id/pagamentos/:pagId/documentos', requirePermission(PERMISSIONS.DESPESAS_PAGAR), async c => { const p=readParams(c,contractPaymentParamsSchema); await assertContractPayment(p.obraId,p.id,p.pagId); const body=await c.req.parseBody(); if (!(body.arquivo instanceof File)) throw new ValidationError('Informe um arquivo válido.'); return created(c,await addLinkedDocument({kind:'pagamento_despesa',id:p.pagId},body.arquivo,{actorId:c.get('user').id})); });
