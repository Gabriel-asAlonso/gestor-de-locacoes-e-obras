"use client";

import { ArrowRight, Check } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { LoginProps } from "../../session-gate";
import { AuthShell } from "./auth-shell";
import { validateLogin, validateLoginField, type LoginErrors, type LoginField } from "./login-validation";

export function LoginView({ loading, error, onSubmit }: LoginProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<LoginErrors>({});

  const clearFieldError = (field: LoginField) => {
    setFieldErrors((current) => current[field] ? { ...current, [field]: undefined } : current);
  };

  const validateOnBlur = (field: LoginField, value: string) => {
    const message = validateLoginField(field, value);
    setFieldErrors((current) => ({ ...current, [field]: message }));
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const data = new FormData(event.currentTarget);
    const nextErrors = validateLogin({
      email: String(data.get("email") ?? ""),
      senha: String(data.get("senha") ?? ""),
    });
    setFieldErrors(nextErrors);

    const firstInvalid = (Object.keys(nextErrors) as LoginField[])[0];
    if (firstInvalid) {
      window.requestAnimationFrame(() => {
        const field = formRef.current?.elements.namedItem(firstInvalid);
        if (field instanceof HTMLElement) field.focus();
      });
      return;
    }

    await onSubmit(event);
  }

  return <AuthShell
    contextDescription="Patrimônio, contratos e financeiro"
    contextTitle="Módulo administrativo"
    panelLabel="Acesso administrativo"
  >
    <form ref={formRef} className="login-form" noValidate onSubmit={handleSubmit}>
      <div className="login-heading">
        <p className="eyebrow">Sua operação continua</p>
        <h2>Acesse o fluxo.</h2>
        <p>Conecte patrimônio, contratos e recebíveis em uma visão única.</p>
      </div>
      {error && <p className="login-api-error" role="alert">{error}</p>}
      <label htmlFor="login-email">
        E-mail
        <input
          id="login-email"
          name="email"
          type="email"
          maxLength={254}
          autoComplete="username"
          inputMode="email"
          spellCheck={false}
          aria-invalid={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
          disabled={loading}
          onBlur={(event) => validateOnBlur("email", event.currentTarget.value)}
          onChange={() => clearFieldError("email")}
        />
        {fieldErrors.email && <small className="auth-field-error" id="login-email-error">{fieldErrors.email}</small>}
      </label>
      <label htmlFor="login-password">
        Senha
        <input
          id="login-password"
          name="senha"
          type="password"
          maxLength={200}
          autoComplete="current-password"
          aria-invalid={Boolean(fieldErrors.senha)}
          aria-describedby={fieldErrors.senha ? "login-password-error" : undefined}
          disabled={loading}
          onBlur={(event) => validateOnBlur("senha", event.currentTarget.value)}
          onChange={() => clearFieldError("senha")}
        />
        {fieldErrors.senha && <small className="auth-field-error" id="login-password-error">{fieldErrors.senha}</small>}
      </label>
      <button className="primary-button login-button" disabled={loading} aria-busy={loading}>
        {loading
          ? <><span className="spinner" aria-hidden="true" /> Verificando acesso</>
          : <><span>Acessar painel</span><span className="login-button-arrow" aria-hidden="true"><ArrowRight /></span></>}
      </button>
      <p className="auth-account-switch">Ainda não tem acesso? <a href="/criar-conta">Criar conta</a></p>
      <div className="login-trust-note">
        <span aria-hidden="true"><Check /></span>
        <p><strong>Acesso protegido</strong><small>Autenticação integrada à operação administrativa.</small></p>
      </div>
    </form>
  </AuthShell>;
}
