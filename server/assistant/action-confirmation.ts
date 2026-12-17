import { createHmac, timingSafeEqual } from 'node:crypto';
import { ConflictError, ForbiddenError, ValidationError } from '../common/errors.ts';
import { loadConfig } from '../config/env.ts';
import { propertyCreateSchema, type PropertyCreateDto } from '../properties/dto.ts';
import { portfolioCreateSchema, type PortfolioCreateDto } from '../portfolios/dto.ts';

const ACTION = 'property.create';
const TOKEN_LIFETIME_MS = 5 * 60_000;
type Claims = { subject: string; action: typeof ACTION; expiresAt: number; payload: PropertyCreateDto };
const PORTFOLIO_ACTION = 'portfolio.create';
type PortfolioClaims = { subject: string; action: typeof PORTFOLIO_ACTION; expiresAt: number; payload: PortfolioCreateDto };

function signature(body: string) {
  const secret = loadConfig().JWT_SECRET;
  return createHmac('sha256', secret).update(body).digest('base64url');
}

export function issuePropertyCreateConfirmation(actorId: string, payload: PropertyCreateDto) {
  const body = Buffer.from(JSON.stringify({ subject: actorId, action: ACTION, expiresAt: Date.now() + TOKEN_LIFETIME_MS, payload } satisfies Claims)).toString('base64url');
  return `${body}.${signature(body)}`;
}

export function verifyPropertyCreateConfirmation(token: string, actorId: string) {
  const [body, suppliedSignature, extra] = token.split('.');
  if (!body || !suppliedSignature || extra) throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  const expected = Buffer.from(signature(body));
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); }
  catch { throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.'); }
  if (!claims || typeof claims !== 'object') throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  const value = claims as Record<string, unknown>;
  if (value.subject !== actorId) throw new ForbiddenError('Esta confirmação pertence a outra conta.');
  if (value.action !== ACTION || typeof value.expiresAt !== 'number') throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  if (value.expiresAt < Date.now()) throw new ConflictError('A confirmação expirou. Revise os dados novamente antes de salvar.');
  const payload = propertyCreateSchema.safeParse(value.payload);
  if (!payload.success) throw new ValidationError('Os dados da confirmação não são válidos. Prepare o cadastro novamente.');
  return payload.data;
}

export function issuePortfolioCreateConfirmation(actorId: string, payload: PortfolioCreateDto) {
  const body = Buffer.from(JSON.stringify({ subject: actorId, action: PORTFOLIO_ACTION, expiresAt: Date.now() + TOKEN_LIFETIME_MS, payload } satisfies PortfolioClaims)).toString('base64url');
  return `${body}.${signature(body)}`;
}

export function verifyPortfolioCreateConfirmation(token: string, actorId: string) {
  const [body, suppliedSignature, extra] = token.split('.');
  if (!body || !suppliedSignature || extra) throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  const expected = Buffer.from(signature(body));
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); }
  catch { throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.'); }
  if (!claims || typeof claims !== 'object') throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  const value = claims as Record<string, unknown>;
  if (value.subject !== actorId) throw new ForbiddenError('Esta confirmação pertence a outra conta.');
  if (value.action !== PORTFOLIO_ACTION || typeof value.expiresAt !== 'number') throw new ValidationError('A confirmação expirou ou é inválida. Prepare o cadastro novamente.');
  if (value.expiresAt < Date.now()) throw new ConflictError('A confirmação expirou. Revise os dados novamente antes de salvar.');
  const payload = portfolioCreateSchema.safeParse(value.payload);
  if (!payload.success) throw new ValidationError('Os dados da confirmação não são válidos. Prepare o cadastro novamente.');
  return payload.data;
}
