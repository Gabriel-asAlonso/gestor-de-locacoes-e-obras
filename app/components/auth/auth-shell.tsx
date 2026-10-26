import type { ReactNode } from "react";

interface AuthShellProps {
  children: ReactNode;
  contextDescription: string;
  contextTitle: string;
  panelLabel: string;
  variant?: "login" | "register";
}

export function AuthShell({
  children,
  contextDescription,
  contextTitle,
  panelLabel,
  variant = "login",
}: AuthShellProps) {
  return <main className={`login-page auth-page auth-page-${variant}`}>
    <section className="login-panel" aria-label={panelLabel}>
      <div className="login-panel-brand">
        <div className="login-brand-lockup">
          <div className="brand-mark" aria-hidden="true"><span>L</span><i /><span>R</span></div>
          <div><strong>Locações &amp; Recebíveis</strong><span>Gestão patrimonial</span></div>
        </div>
      </div>
      <div className="login-panel-inner">
        <div className="login-panel-context">
          <span aria-hidden="true" />
          <p><strong>{contextTitle}</strong><small>{contextDescription}</small></p>
        </div>
        {children}
        <p className="login-panel-version">Locações &amp; Recebíveis · Gestão operacional</p>
      </div>
      <p className="login-panel-tagline">Patrimônio conectado. Decisão em movimento.</p>
    </section>

    <section className="login-brand" aria-label="Patrimônio em movimento">
      <div className="login-brand-mobile-mark" aria-hidden="true">
        <div className="login-brand-lockup">
          <div className="brand-mark brand-mark-light" aria-hidden="true"><span>L</span><i /><span>R</span></div>
          <div><strong>Locações &amp; Recebíveis</strong><span>Gestão patrimonial</span></div>
        </div>
      </div>
      <div className="login-flow" aria-hidden="true">
        <i className="login-flow-node login-flow-node-one" />
        <i className="login-flow-node login-flow-node-two" />
        <i className="login-flow-node login-flow-node-three" />
      </div>
      <div className="login-copy">
        <p className="eyebrow eyebrow-light">Do ativo ao caixa</p>
        <h1>Todo imóvel tem <span>um fluxo.</span></h1>
        <p>Veja o movimento completo, do primeiro contrato ao último recebimento.</p>
      </div>
      <div className="login-brand-footer">

        <div className="login-flow-caption"><span>Ativo</span><i /><span>Contrato</span><i /><span>Caixa</span></div>
      </div>
    </section>
  </main>;
}
