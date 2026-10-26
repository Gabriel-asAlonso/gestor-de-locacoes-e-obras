/**
 * Authentication flow: login → issue tokens; refresh → rotate; logout → revoke.
 * Only safe information is returned. Login failure is uniform (never reveals whether
 * the e-mail exists).
 */
import { findUserByEmail, findUserById, setPersonalPassword, type UsuarioRow } from '../users/users.service.ts';
import { toPublicUser, type PublicUser } from '../users/users.mapper.ts';
import { verifyPassword } from './password.ts';
import { credentialFingerprint, issueTokens, revokeToken, revokeSession, verifyRefreshToken } from './tokens.ts';
import { BusinessRuleError, ForbiddenError, UnauthorizedError } from '../common/errors.ts';
import type { ChangePasswordDto } from './dto.ts';
import { logger } from '../common/logger.ts';
import type { AuthenticatedUser, AuthTokenPayload } from '../common/types.ts';
import { ensureUserCanAccess } from './user-access.ts';
import { effectivePermissionsForUser } from '../permissions/permissions.service.ts';
import { EVENTS } from '../observability/event-codes.ts';

export interface SessionResponse {
  token: string;
  refreshToken: string;
  expiresAt: string;
  usuario: PublicUser;
  permissoes: string[];
}

async function buildSession(row: UsuarioRow, identity?: Pick<AuthTokenPayload, 'sid' | 'sessionExp'>): Promise<SessionResponse> {
  const tokens = await issueTokens({ id: row.id, perfilCodigo: row.papel_codigo, autorizacaoVersao: row.autorizacao_versao, credencial: credentialFingerprint(row.senha_hash) }, identity);
  return {
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
    usuario: toPublicUser(row),
    permissoes: await effectivePermissionsForUser(row),
  };
}

export async function login(email: string, senha: string): Promise<SessionResponse> {
  const row = await findUserByEmail(email);
  // Uniform failure regardless of whether the user exists or the password is wrong.
  if (!row || !(await verifyPassword(senha, row.senha_hash))) {
    logger.event('warn', 'authentication', EVENTS.AUTH_LOGIN_FAILED, 'Tentativa de login inválida.', { outcome: 'denied' });
    throw new UnauthorizedError('Credenciais inválidas.');
  }
  ensureUserCanAccess(row);
  logger.event('info', 'authentication', EVENTS.AUTH_LOGIN_SUCCEEDED, 'Usuário autenticado com sucesso.', { userId: row.id, outcome: 'success' });
  return buildSession(row);
}

export async function refresh(refreshToken: string): Promise<SessionResponse> {
  const payload = await verifyRefreshToken(refreshToken);
  const row = await findUserById(payload.sub);
  if (!row) throw new UnauthorizedError('Usuário não encontrado.');
  ensureUserCanAccess(row);
  // A new password ends every session, refresh tokens included.
  if (payload.cred !== credentialFingerprint(row.senha_hash)) throw new UnauthorizedError('A senha da conta foi alterada. Entre novamente.', 'AUTH_CREDENTIALS_CHANGED');
  if (!revokeToken(payload)) throw new UnauthorizedError('Token revogado.');
  logger.event('info', 'authentication', EVENTS.AUTH_TOKEN_REFRESHED, 'Token de sessão renovado.', { userId: row.id, outcome: 'success' });
  return buildSession(row, payload);
}

export async function logout(accessPayload: AuthTokenPayload, refreshToken?: string): Promise<void> {
  if (refreshToken) {
    try {
      const refreshPayload = await verifyRefreshToken(refreshToken);
      if (refreshPayload.sub !== accessPayload.sub || refreshPayload.sid !== accessPayload.sid) throw new ForbiddenError('Token não pertence à sessão atual.');
      revokeToken(refreshPayload);
    } catch (error) {
      // Already-invalid refresh tokens cannot recover a session; DB failures must propagate.
      if (!(error instanceof UnauthorizedError)) throw error;
    }
  }
  revokeSession(accessPayload);
  revokeToken(accessPayload);
  logger.event('info', 'authentication', EVENTS.AUTH_LOGOUT, 'Sessão encerrada.', { userId: accessPayload.sub, outcome: 'success' });
}

/**
 * Sets the account's personal password. With a provisional password the session itself
 * proves the provisional one was used; otherwise the current password is required. The
 * new hash ends every other session; the caller receives a fresh session in place.
 */
export async function changePassword(user: AuthenticatedUser, session: AuthTokenPayload, input: ChangePasswordDto): Promise<SessionResponse> {
  const row = await findUserById(user.id);
  if (!row) throw new UnauthorizedError('Usuário não encontrado.');
  if (!row.troca_senha_obrigatoria && !(input.senhaAtual && await verifyPassword(input.senhaAtual, row.senha_hash))) {
    throw new BusinessRuleError('A senha atual não confere.');
  }
  if (await verifyPassword(input.novaSenha, row.senha_hash)) throw new BusinessRuleError('A nova senha deve ser diferente da senha atual.');
  const updated = await setPersonalPassword(row.id, input.novaSenha);
  revokeToken(session);
  logger.event('info', 'authentication', EVENTS.AUTH_PASSWORD_CHANGED, 'Senha pessoal cadastrada.', { userId: row.id, outcome: 'success' });
  return buildSession(updated, session);
}

export function sessionInfo(user: AuthenticatedUser, permissoes: string[]): { usuario: AuthenticatedUser; permissoes: string[] } {
  return { usuario: user, permissoes };
}
