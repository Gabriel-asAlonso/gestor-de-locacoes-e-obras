import type { UserStatus } from '../../services/api-client';

export type UserLevel = 'master' | 'gestor' | 'usuario';

export interface AccessUser {
  id: string;
  nome: string;
  email: string;
  perfilCodigo: string | null;
  status: UserStatus;
  ativo: boolean;
  /** Who created the account: links a regular user to the Gestor that manages it. */
  createdBy: string | null;
  /** Provisional password pending: the owner must set a personal one on the next login. */
  trocaSenhaObrigatoria: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PermissionColumn = 'ver' | 'criar' | 'editar';

export interface PermissionAction {
  code: string;
  label: string;
}

/** One row of the access matrix: a resource and the actions it supports. */
export interface PermissionResource {
  id: string;
  label: string;
  actions: Partial<Record<PermissionColumn, PermissionAction>>;
  /** Actions outside Ver/Criar/Editar (pagar, estornar...). */
  extras?: PermissionAction[];
}

export interface PermissionModule {
  id: string;
  label: string;
  resources: PermissionResource[];
}
