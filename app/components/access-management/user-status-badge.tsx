import { BriefcaseBusiness, Clock3, Crown, UserRound } from 'lucide-react';
import type { UserStatus } from '../../services/api-client';
import type { AccessUser, UserLevel } from './access-management.types';

const STATUS_LABELS: Record<UserStatus, string> = {
  pendente: 'Pendente', ativo: 'Ativo', rejeitado: 'Rejeitado', inativo: 'Inativo',
};

export const LEVEL_LABELS: Record<UserLevel, string> = { master: 'Master', gestor: 'Gestor', usuario: 'Usuário' };
const LEVEL_ICONS = { master: Crown, gestor: BriefcaseBusiness, usuario: UserRound };

export const userLevel = (user: Pick<AccessUser, 'perfilCodigo'>): UserLevel =>
  user.perfilCodigo === 'master' || user.perfilCodigo === 'gestor' ? user.perfilCodigo : 'usuario';

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return <span className={`access-status access-status-${status}`}><i aria-hidden="true" />{STATUS_LABELS[status]}</span>;
}

/** Access level pill; pending public registrations show as a request, not as a level. */
export function UserLevelBadge({ user }: { user: AccessUser }) {
  if (user.status === 'pendente') return <span className="access-level access-level-pendente"><Clock3 aria-hidden="true" />Solicitação</span>;
  const level = userLevel(user);
  const Icon = LEVEL_ICONS[level];
  return <span className={`access-level access-level-${level}`}><Icon aria-hidden="true" />{LEVEL_LABELS[level]}</span>;
}

const AVATAR_TONES = ['#3157a4', '#2d7b58', '#8a5a2b', '#6d4bb0', '#b44853', '#1f7a8c', '#5a6b85', '#a05a85'];
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).map(part => part[0]).join('').slice(0, 2).toUpperCase();

export function UserAvatar({ user, size = 'md' }: { user: AccessUser; size?: 'md' | 'lg' }) {
  const tone = userLevel(user) === 'master' ? '#10141d'
    : AVATAR_TONES[[...user.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_TONES.length];
  return <span className={`access-avatar access-avatar-${size}`} style={{ background: tone }} aria-hidden="true">{initials(user.nome)}</span>;
}
