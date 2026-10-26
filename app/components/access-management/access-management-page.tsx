"use client";

import { Clock3, Plus, RefreshCw, Search, TriangleAlert, UsersRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { userAccessService, type ListedUser, type NewUserInput, type UserChanges } from '../../services/user-access.service';
import type { AccessUser } from './access-management.types';
import { CreateUserDialog } from './create-user-dialog';
import { AVAILABLE_PERMISSION_CODES } from './permission-catalog';
import { UserDetailPanel, type Feedback } from './user-detail-panel';
import { UserList } from './user-list';
import { userLevel } from './user-status-badge';

type Filter = 'todos' | 'gestor' | 'usuario' | 'pendente' | 'ativo' | 'inativo';

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const errorText = (reason: unknown) => reason instanceof Error ? reason.message : 'Não foi possível concluir a operação.';
const MATCHES: Record<Filter, (user: AccessUser) => boolean> = {
  todos: () => true,
  gestor: user => userLevel(user) === 'gestor',
  usuario: user => userLevel(user) === 'usuario' && user.status !== 'pendente',
  pendente: user => user.status === 'pendente',
  ativo: user => user.status === 'ativo',
  inativo: user => user.status === 'inativo',
};

/**
 * Usuários e permissões (Master e Gestor). The API already restricts the list: Master
 * receives every account; a Gestor only the users it created. The page mirrors those
 * rules so nothing the actor cannot do is offered.
 */
export function AccessManagementPage({ entries, loading, error, currentUserId, actorRole, actorPermissions, onRetry, onEntryChanged, onEntryAdded }: {
  entries: ListedUser[];
  loading: boolean;
  error: string;
  currentUserId: string;
  actorRole: string | null;
  actorPermissions: string[];
  onRetry: () => void;
  onEntryChanged: (entry: ListedUser) => void;
  onEntryAdded: (entry: ListedUser) => void;
}) {
  const actorIsMaster = actorRole === 'master';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ userId: string; value: Feedback } | null>(null);

  const users = useMemo(() => entries.map(entry => entry.user), [entries]);
  const permissionsByUser = useMemo(() => Object.fromEntries(entries.map(entry => [entry.user.id, entry.permissoes])), [entries]);
  const byId = useMemo(() => new Map(users.map(user => [user.id, user])), [users]);
  const grantable = useMemo(() => new Set(actorIsMaster ? AVAILABLE_PERMISSION_CODES : actorPermissions), [actorIsMaster, actorPermissions]);
  const filters: { id: Filter; label: string }[] = actorIsMaster
    ? [{ id: 'todos', label: 'Todos' }, { id: 'gestor', label: 'Gestores' }, { id: 'usuario', label: 'Usuários' }, { id: 'pendente', label: 'Solicitações' }, { id: 'inativo', label: 'Inativos' }]
    : [{ id: 'todos', label: 'Todos' }, { id: 'ativo', label: 'Ativos' }, { id: 'inativo', label: 'Inativos' }];
  const pendingCount = users.filter(MATCHES.pendente).length;
  const filteredUsers = users.filter(user => {
    const query = normalize(search.trim());
    return MATCHES[filter](user) && (!query || normalize(`${user.nome} ${user.email}`).includes(query));
  });
  const selectedUser = filteredUsers.find(user => user.id === selectedId) ?? filteredUsers[0] ?? null;

  const gestorOf = (user: AccessUser) => {
    const creator = user.createdBy ? byId.get(user.createdBy) : undefined;
    return creator && userLevel(creator) === 'gestor' ? creator : null;
  };
  const teamOf = (user: AccessUser) => actorIsMaster ? gestorOf(user)?.nome ?? null : null;
  const responsible = (user: AccessUser) => {
    if (userLevel(user) === 'master') return null;
    if (!actorIsMaster || user.createdBy === currentUserId) return 'você';
    return gestorOf(user)?.nome ?? 'você';
  };
  const subtitle = actorIsMaster
    ? `${users.filter(MATCHES.gestor).length} gestores · ${users.filter(MATCHES.usuario).length} usuários`
    : `${users.length} ${users.length === 1 ? 'usuário' : 'usuários'} na sua equipe`;

  const select = (id: string) => { setSelectedId(id); setFeedback(null); };
  const run = async (user: AccessUser, operation: () => Promise<void>, success: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await operation();
      setFeedback({ userId: user.id, value: { kind: 'success', text: success } });
      return true;
    } catch (reason) {
      setFeedback({ userId: user.id, value: { kind: 'error', text: errorText(reason) } });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const permissionsOf = (user: AccessUser) => permissionsByUser[user.id] ?? [];
  const savePermissions = (user: AccessUser, codes: string[]) => run(user, async () => {
    const access = await userAccessService.savePermissions(user.id, codes);
    onEntryChanged({ user, permissoes: access.permissoes });
  }, 'Acessos atualizados. As sessões abertas desta conta foram encerradas para valerem as mudanças.');
  const approve = (user: AccessUser, codes: string[]) => run(user, async () => {
    const updated = await userAccessService.approve(user.id, codes);
    onEntryChanged({ user: updated, permissoes: codes });
  }, 'Solicitação aprovada. A pessoa já pode entrar com os acessos definidos.');
  const changeStatus = (user: AccessUser, action: 'reject' | 'activate' | 'deactivate', success: string) => run(user, async () => {
    onEntryChanged({ user: await userAccessService[action](user.id), permissoes: permissionsOf(user) });
  }, success);
  const update = (user: AccessUser, changes: UserChanges) => run(user, async () => {
    const updated = await userAccessService.update(user.id, changes);
    const access = changes.papel ? (await userAccessService.permissions(user.id)).permissoes : permissionsOf(user);
    onEntryChanged({ user: updated, permissoes: access });
  }, changes.papel ? 'Nível de acesso alterado. As sessões abertas desta conta foram encerradas.' : 'Dados da conta atualizados.');
  const resetPassword = async (user: AccessUser, senha: string) => {
    try {
      onEntryChanged({ user: await userAccessService.resetPassword(user.id, senha), permissoes: permissionsOf(user) });
      return null;
    } catch (reason) {
      return errorText(reason);
    }
  };
  const create = async (input: NewUserInput) => {
    try {
      const user = await userAccessService.create(input);
      onEntryAdded({ user, permissoes: [] });
      setCreating(false);
      setFilter('todos');
      setSearch('');
      setSelectedId(user.id);
      setFeedback({ userId: user.id, value: { kind: 'success', text: 'Conta criada. Agora marque os acessos aos módulos e salve.' } });
      return null;
    } catch (reason) {
      return errorText(reason);
    }
  };

  return <section className="access-management-page">
    <header className="access-page-heading">
      <div><p className="eyebrow">Administração</p><h1>Usuários e permissões</h1><p>{loading ? 'Carregando contas…' : subtitle}</p></div>
      <button type="button" className="primary-button access-new-button" onClick={() => setCreating(true)}><Plus aria-hidden="true" />Novo usuário</button>
    </header>

    {actorIsMaster && pendingCount > 0 && filter !== 'pendente' && <div className="access-pending-callout" role="status">
      <Clock3 aria-hidden="true" />
      <span><strong>{pendingCount === 1 ? '1 solicitação de acesso' : `${pendingCount} solicitações de acesso`}</strong> aguardando sua análise.</span>
      <button type="button" className="secondary-button" onClick={() => { setFilter('pendente'); setSelectedId(null); }}>Revisar</button>
    </div>}

    <div className="access-toolbar">
      <div className="access-filters" role="group" aria-label="Filtrar contas">
        {filters.map(item => <button type="button" key={item.id} aria-pressed={filter === item.id} onClick={() => { setFilter(item.id); setSelectedId(null); setFeedback(null); }}>
          {item.label}<span>{users.filter(MATCHES[item.id]).length}</span>
        </button>)}
      </div>
      <label className="access-search"><span className="sr-only">Buscar por nome ou e-mail</span><Search aria-hidden="true" />
        <input type="search" value={search} onChange={event => { setSearch(event.target.value); setSelectedId(null); }} placeholder="Buscar por nome ou e-mail" />
      </label>
    </div>

    <div className="access-workspace">
      <div className="access-table">
        <div className="access-table-head" aria-hidden="true"><span>Pessoa</span><span>Nível</span><span>Acessos</span><span>Status</span><span /></div>
        {loading ? <div className="access-list-skeleton" aria-label="Carregando contas"><i /><i /><i /><i /></div>
          : error ? <div className="access-list-error" role="alert"><TriangleAlert aria-hidden="true" /><strong>Não foi possível carregar as contas</strong><span>{error}</span><button type="button" className="secondary-button" onClick={onRetry}><RefreshCw aria-hidden="true" />Tentar novamente</button></div>
            : <UserList users={filteredUsers} permissionsByUser={permissionsByUser} selectedId={selectedUser?.id ?? null} currentUserId={currentUserId} teamOf={teamOf} onSelect={user => select(user.id)} />}
      </div>

      {selectedUser ? <UserDetailPanel key={selectedUser.id} user={selectedUser} permissions={permissionsByUser[selectedUser.id]}
        actorIsMaster={actorIsMaster} grantable={grantable} currentUserId={currentUserId} responsible={responsible(selectedUser)} busy={busy}
        feedback={feedback?.userId === selectedUser.id ? feedback.value : null}
        onSavePermissions={codes => savePermissions(selectedUser, codes)}
        onApprove={codes => approve(selectedUser, codes)}
        onReject={() => { void changeStatus(selectedUser, 'reject', 'Solicitação recusada.'); }}
        onSetActive={active => { void changeStatus(selectedUser, active ? 'activate' : 'deactivate', active ? 'Conta reativada com o mesmo nível e acessos.' : 'Conta inativada. As sessões abertas foram encerradas.'); }}
        onUpdate={changes => update(selectedUser, changes)}
        onResetPassword={senha => resetPassword(selectedUser, senha)} />
        : !loading && !error && <aside className="access-panel access-panel-empty"><UsersRound aria-hidden="true" /><strong>{users.length ? 'Selecione uma pessoa' : 'Nenhuma conta ainda'}</strong><span>{users.length ? 'Os dados e acessos da conta aparecem aqui.' : 'Use “Novo usuário” para cadastrar a primeira pessoa da sua equipe.'}</span></aside>}
    </div>

    {creating && <CreateUserDialog canCreateGestor={actorIsMaster} onCreate={create} onClose={() => setCreating(false)} />}
  </section>;
}
