import { ApiError } from './api-client';
import { apiClient } from './auth.service';
import type { AccessUser } from '../components/access-management/access-management.types';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isStatus = (value: unknown): value is AccessUser['status'] => ['pendente', 'ativo', 'rejeitado', 'inativo'].includes(String(value));
const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');

function validateUser(value: unknown): AccessUser {
  if (!isObject(value) || typeof value.id !== 'string' || typeof value.nome !== 'string' || typeof value.email !== 'string'
    || !(typeof value.perfilCodigo === 'string' || value.perfilCodigo === null) || !isStatus(value.status)
    || typeof value.ativo !== 'boolean' || !(typeof value.createdBy === 'string' || value.createdBy === null)
    || typeof value.trocaSenhaObrigatoria !== 'boolean'
    || typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') {
    throw new ApiError('Resposta inválida ao carregar usuários.', 502, 'RESPOSTA_INVALIDA');
  }
  return value as unknown as AccessUser;
}

export interface UserAccess {
  perfilCodigo: string;
  permissoes: string[];
}

export interface ListedUser {
  user: AccessUser;
  permissoes: string[];
}

function validateAccess(value: unknown): UserAccess {
  if (!isObject(value) || typeof value.perfilCodigo !== 'string' || !isStringList(value.permissoes)) {
    throw new ApiError('Resposta inválida ao carregar permissões.', 502, 'RESPOSTA_INVALIDA');
  }
  return value as unknown as UserAccess;
}

function validateListed(value: unknown): ListedUser {
  const { permissoes, ...user } = isObject(value) ? value : {};
  if (!isStringList(permissoes)) throw new ApiError('Resposta inválida ao carregar usuários.', 502, 'RESPOSTA_INVALIDA');
  return { user: validateUser(user), permissoes };
}

const json = (body?: object, method = 'POST'): RequestInit => ({ method, body: body ? JSON.stringify(body) : undefined });
const userPath = (userId: string, suffix = '') => `/users/${encodeURIComponent(userId)}${suffix}`;

export interface NewUserInput {
  nome: string;
  email: string;
  senha: string;
  papel: 'usuario' | 'gestor';
}

export interface UserChanges {
  nome?: string;
  email?: string;
  papel?: 'usuario' | 'gestor';
}

export const userAccessService = {
  async list(): Promise<ListedUser[]> {
    const response = await apiClient.request<unknown>('/users');
    if (!isObject(response) || !Array.isArray(response.data)) throw new ApiError('Resposta inválida ao carregar usuários.', 502, 'RESPOSTA_INVALIDA');
    return response.data.map(validateListed);
  },
  async create(input: NewUserInput): Promise<AccessUser> {
    return validateUser(await apiClient.request<unknown>('/users', json(input)));
  },
  async update(userId: string, changes: UserChanges): Promise<AccessUser> {
    return validateUser(await apiClient.request<unknown>(userPath(userId), json(changes, 'PATCH')));
  },
  async resetPassword(userId: string, senha: string): Promise<AccessUser> {
    return validateUser(await apiClient.request<unknown>(userPath(userId, '/password-reset'), json({ senha })));
  },
  async permissions(userId: string): Promise<UserAccess> {
    return validateAccess(await apiClient.request<unknown>(userPath(userId, '/permissions')));
  },
  async savePermissions(userId: string, permissoes: string[]): Promise<UserAccess> {
    return validateAccess(await apiClient.request<unknown>(userPath(userId, '/permissions'), json({ permissoes }, 'PUT')));
  },
  async approve(userId: string, permissoes: string[]): Promise<AccessUser> {
    return validateUser(await apiClient.request<unknown>(userPath(userId, '/approve'), json({ permissoes })));
  },
  async reject(userId: string): Promise<AccessUser> {
    return validateUser(await apiClient.request<unknown>(userPath(userId, '/reject'), json()));
  },
  async deactivate(userId: string): Promise<AccessUser> {
    return validateUser(await apiClient.request<unknown>(userPath(userId, '/deactivate'), json()));
  },
  async activate(userId: string): Promise<AccessUser> {
    return validateUser(await apiClient.request<unknown>(userPath(userId, '/activate'), json()));
  },
};
