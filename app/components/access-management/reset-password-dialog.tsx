import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, X } from 'lucide-react';
import { useModalFocus } from '../../confirm-dialog';
import { ModalPortal } from '../../modal-portal';
import type { AccessUser } from './access-management.types';
import { CopyPasswordButton, ProvisionalPasswordField, generatePassword } from './provisional-password';

/**
 * Confirms an administrative password reset. The manager sees only the provisional
 * password it sets here — never the personal one the owner creates afterwards.
 */
export function ResetPasswordDialog({ user, onReset, onClose }: {
  user: AccessUser;
  onReset: (senha: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const [senha, setSenha] = useState(generatePassword);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  useModalFocus(panelRef, close, 'input');
  const firstName = user.nome.split(/\s+/)[0];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (done) { onClose(); return; }
    setBusy(true);
    setError('');
    const failure = await onReset(senha);
    setBusy(false);
    if (failure) setError(failure); else setDone(true);
  };

  return <ModalPortal>
    <div className="modal-layer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" className="drawer-backdrop" onClick={close} aria-label="Cancelar" />
      <form ref={panelRef} tabIndex={-1} className="receipt-modal access-create-modal" onSubmit={submit}>
        <header>
          <div><p className="eyebrow">Acesso de {firstName}</p><h2 id={titleId}>{done ? 'Senha redefinida' : 'Redefinir senha'}</h2></div>
          <button type="button" className="close-button" onClick={close} aria-label="Fechar"><X aria-hidden="true" /></button>
        </header>
        <div className="access-create-body">
          {done ? <>
            <p className="access-feedback access-feedback-success" role="status"><CheckCircle2 aria-hidden="true" />As sessões abertas de {firstName} foram encerradas e a senha anterior deixou de funcionar.</p>
            <div className="access-reset-result">
              <span>Senha provisória</span>
              <code>{senha}</code>
              <CopyPasswordButton value={senha} />
            </div>
            <p className="access-note"><KeyRound aria-hidden="true" />Repasse esta senha a {firstName}. No próximo acesso, o sistema vai pedir uma senha pessoal, que você não terá como ver.</p>
          </> : <>
            <p className="access-reset-intro">A senha atual de <strong>{user.nome}</strong> deixa de funcionar imediatamente e as sessões abertas são encerradas. No próximo acesso, {firstName} cria uma senha pessoal.</p>
            <ProvisionalPasswordField value={senha} onChange={setSenha} disabled={busy} hint="Use a senha gerada ou digite outra com ao menos 8 caracteres." />
            {error && <p className="access-feedback access-feedback-error" role="alert">{error}</p>}
          </>}
        </div>
        <footer>
          {done ? <button type="submit" className="primary-button">Concluir</button> : <>
            <button type="button" className="secondary-button" onClick={close} disabled={busy}>Cancelar</button>
            <button type="submit" className="primary-button access-reset-confirm" disabled={busy || senha.length < 8} aria-busy={busy}>{busy ? 'Redefinindo…' : 'Redefinir senha'}</button>
          </>}
        </footer>
      </form>
    </div>
  </ModalPortal>;
}
