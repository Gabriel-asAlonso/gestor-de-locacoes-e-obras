"use client";

import { Check, KeyRound, LogOut } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useModalFocus } from "../../confirm-dialog";
import { ModalPortal } from "../../modal-portal";
import { ApiError } from "../../services/api-client";
import { PasswordField } from "./password-field";
import { PASSWORD_REQUIREMENTS, validatePersonalPassword, type PersonalPasswordErrors } from "./password-rules";

const ignoreEscape = () => {};

/**
 * Mandatory first-access / post-reset step. It opens over the current screen and has no
 * way to dismiss it except saving a personal password or leaving the session; the API
 * refuses every other route meanwhile, so nothing behind it is usable.
 */
export function PasswordSetupDialog({ nome, onSave, onLogout }: {
  nome: string;
  onSave: (novaSenha: string) => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const panelRef = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [reveal, setReveal] = useState(false);
  const [errors, setErrors] = useState<PersonalPasswordErrors>({});
  const [apiError, setApiError] = useState("");
  const [busy, setBusy] = useState(false);
  useModalFocus(panelRef, ignoreEscape, "input");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const nextErrors = validatePersonalPassword(novaSenha, confirmarSenha);
    setErrors(nextErrors);
    setApiError("");
    if (nextErrors.novaSenha || nextErrors.confirmarSenha) return;
    setBusy(true);
    try { await onSave(novaSenha); }
    catch (cause) {
      const detail = cause instanceof ApiError ? cause.details.find(item => item.field === "novaSenha")?.message : undefined;
      setApiError(detail ?? (cause instanceof Error ? cause.message : "Não foi possível salvar a senha. Tente novamente."));
      setBusy(false);
    }
  }

  return <ModalPortal>
    <div className="modal-layer password-setup-layer" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
      <div className="drawer-backdrop" aria-hidden="true" />
      <form ref={panelRef} tabIndex={-1} className="receipt-modal password-setup-modal" noValidate onSubmit={submit}>
        <header>
          <span className="password-setup-icon" aria-hidden="true"><KeyRound /></span>
          <div>
            <p className="eyebrow">Senha provisória</p>
            <h2 id={titleId}>Crie sua senha pessoal</h2>
            <p id={descriptionId}>Olá, {nome.split(/\s+/)[0]}. Você entrou com uma senha provisória. Para continuar, defina uma senha que só você conheça.</p>
          </div>
        </header>
        <div className="password-setup-body form-grid">
          {apiError && <p className="login-api-error" role="alert">{apiError}</p>}
          <PasswordField id="password-setup-new" name="novaSenha" label="Nova senha" autoComplete="new-password" value={novaSenha}
            onChange={value => { setNovaSenha(value); if (errors.novaSenha) setErrors(current => ({ ...current, novaSenha: undefined })); }}
            reveal={reveal} onToggle={() => setReveal(current => !current)} disabled={busy} error={errors.novaSenha} />
          <ul className="password-setup-rules" aria-label="Requisitos da senha">
            {PASSWORD_REQUIREMENTS.map(requirement => {
              const met = requirement.test(novaSenha);
              return <li key={requirement.id} className={met ? "is-met" : undefined}><Check aria-hidden="true" />{requirement.label}<span className="sr-only">{met ? " (atendido)" : " (pendente)"}</span></li>;
            })}
          </ul>
          <PasswordField id="password-setup-confirm" name="confirmarSenha" label="Confirme a nova senha" autoComplete="new-password" value={confirmarSenha}
            onChange={value => { setConfirmarSenha(value); if (errors.confirmarSenha) setErrors(current => ({ ...current, confirmarSenha: undefined })); }}
            reveal={reveal} onToggle={() => setReveal(current => !current)} disabled={busy} error={errors.confirmarSenha} />
        </div>
        <footer>
          <button type="button" className="secondary-button password-setup-logout" onClick={() => { void onLogout(); }} disabled={busy}><LogOut aria-hidden="true" />Sair</button>
          <button type="submit" className="primary-button" disabled={busy} aria-busy={busy}>{busy ? "Salvando…" : "Salvar e continuar"}</button>
        </footer>
      </form>
    </div>
  </ModalPortal>;
}
