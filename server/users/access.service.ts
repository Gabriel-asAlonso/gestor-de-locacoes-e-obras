/**
 * Account management under the three-level policy (see server/roles/roles.ts).
 * Master sees and manages every account except its own. A Gestor sees and manages
 * only the regular users it created (`created_by`, immutable and written by the
 * audited transaction); any other account answers 404 so its existence is not revealed.
 */
import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { usuario_permissoes, usuarios } from '../../db/schema.ts';
import type { DomainCode } from '../../db/domains.ts';
import type { AuthenticatedUser } from '../common/types.ts';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../common/errors.ts';
import { withRead, withTransaction } from '../database/connection.ts';
import { DELEGABLE_PERMISSION_SET } from '../permissions/permissions.ts';
import { permissionsFor, isMasterRole } from '../roles/roles.ts';
import { hashPassword } from '../auth/password.ts';
import { translateUserConflict, type UsuarioRow } from './users.service.ts';
import type { CreateUserDto, UpdateUserDto } from './dto.ts';

const uniqueSorted = (codes: Iterable<string>) => [...new Set(codes)].sort();

function ensureDelegablePermissions(codes: readonly string[]): void {
  if (codes.some(code => !DELEGABLE_PERMISSION_SET.has(code))) throw new BusinessRuleError('A solicitação contém uma permissão que não pode ser concedida.');
}

/** A Gestor's scope: regular users it created itself. */
const ownedBy = (actor: AuthenticatedUser, target: UsuarioRow) => target.papel_codigo === 'usuario' && target.created_by === actor.id;

export function canViewUser(actor: AuthenticatedUser, target: UsuarioRow): boolean {
  return isMasterRole(actor.perfilCodigo) || ownedBy(actor, target);
}

function ensureCanManageTarget(actor: AuthenticatedUser, target: UsuarioRow): void {
  if (actor.id === target.id) throw new ForbiddenError('Você não pode alterar as permissões, o nível ou o status da própria conta.');
  if (isMasterRole(target.papel_codigo)) throw new ForbiddenError('A conta Master não pode ser alterada por esta operação.');
}

function ensureDelegable(actor: AuthenticatedUser, actorPermissions: readonly string[], requested: readonly string[]): void {
  ensureDelegablePermissions(requested);
  if (isMasterRole(actor.perfilCodigo)) return;
  const allowed = new Set(actorPermissions);
  if (requested.some(code => !allowed.has(code))) throw new ForbiddenError('Você tentou conceder uma permissão que não possui.');
}

async function visibleTargetOrFail(actor: AuthenticatedUser, id: string): Promise<UsuarioRow> {
  const rows = await withRead(db => db.select().from(usuarios).where(eq(usuarios.id, id)).limit(1));
  const target = rows[0];
  if (!target || !canViewUser(actor, target)) throw new NotFoundError('Usuário não encontrado.');
  return target;
}

export async function listVisibleUsers(actor: AuthenticatedUser, status?: DomainCode<'usuarioStatus'>): Promise<UsuarioRow[]> {
  const filters: SQL[] = [];
  if (status) filters.push(eq(usuarios.status, status));
  if (!isMasterRole(actor.perfilCodigo)) filters.push(eq(usuarios.created_by, actor.id), eq(usuarios.papel_codigo, 'usuario'));
  return withRead(db => db.select().from(usuarios).where(filters.length ? and(...filters) : undefined).orderBy(usuarios.created_at));
}

/** Visible accounts with their effective permissions, read in one query for the management list. */
export async function listVisibleUsersWithAccess(actor: AuthenticatedUser, status?: DomainCode<'usuarioStatus'>): Promise<Array<{ row: UsuarioRow; permissoes: string[] }>> {
  const rows = await listVisibleUsers(actor, status);
  const ids = rows.map(row => row.id);
  const grants = ids.length ? await withRead(db => db.select({ userId: usuario_permissoes.usuario_id, code: usuario_permissoes.permissao_codigo })
    .from(usuario_permissoes).where(inArray(usuario_permissoes.usuario_id, ids))) : [];
  const byUser = new Map<string, string[]>();
  for (const grant of grants) byUser.set(grant.userId, [...(byUser.get(grant.userId) ?? []), grant.code]);
  return rows.map(row => ({ row, permissoes: permissionsFor(row.papel_codigo, byUser.get(row.id) ?? []) }));
}

export async function findVisibleUser(actor: AuthenticatedUser, id: string): Promise<UsuarioRow> {
  return visibleTargetOrFail(actor, id);
}

/** Administrative creation: active account with a provisional password, linked to its creator, with initial grants in the same transaction. */
export async function createManagedUser(input: CreateUserDto, actor: AuthenticatedUser, actorPermissions: readonly string[]): Promise<UsuarioRow> {
  if (input.papel === 'gestor' && !isMasterRole(actor.perfilCodigo)) throw new ForbiddenError('Somente o Master pode criar gestores.');
  ensureDelegable(actor, actorPermissions, input.permissoes);
  const permissions = uniqueSorted(input.permissoes);
  const senha_hash = await hashPassword(input.senha);
  try {
    return await withTransaction({ actorId: actor.id, reason: 'Cadastro administrativo de usuário', category: 'audit', module: 'usuarios' }, async (db, audit) => {
      const rows = await db.insert(usuarios).values({
        nome: input.nome.trim(), email: input.email.trim(), senha_hash, perfil_codigo: 'administrador', papel_codigo: input.papel,
        status: 'ativo', ativo: true, troca_senha_obrigatoria: true, created_by: audit.created_by, updated_by: audit.updated_by,
      }).returning();
      const row = rows[0]!;
      if (permissions.length) await db.insert(usuario_permissoes).values(permissions.map(code => ({ usuario_id: row.id, permissao_codigo: code, concedida_por: actor.id })));
      return row;
    });
  } catch (error) {
    throw translateUserConflict(error);
  }
}

/** Name/e-mail for any managed account; the level (usuario ↔ gestor) only by Master. */
export async function updateManagedUser(id: string, input: UpdateUserDto, actor: AuthenticatedUser): Promise<UsuarioRow> {
  const target = await visibleTargetOrFail(actor, id);
  ensureCanManageTarget(actor, target);
  const roleChanged = input.papel !== undefined && input.papel !== target.papel_codigo;
  if (roleChanged && !isMasterRole(actor.perfilCodigo)) throw new ForbiddenError('Somente o Master pode alterar o nível de acesso.');
  if (roleChanged && target.status === 'pendente') throw new BusinessRuleError('Aprove a solicitação antes de alterar o nível de acesso.');
  try {
    return await withTransaction({ actorId: actor.id, reason: roleChanged ? 'Alteração do nível de acesso' : 'Edição de dados do usuário', category: 'audit', module: 'usuarios' }, async (db, audit) => {
      const rows = await db.update(usuarios).set({
        ...(input.nome !== undefined ? { nome: input.nome.trim() } : {}),
        ...(input.email !== undefined ? { email: input.email.trim() } : {}),
        ...(roleChanged ? { papel_codigo: input.papel, autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1` } : {}),
        updated_at: audit.updated_at, updated_by: audit.updated_by,
      }).where(eq(usuarios.id, id)).returning();
      return rows[0]!;
    });
  } catch (error) {
    throw translateUserConflict(error);
  }
}

/**
 * Administrative reset (forgotten password): a new provisional password replaces the old
 * one, every session of the account ends (new hash + authorization version) and the owner
 * must set a personal password on the next login. Same scope as any other management action.
 */
export async function resetUserPassword(id: string, senha: string, actor: AuthenticatedUser): Promise<UsuarioRow> {
  const target = await visibleTargetOrFail(actor, id);
  ensureCanManageTarget(actor, target);
  if (target.status !== 'ativo' && target.status !== 'inativo') throw new BusinessRuleError('Somente contas ativas ou inativas podem ter a senha redefinida.');
  const senha_hash = await hashPassword(senha);
  return withTransaction({ actorId: actor.id, reason: 'Redefinição administrativa de senha', category: 'audit', module: 'usuarios' }, async (db, audit) => {
    const rows = await db.update(usuarios).set({
      senha_hash, troca_senha_obrigatoria: true,
      autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1`, updated_at: audit.updated_at, updated_by: audit.updated_by,
    }).where(eq(usuarios.id, id)).returning();
    return rows[0]!;
  });
}

export async function userAccess(id: string, actor: AuthenticatedUser): Promise<{ perfilCodigo: string; permissoes: string[] }> {
  const target = await visibleTargetOrFail(actor, id);
  if (isMasterRole(target.papel_codigo)) return { perfilCodigo: 'master', permissoes: permissionsFor('master') };
  const rows = await withRead(db => db.select({ code: usuario_permissoes.permissao_codigo })
    .from(usuario_permissoes).where(eq(usuario_permissoes.usuario_id, id)));
  return { perfilCodigo: target.papel_codigo, permissoes: permissionsFor(target.papel_codigo, rows.map(row => row.code)) };
}

export async function replaceUserPermissions(
  id: string,
  requestedCodes: readonly string[],
  actor: AuthenticatedUser,
  actorPermissions: readonly string[],
): Promise<{ perfilCodigo: string; permissoes: string[] }> {
  const target = await visibleTargetOrFail(actor, id);
  ensureCanManageTarget(actor, target);
  ensureDelegable(actor, actorPermissions, requestedCodes);
  const requested = uniqueSorted(requestedCodes);

  const final = await withTransaction({ actorId: actor.id, reason: 'Alteração de permissões do usuário', eventCode: 'USER_PERMISSIONS_CHANGED', category: 'audit', module: 'usuarios' }, async (db, audit) => {
    const existingRows = await db.select({ code: usuario_permissoes.permissao_codigo })
      .from(usuario_permissoes).where(eq(usuario_permissoes.usuario_id, id));
    const existing = existingRows.map(row => row.code);
    const manageable = isMasterRole(actor.perfilCodigo) ? new Set(existing.concat(requested)) : new Set(actorPermissions);
    const preserved = existing.filter(code => !manageable.has(code));
    const next = uniqueSorted([...preserved, ...requested]);
    const nextSet = new Set(next);
    const existingSet = new Set(existing);
    const removed = existing.filter(code => !nextSet.has(code));
    const added = next.filter(code => !existingSet.has(code));
    if (removed.length) await db.delete(usuario_permissoes).where(and(eq(usuario_permissoes.usuario_id, id), inArray(usuario_permissoes.permissao_codigo, removed)));
    if (added.length) await db.insert(usuario_permissoes).values(added.map(code => ({ usuario_id: id, permissao_codigo: code, concedida_por: actor.id })));
    if (removed.length || added.length) await db.update(usuarios).set({
      autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1`, updated_at: audit.updated_at, updated_by: audit.updated_by,
    }).where(eq(usuarios.id, id));
    return next;
  });
  return { perfilCodigo: target.papel_codigo, permissoes: permissionsFor(target.papel_codigo, final) };
}

export async function approveUser(id: string, codes: readonly string[], actor: AuthenticatedUser, actorPermissions: readonly string[]): Promise<UsuarioRow> {
  const target = await visibleTargetOrFail(actor, id);
  ensureCanManageTarget(actor, target);
  ensureDelegable(actor, actorPermissions, codes);
  if (target.status !== 'pendente') throw new BusinessRuleError('Somente solicitações pendentes podem ser aprovadas.');
  const permissions = uniqueSorted(codes);
  return withTransaction({ actorId: actor.id, reason: 'Aprovação de solicitação de acesso', eventCode: 'USER_APPROVED', category: 'audit', module: 'usuarios' }, async (db, audit) => {
    const rows = await db.update(usuarios).set({
      status: 'ativo', ativo: true, perfil_codigo: 'administrador',
      autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1`, updated_at: audit.updated_at, updated_by: audit.updated_by,
    }).where(and(eq(usuarios.id, id), eq(usuarios.status, 'pendente'))).returning();
    if (!rows[0]) throw new BusinessRuleError('A solicitação não está mais pendente.');
    if (permissions.length) await db.insert(usuario_permissoes).values(permissions.map(code => ({ usuario_id: id, permissao_codigo: code, concedida_por: actor.id })));
    return rows[0];
  });
}

export async function rejectUser(id: string, actor: AuthenticatedUser): Promise<UsuarioRow> {
  const target = await visibleTargetOrFail(actor, id);
  ensureCanManageTarget(actor, target);
  if (target.status !== 'pendente') throw new BusinessRuleError('Somente solicitações pendentes podem ser rejeitadas.');
  return withTransaction({ actorId: actor.id, reason: 'Rejeição de solicitação de acesso', eventCode: 'USER_REJECTED', category: 'audit', module: 'usuarios' }, async (db, audit) => {
    const rows = await db.update(usuarios).set({ status: 'rejeitado', ativo: false,
      autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1`, updated_at: audit.updated_at, updated_by: audit.updated_by,
    }).where(and(eq(usuarios.id, id), eq(usuarios.status, 'pendente'))).returning();
    if (!rows[0]) throw new BusinessRuleError('A solicitação não está mais pendente.');
    return rows[0];
  });
}

export async function deactivateUser(id: string, actor: AuthenticatedUser): Promise<UsuarioRow> {
  const target = await visibleTargetOrFail(actor, id);
  ensureCanManageTarget(actor, target);
  if (target.status !== 'ativo') throw new BusinessRuleError('Somente usuários ativos podem ser inativados.');
  return withTransaction({ actorId: actor.id, reason: 'Inativação de usuário', eventCode: 'USER_DEACTIVATED', category: 'audit', module: 'usuarios' }, async (db, audit) => {
    const rows = await db.update(usuarios).set({ status: 'inativo', ativo: false,
      autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1`, updated_at: audit.updated_at, updated_by: audit.updated_by,
    }).where(and(eq(usuarios.id, id), eq(usuarios.status, 'ativo'))).returning();
    if (!rows[0]) throw new BusinessRuleError('O usuário não está mais ativo.');
    return rows[0];
  });
}

/** Reactivation keeps the account's level: a Gestor comes back as Gestor. */
export async function activateUser(id: string, actor: AuthenticatedUser): Promise<UsuarioRow> {
  const target = await visibleTargetOrFail(actor, id);
  ensureCanManageTarget(actor, target);
  if (target.status !== 'inativo') throw new BusinessRuleError('Somente usuários inativos podem ser reativados.');
  return withTransaction({ actorId: actor.id, reason: 'Reativação de usuário', eventCode: 'USER_ACTIVATED', category: 'audit', module: 'usuarios' }, async (db, audit) => {
    const rows = await db.update(usuarios).set({ status: 'ativo', ativo: true, perfil_codigo: 'administrador',
      autorizacao_versao: sql`${usuarios.autorizacao_versao} + 1`, updated_at: audit.updated_at, updated_by: audit.updated_by,
    }).where(and(eq(usuarios.id, id), eq(usuarios.status, 'inativo'))).returning();
    if (!rows[0]) throw new BusinessRuleError('O usuário não está mais inativo.');
    return rows[0];
  });
}
