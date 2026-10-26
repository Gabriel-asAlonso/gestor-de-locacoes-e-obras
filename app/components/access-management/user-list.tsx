import { ChevronRight, UserRound } from 'lucide-react';
import type { AccessUser } from './access-management.types';
import { accessibleModules } from './permission-catalog';
import { UserAvatar, UserLevelBadge, UserStatusBadge, userLevel } from './user-status-badge';

const MAX_MODULE_CHIPS = 3;

function AccessSummary({ user, permissions }: { user: AccessUser; permissions?: string[] }) {
  if (userLevel(user) === 'master') return <span className="access-chip">Acesso total</span>;
  if (!permissions) return null;
  const modules = accessibleModules(new Set(permissions));
  if (!modules.length) return <span className="access-chip-empty">Nenhum acesso</span>;
  return <>
    {modules.slice(0, MAX_MODULE_CHIPS).map(module => <span className="access-chip" key={module.id}>{module.label}</span>)}
    {modules.length > MAX_MODULE_CHIPS && <span className="access-chip">+{modules.length - MAX_MODULE_CHIPS}</span>}
  </>;
}

export function UserList({ users, permissionsByUser, selectedId, currentUserId, teamOf, onSelect }: {
  users: AccessUser[];
  permissionsByUser: Record<string, string[]>;
  selectedId: string | null;
  currentUserId: string;
  /** Name of the Gestor that manages the user, when the viewer is Master. */
  teamOf: (user: AccessUser) => string | null;
  onSelect: (user: AccessUser) => void;
}) {
  if (!users.length) return <div className="access-list-empty"><UserRound aria-hidden="true" /><strong>Nenhuma pessoa encontrada</strong><span>Ajuste a busca ou o filtro para ver outras contas.</span></div>;
  return <ul className="access-user-list" aria-label="Contas">
    {users.map(user => {
      const team = teamOf(user);
      return <li key={user.id}>
        <button type="button" className={`access-user-row ${selectedId === user.id ? 'is-selected' : ''}`} onClick={() => onSelect(user)} aria-current={selectedId === user.id ? 'true' : undefined}>
          <span className="access-person">
            <UserAvatar user={user} />
            <span><strong>{user.nome}{user.id === currentUserId && <em> (você)</em>}</strong><small>{team ? `Equipe de ${team} · ` : ''}{user.email}</small></span>
          </span>
          <UserLevelBadge user={user} />
          <span className="access-chips"><AccessSummary user={user} permissions={permissionsByUser[user.id]} /></span>
          <UserStatusBadge status={user.status} />
          <ChevronRight className="access-row-chevron" aria-hidden="true" />
        </button>
      </li>;
    })}
  </ul>;
}
