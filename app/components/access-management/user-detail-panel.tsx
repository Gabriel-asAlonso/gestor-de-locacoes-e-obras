import { useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, LockKeyhole, TriangleAlert, UserCheck, UserX } from 'lucide-react';
import { ConfirmDialog, type ConfirmPrompt } from '../../confirm-dialog';
import type { UserChanges } from '../../services/user-access.service';
import type { AccessUser } from './access-management.types';
import { AVAILABLE_PERMISSION_CODES } from './permission-catalog';
import { PermissionMatrix } from './permission-matrix';
import { ResetPasswordDialog } from './reset-password-dialog';
import { LEVEL_LABELS, UserAvatar, UserLevelBadge, UserStatusBadge, userLevel } from './user-status-badge';

export type Feedback = { kind: 'success' | 'error'; text: string } | null;
type Tab = 'acessos' | 'dados';

const formatDate = (value: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(value));
const sameSet = (left: ReadonlySet<string>, right: ReadonlySet<string>) => left.size === right.size && [...left].every(code => right.has(code));

/** Detail of one account. Rendered with `key={user.id}` so drafts reset when the selection changes. */
export function UserDetailPanel({ user, permissions, actorIsMaster, grantable, currentUserId, responsible, busy, feedback,
  onSavePermissions, onApprove, onReject, onSetActive, onUpdate, onResetPassword }: {
  user: AccessUser;
  permissions: string[] | undefined;
  actorIsMaster: boolean;
  grantable: ReadonlySet<string>;
  currentUserId: string;
  responsible: string | null;
  busy: boolean;
  feedback: Feedback;
  onSavePermissions: (codes: string[]) => Promise<boolean>;
  onApprove: (codes: string[]) => Promise<boolean>;
  onReject: () => void;
  onSetActive: (active: boolean) => void;
  onUpdate: (changes: UserChanges) => Promise<boolean>;
  /** Returns an error message, or null when the provisional password was set. */
  onResetPassword: (senha: string) => Promise<string | null>;
}) {
  const level = userLevel(user);
  const pending = user.status === 'pendente';
  const isSelf = user.id === currentUserId;
  const editable = !isSelf && level !== 'master' && user.status !== 'rejeitado';
  const [tab, setTab] = useState<Tab>('acessos');
  const [draft, setDraft] = useState<Set<string> | null>(null);
  const [confirm, setConfirm] = useState<ConfirmPrompt | null>(null);
  const [resetting, setResetting] = useState(false);
  const canResetPassword = editable && (user.status === 'ativo' || user.status === 'inativo');
  const [nome, setNome] = useState(user.nome);
  const [email, setEmail] = useState(user.email);
  const [papel, setPapel] = useState<'usuario' | 'gestor'>(level === 'gestor' ? 'gestor' : 'usuario');

  const baseline = new Set(level === 'master' ? AVAILABLE_PERMISSION_CODES : permissions ?? []);
  const shown = draft ?? baseline;
  const dirty = draft !== null && !sameSet(draft, baseline);
  const catalogDraft = () => [...shown].filter(code => AVAILABLE_PERMISSION_CODES.includes(code));
  const hasUngrantable = AVAILABLE_PERMISSION_CODES.some(code => !grantable.has(code));
  const changes: UserChanges = {
    ...(nome.trim() !== user.nome ? { nome: nome.trim() } : {}),
    ...(email.trim().toLowerCase() !== user.email.toLowerCase() ? { email: email.trim() } : {}),
    ...(level !== 'master' && papel !== level ? { papel } : {}),
  };
  const dataDirty = Object.keys(changes).length > 0;

  const askConfirm = (prompt: Omit<ConfirmPrompt, 'onConfirm'>, action: () => void) =>
    setConfirm({ ...prompt, onConfirm: () => { setConfirm(null); action(); } });
  const saveData = async (event: FormEvent) => {
    event.preventDefault();
    if (dataDirty) await onUpdate(changes);
  };

  const notes = <>
    {level === 'master' && <p className="access-note"><LockKeyhole aria-hidden="true" />A conta Master tem acesso total e permanente. Ela é única e nenhum fluxo pode duplicá-la ou reduzi-la.</p>}
    {isSelf && level !== 'master' && <p className="access-note"><LockKeyhole aria-hidden="true" />Você não pode alterar a própria conta.</p>}
    {editable && !actorIsMaster && hasUngrantable && <p className="access-note"><LockKeyhole aria-hidden="true" />Acessos hachurados são os que você não possui — por isso não pode concedê-los.</p>}
    {editable && actorIsMaster && level === 'gestor' && <p className="access-note"><LockKeyhole aria-hidden="true" />Um gestor só repassa aos usuários que criar os acessos marcados aqui.</p>}
    {pending && <p className="access-note access-note-warning"><TriangleAlert aria-hidden="true" />Solicitação feita pela tela pública de cadastro. Marque os acessos iniciais e aprove, ou recuse.</p>}
  </>;

  return <aside className="access-panel" aria-label={`Conta de ${user.nome}`}>
    <header className="access-panel-head">
      <div className="access-panel-identity">
        <UserAvatar user={user} size="lg" />
        <div><h2>{user.nome}</h2><p>{user.email}</p></div>
      </div>
      <div className="access-panel-meta">
        <UserLevelBadge user={user} />
        <UserStatusBadge status={user.status} />
        {pending ? <span>Solicitado em {formatDate(user.createdAt)}</span>
          : <>{responsible && <span>Responsável: <b>{responsible}</b></span>}<span>Desde {formatDate(user.createdAt)}</span></>}
        {user.trocaSenhaObrigatoria && <span className="access-provisional"><KeyRound aria-hidden="true" />Senha provisória</span>}
      </div>
    </header>

    <div className="access-tabs" role="tablist" aria-label="Seções da conta">
      <button type="button" role="tab" aria-selected={tab === 'acessos'} onClick={() => setTab('acessos')}>Acessos</button>
      <button type="button" role="tab" aria-selected={tab === 'dados'} onClick={() => setTab('dados')}>Dados da conta</button>
    </div>

    {feedback && <p className={`access-feedback access-feedback-${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'}>
      {feedback.kind === 'error' ? <TriangleAlert aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}{feedback.text}
    </p>}

    {tab === 'acessos' ? <>
      <div className="access-panel-body" role="tabpanel" aria-label="Acessos">
        {notes}
        {permissions === undefined && level !== 'master'
          ? <p className="access-note">Carregando acessos…</p>
          : <PermissionMatrix selected={shown} grantable={grantable} locked={!editable || busy} onChange={next => setDraft(next)} />}
      </div>
      {editable && <footer className="access-panel-actions">
        {pending ? <>
          <button type="button" className="secondary-button access-danger-button" disabled={busy}
            onClick={() => askConfirm({ title: 'Recusar solicitação?', message: `${user.nome} não poderá entrar no sistema. O registro é mantido no histórico.`, confirmLabel: 'Recusar', tone: 'danger' }, onReject)}>
            <UserX aria-hidden="true" />Recusar</button>
          <button type="button" className="primary-button" disabled={busy} onClick={async () => { if (await onApprove(catalogDraft())) setDraft(null); }}>
            <UserCheck aria-hidden="true" />Aprovar com estes acessos</button>
        </> : dirty ? <>
          <span>Alterações não salvas.</span>
          <button type="button" className="secondary-button" disabled={busy} onClick={() => setDraft(null)}>Descartar</button>
          <button type="button" className="primary-button" disabled={busy} aria-busy={busy} onClick={async () => { if (await onSavePermissions(catalogDraft())) setDraft(null); }}>Salvar alterações</button>
        </> : <>
          <span>Tudo salvo.</span>
          {canResetPassword && <button type="button" className="secondary-button" disabled={busy} onClick={() => setResetting(true)}><KeyRound aria-hidden="true" />Redefinir senha</button>}
          {user.status === 'ativo'
            ? <button type="button" className="secondary-button access-danger-button" disabled={busy}
              onClick={() => askConfirm({ title: 'Inativar conta?', message: `${user.nome} perde o acesso imediatamente. Os acessos ficam guardados para uma reativação.`, confirmLabel: 'Inativar', tone: 'danger' }, () => onSetActive(false))}>
              <UserX aria-hidden="true" />Inativar conta</button>
            : <button type="button" className="secondary-button" disabled={busy} onClick={() => onSetActive(true)}><UserCheck aria-hidden="true" />Reativar conta</button>}
        </>}
      </footer>}
    </> : <form className="access-panel-body access-data-form" role="tabpanel" aria-label="Dados da conta" onSubmit={saveData}>
      {notes}
      <label>Nome<input value={nome} onChange={event => setNome(event.target.value)} disabled={!editable || busy} required maxLength={200} /></label>
      <label>E-mail<input type="email" value={email} onChange={event => setEmail(event.target.value)} disabled={!editable || busy} required maxLength={254} /></label>
      <label>Nível de acesso
        <select value={level === 'master' ? 'master' : papel} onChange={event => setPapel(event.target.value as 'usuario' | 'gestor')} disabled={!editable || !actorIsMaster || pending || busy}>
          {level === 'master' && <option value="master">{LEVEL_LABELS.master}</option>}
          <option value="usuario">{LEVEL_LABELS.usuario}</option>
          {(actorIsMaster || level === 'gestor') && <option value="gestor">{LEVEL_LABELS.gestor}</option>}
        </select>
        <small>{level === 'master' ? 'A conta Master é única e não pode ser alterada.'
          : actorIsMaster ? (pending ? 'Aprove a solicitação antes de definir o nível.' : 'Somente você cria ou promove gestores.')
            : 'Gestores criam e gerenciam apenas usuários.'}</small>
      </label>
      {editable && <footer className="access-panel-actions">
        <span>{dataDirty ? 'Alterações não salvas.' : 'Tudo salvo.'}</span>
        <button type="button" className="secondary-button" disabled={!dataDirty || busy} onClick={() => { setNome(user.nome); setEmail(user.email); setPapel(level === 'gestor' ? 'gestor' : 'usuario'); }}>Descartar</button>
        <button type="submit" className="primary-button" disabled={!dataDirty || busy} aria-busy={busy}>Salvar dados</button>
      </footer>}
    </form>}
    {confirm && <ConfirmDialog {...confirm} onCancel={() => setConfirm(null)} />}
    {resetting && <ResetPasswordDialog user={user} onReset={onResetPassword} onClose={() => setResetting(false)} />}
  </aside>;
}
