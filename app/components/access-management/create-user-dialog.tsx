import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import { BriefcaseBusiness, LockKeyhole, UserRound, X } from 'lucide-react';
import { useModalFocus } from '../../confirm-dialog';
import { ModalPortal } from '../../modal-portal';
import type { NewUserInput } from '../../services/user-access.service';
import { ProvisionalPasswordField, generatePassword } from './provisional-password';

export function CreateUserDialog({ canCreateGestor, onCreate, onClose }: {
  canCreateGestor: boolean;
  onCreate: (input: NewUserInput) => Promise<string | null>;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState(generatePassword);
  const [papel, setPapel] = useState<NewUserInput['papel']>('usuario');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  useModalFocus(panelRef, close, 'input');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const failure = await onCreate({ nome: nome.trim(), email: email.trim(), senha, papel });
    setBusy(false);
    if (failure) setError(failure);
  };

  return <ModalPortal>
    <div className="modal-layer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" className="drawer-backdrop" onClick={close} aria-label="Cancelar" />
      <form ref={panelRef} tabIndex={-1} className="receipt-modal access-create-modal" onSubmit={submit}>
        <header>
          <div><p className="eyebrow">Cadastro</p><h2 id={titleId}>Novo usuário</h2></div>
          <button type="button" className="close-button" onClick={close} aria-label="Fechar"><X aria-hidden="true" /></button>
        </header>
        <div className="access-create-body">
          <div className="form-grid">
            <label>Nome completo<input value={nome} onChange={event => setNome(event.target.value)} required maxLength={200} placeholder="Ex.: Mariana Costa" autoComplete="off" /></label>
            <label>E-mail<input type="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} placeholder="nome@empresa.com.br" autoComplete="off" /></label>
          </div>
          <ProvisionalPasswordField value={senha} onChange={setSenha} hint="Repasse esta senha à pessoa. No primeiro acesso ela será obrigada a criar uma senha pessoal." />
          <fieldset className="access-level-picker">
            <legend>Nível de acesso</legend>
            <label className={papel === 'usuario' ? 'is-selected' : ''}>
              <input type="radio" name="papel" value="usuario" checked={papel === 'usuario'} onChange={() => setPapel('usuario')} />
              <strong><UserRound aria-hidden="true" />Usuário</strong>
              <small>Usa os módulos liberados. Não vê a gestão de contas.</small>
            </label>
            {canCreateGestor && <label className={papel === 'gestor' ? 'is-selected' : ''}>
              <input type="radio" name="papel" value="gestor" checked={papel === 'gestor'} onChange={() => setPapel('gestor')} />
              <strong><BriefcaseBusiness aria-hidden="true" />Gestor</strong>
              <small>Cria usuários e gerencia somente os que ele mesmo criar.</small>
            </label>}
          </fieldset>
          <p className="access-note"><LockKeyhole aria-hidden="true" />{canCreateGestor
            ? 'O nível Master é único e não aparece em nenhum cadastro. Os acessos aos módulos são definidos logo depois.'
            : 'Gestores criam apenas usuários. Os acessos aos módulos são definidos logo depois e se limitam aos seus.'}</p>
          {error && <p className="access-feedback access-feedback-error" role="alert">{error}</p>}
        </div>
        <footer>
          <button type="button" className="secondary-button" onClick={close} disabled={busy}>Cancelar</button>
          <button type="submit" className="primary-button" disabled={busy} aria-busy={busy}>{busy ? 'Criando…' : 'Criar usuário'}</button>
        </footer>
      </form>
    </div>
  </ModalPortal>;
}
