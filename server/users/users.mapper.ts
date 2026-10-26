/** Converts a DB row into safe views. senha_hash is never included. */
import type { AuthenticatedUser } from '../common/types.ts';
import type { UsuarioRow } from './users.service.ts';
import type { DomainCode } from '../../db/domains.ts';

export interface PublicUser {
  id: string;
  nome: string;
  email: string;
  perfilCodigo: string | null;
  status: DomainCode<'usuarioStatus'>;
  ativo: boolean;
  /** Who created the account; links a regular user to the Gestor that manages it. */
  createdBy: string | null;
  trocaSenhaObrigatoria: boolean;
  createdAt: string;
  updatedAt: string;
}

export function toPublicUser(row: UsuarioRow): PublicUser {
  return {
    id: row.id,
    nome: row.nome,
    email: row.email,
    perfilCodigo: row.papel_codigo,
    status: row.status,
    ativo: row.ativo,
    createdBy: row.created_by,
    trocaSenhaObrigatoria: row.troca_senha_obrigatoria,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toAuthenticatedUser(row: UsuarioRow): AuthenticatedUser {
  return {
    id: row.id,
    nome: row.nome,
    email: row.email,
    perfilCodigo: row.papel_codigo,
    status: row.status,
    ativo: row.ativo,
    autorizacaoVersao: row.autorizacao_versao,
    trocaSenhaObrigatoria: row.troca_senha_obrigatoria,
  };
}
