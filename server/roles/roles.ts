/**
 * Hybrid authorization policy with three levels:
 * - master: the single structural account; expands to every stable permission.
 * - gestor: created only by Master; manages the users it created (structural
 *   user-management permissions) plus the delegable grants Master gave it.
 * - usuario: only explicit delegable grants from usuario_permissoes.
 * User-management permissions never come from grants, so a regular user can never
 * reach account management. Callers use only these helpers and never infer access
 * from an e-mail or credential.
 */
import { ALL_PERMISSIONS, DELEGABLE_PERMISSION_SET, PERMISSIONS } from '../permissions/permissions.ts';

const WILDCARD = '*';

/** Pending public registrations stay with Master, so Gestor gets no approve/reject. */
const GESTOR_PERMISSIONS = [
  PERMISSIONS.USUARIOS_LER, PERMISSIONS.USUARIOS_CRIAR, PERMISSIONS.USUARIOS_EDITAR,
  PERMISSIONS.USUARIOS_ATIVAR, PERMISSIONS.USUARIOS_INATIVAR,
  PERMISSIONS.PERMISSOES_LER, PERMISSIONS.PERMISSOES_EDITAR,
];

const ROLE_POLICY: Readonly<Record<string, ReadonlySet<string>>> = {
  master: new Set([WILDCARD]),
  gestor: new Set(GESTOR_PERMISSIONS),
  usuario: new Set(),
};

export const SUPPORTED_ROLES = Object.keys(ROLE_POLICY);

export function roleExists(perfil: string | null | undefined): boolean {
  return typeof perfil === 'string' && perfil in ROLE_POLICY;
}

export function isMasterRole(papel: string | null | undefined): boolean {
  return papel === 'master';
}

export function isGestorRole(papel: string | null | undefined): boolean {
  return papel === 'gestor';
}

export function hasPermission(papel: string | null | undefined, granted: Iterable<string>, permission: string): boolean {
  if (!papel) return false;
  const set = ROLE_POLICY[papel];
  if (!set) return false;
  if (set.has(WILDCARD) || set.has(permission)) return true;
  return DELEGABLE_PERMISSION_SET.has(permission) && new Set(granted).has(permission);
}

/** Concrete effective permission list for login, /auth/me and request guards. */
export function permissionsFor(papel: string | null | undefined, granted: Iterable<string> = []): string[] {
  if (!papel) return [];
  const set = ROLE_POLICY[papel];
  if (!set) return [];
  if (set.has(WILDCARD)) return [...ALL_PERMISSIONS];
  return [...new Set([...set, ...[...granted].filter(code => DELEGABLE_PERMISSION_SET.has(code))])].sort();
}
