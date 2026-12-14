import { businessRoute } from '../modules/business-routes.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { created, ok } from '../common/http.ts';
import { readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { contributionCreateSchema, contributionPaymentSchema, cotaParamsSchema, participationPatchSchema, partnerCreateSchema, socioParamsSchema, worksNestParamsSchema } from './dto.ts';
import { addPartner, createContribution, editParticipation, listContributions, listPartners, registerContributionPayment, removePartner } from './partners.service.ts';

// Montado em /obras/:obraId/socios — participação societária versionada (E27).
export const workPartnersRoutes = new Hono<AppEnv>();
workPartnersRoutes.use('*', requireAuth);
businessRoute(workPartnersRoutes, 'GET', '/', PERMISSIONS.SOCIOS_LER, { params: worksNestParamsSchema }, async (c, { params }) => c.json(await listPartners(params.obraId)));
businessRoute(workPartnersRoutes, 'POST', '/', PERMISSIONS.SOCIOS_GERIR, { params: worksNestParamsSchema, body: partnerCreateSchema }, async (c, { params, body }) => created(c, await addPartner(params.obraId, body, { actorId: c.get('user').id })));
businessRoute(workPartnersRoutes, 'PATCH', '/:socioId', PERMISSIONS.SOCIOS_GERIR, { params: socioParamsSchema, body: participationPatchSchema }, async (c, { params, body }) => { const p = params; return ok(c, await editParticipation(p.obraId, p.socioId, body, { actorId: c.get('user').id })); });
workPartnersRoutes.delete('/:socioId', requirePermission(PERMISSIONS.SOCIOS_GERIR), async (c) => { const p = readParams(c, socioParamsSchema); return ok(c, await removePartner(p.obraId, p.socioId, { actorId: c.get('user').id })); });

// Montado em /obras/:obraId/aportes — aportes, cotas (rateio) e pagamentos (E29–E32).
export const workContributionsRoutes = new Hono<AppEnv>();
workContributionsRoutes.use('*', requireAuth);
businessRoute(workContributionsRoutes, 'GET', '/', PERMISSIONS.APORTES_LER, { params: worksNestParamsSchema }, async (c, { params }) => c.json(await listContributions(params.obraId)));
businessRoute(workContributionsRoutes, 'POST', '/', PERMISSIONS.APORTES_REGISTRAR, { params: worksNestParamsSchema, body: contributionCreateSchema }, async (c, { params, body }) => created(c, await createContribution(params.obraId, body, { actorId: c.get('user').id })));
businessRoute(workContributionsRoutes, 'POST', '/:aporteId/cotas/:cotaId/pagamentos', PERMISSIONS.APORTES_PAGAR, { params: cotaParamsSchema, body: contributionPaymentSchema }, async (c, { params, body }) => { const p = params; return created(c, await registerContributionPayment(p.obraId, p.aporteId, p.cotaId, body, { actorId: c.get('user').id })); });
