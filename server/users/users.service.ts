/**
 * Users data access. Reads/writes go through the audited db/ layer. Only fields that
 * exist in the modelled `usuarios` table are used. `perfil_codigo` is retained only as
 * a compatibility column; `papel_codigo` is the authoritative role for authorization.
 */
import { eq, sql } from 'drizzle-orm';
import { usuarios } from '../../db/schema.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import { hashPassword } from '../auth/password.ts';
import { ConflictError } from '../common/errors.ts';
import type { DomainCode } from '../../db/domains.ts';

export type UsuarioRow = typeof usuarios.$inferSelect;

export interface CreateUserInput {
  nome: string;
  email: string;
  senha: string;
  papelCodigo?: DomainCode<'papelUsuario'>;
  /** Legacy bootstrap input; `administrador` is mapped to the Master role. */
  perfilCodigo?: string | null;
  status?: DomainCode<'usuarioStatus'>;
  /** Compatibility input while older administrative callers still send `ativo`. */
  ativo?: boolean;
}

const normalizedEmail = (email: string) => email.trim().toLowerCase();

export async function findUserByEmail(email: string): Promise<UsuarioRow | null> {
  const rows = await withRead((db) =>
    db.select().from(usuarios).where(sql`lower(trim(${usuarios.email})) = ${normalizedEmail(email)}`).limit(1),
  );
  return rows[0] ?? null;
}

export async function findUserById(id: string): Promise<UsuarioRow | null> {
  const rows = await withRead((db) => db.select().from(usuarios).where(eq(usuarios.id, id)).limit(1));
  return rows[0] ?? null;
}

/** Personal password chosen by the account owner: clears the provisional flag. */
export async function setPersonalPassword(id: string, senha: string): Promise<UsuarioRow> {
  const senha_hash = await hashPassword(senha);
  return withTransaction({ actorId: id, reason: 'Cadastro de senha pessoal', category: 'audit', module: 'usuarios' }, async (db, audit) => {
    const rows = await db.update(usuarios).set({
      senha_hash, troca_senha_obrigatoria: false,
      autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1`, updated_at: audit.updated_at, updated_by: audit.updated_by,
    }).where(eq(usuarios.id, id)).returning();
    return rows[0]!;
  });
}

export async function masterExists(): Promise<boolean> {
  const rows = await withRead((db) => db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.papel_codigo, 'master')).limit(1));
  return rows.length > 0;
}

/**
 * Creates a user through an audited transaction. `context` carries the acting user
 * (actorId) or a system process name for bootstrap. Duplicate e-mail → 409.
 */
export async function createUser(input: CreateUserInput, context: WriteContext): Promise<UsuarioRow> {
  const status = input.status ?? (input.ativo === true ? 'ativo' : input.ativo === false ? 'inativo' : 'pendente');
  const ativo = status === 'ativo';
  const papelCodigo = input.papelCodigo ?? (input.perfilCodigo === 'administrador' ? 'master' : 'usuario');
  if (input.ativo !== undefined && input.ativo !== ativo) {
    throw new Error('Status e indicador de atividade do usuário são incompatíveis.');
  }
  if (papelCodigo === 'master' && await masterExists()) throw masterConflict();
  const senha_hash = await hashPassword(input.senha);
  try {
    const rows = await withTransaction(context, async (db, audit) =>
      db
        .insert(usuarios)
        .values({
          nome: input.nome.trim(),
          email: input.email.trim(),
          senha_hash,
          perfil_codigo: ativo ? 'administrador' : null,
          papel_codigo: papelCodigo,
          status,
          ativo,
          created_by: audit.created_by,
          updated_by: audit.updated_by,
        })
        .returning(),
    );
    return rows[0]!;
  } catch (err) {
    throw translateUserConflict(err);
  }
}

const masterConflict = () => new ConflictError('Já existe uma conta Master. Ela é única no sistema.');

/** Maps the unique indexes of `usuarios` (e-mail, single Master) to business conflicts. */
export function translateUserConflict(err: unknown): unknown {
  const message = uniqueViolationMessage(err);
  if (message === null) return err;
  if (/papel_codigo|usuarios_master_unico/i.test(message)) return masterConflict();
  return new ConflictError('Já existe um usuário com este e-mail.', [
    { field: 'email', rule: 'unico', message: 'E-mail já cadastrado.' },
  ]);
}

/** Drizzle wraps the driver error, so walk the `cause` chain to find the SQLite message. */
function uniqueViolationMessage(err: unknown): string | null {
  let current: unknown = err;
  for (let depth = 0; depth < 6 && current; depth += 1) {
    const message = current instanceof Error ? current.message : String(current);
    if (/unique constraint failed/i.test(message)) return message;
    current = current instanceof Error ? (current as { cause?: unknown }).cause : undefined;
  }
  return null;
}
