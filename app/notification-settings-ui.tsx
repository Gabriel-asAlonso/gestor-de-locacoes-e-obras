"use client";

import { useEffect, useRef } from "react";
import { renderDailySummaryHtml } from '../shared/daily-summary-template';
import { emailPreviewData } from './email-preview-data';
import {
  Bell, CalendarClock, Check, CheckCircle2, ChevronDown, Clock3, Eye,
  FileClock, Mail, ReceiptText, Save, ShieldCheck, Wallet, X,
} from "lucide-react";

export type ContentKey = "dueSoon" | "overdue" | "newCharges" | "receipts" | "payables" | "contractExpirations";
export type NotificationContent = Record<ContentKey, boolean>;

export const sections: Array<{
  id: ContentKey;
  title: string;
  detail: string;
  icon: typeof CalendarClock;
  group: "Vencimentos" | "Movimentações";
  example: string;
}> = [
  {
    id: "dueSoon", title: "Boletos próximos do vencimento",
    detail: "Vencem hoje e nos próximos 7 dias, agrupados por prazo.",
    icon: CalendarClock, group: "Vencimentos",
    example: "Vencem hoje · 1 a 3 dias · 4 a 7 dias",
  },
  {
    id: "overdue", title: "Pagamentos em atraso",
    detail: "Cobranças vencidas, organizadas por tempo de atraso.",
    icon: FileClock, group: "Vencimentos",
    example: "1 a 7 dias · 8 a 30 dias · mais de 30 dias",
  },
  {
    id: "payables", title: "Contas a pagar",
    detail: "Despesas internas com saldo, próximas do vencimento ou atrasadas.",
    icon: Wallet, group: "Vencimentos",
    example: "Vencem em até 7 dias · vencidas",
  },
  {
    id: "contractExpirations", title: "Vencimento de contratos",
    detail: "Contratos ativos que terminam em até 30 dias ou terminaram há até 30 dias.",
    icon: CalendarClock, group: "Vencimentos",
    example: "Próximos 30 dias · prazo ultrapassado há até 30 dias",
  },
  {
    id: "newCharges", title: "Novas cobranças em aberto",
    detail: "Cobranças registradas no dia anterior e ainda não quitadas.",
    icon: ReceiptText, group: "Movimentações",
    example: "Novas cobranças registradas ontem",
  },
  {
    id: "receipts", title: "Recebimentos e estornos",
    detail: "Pagamentos confirmados e estornos lançados no dia anterior.",
    icon: Wallet, group: "Movimentações",
    example: "Recebido ontem · Estornado ontem",
  },
];

export const timezones = [
  { value: "America/Sao_Paulo", label: "Brasília · America/Sao_Paulo" },
  { value: "America/Manaus", label: "Manaus · America/Manaus" },
  { value: "America/Rio_Branco", label: "Rio Branco · America/Rio_Branco" },
  { value: "America/Noronha", label: "Fernando de Noronha · America/Noronha" },
];

export function todayLabel(timezone = "America/Sao_Paulo") {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: timezone }).format(new Date());
}

export function TimezoneSelect({ value, onChange, dark = false }: { value: string; onChange: (value: string) => void; dark?: boolean }) {
  return <label className={`np-field ${dark ? "np-field-dark" : ""}`}>
    <span>Fuso horário</span>
    <span className="np-select-wrap"><select value={value} onChange={event => onChange(event.target.value)} aria-label="Fuso horário do envio">{timezones.map(zone => <option value={zone.value} key={zone.value}>{zone.label}</option>)}</select><ChevronDown aria-hidden="true" /></span>
  </label>;
}

export function ScheduleFields({ time, timezone, setTime, setTimezone, dark = false, compact = false }: {
  time: string; timezone: string; setTime: (value: string) => void; setTimezone: (value: string) => void; dark?: boolean; compact?: boolean;
}) {
  return <div className={`np-schedule-fields ${compact ? "np-schedule-compact" : ""}`}>
    <label className={`np-field np-time-field ${dark ? "np-field-dark" : ""}`}>
      <span>Horário de envio</span>
      <span className="np-time-control"><Clock3 aria-hidden="true" /><input type="time" value={time} onChange={event => setTime(event.target.value)} aria-label="Horário padrão de envio" /></span>
    </label>
    <TimezoneSelect value={timezone} onChange={setTimezone} dark={dark} />
  </div>;
}

export function ToggleRow({ item, checked, onToggle, variant = "default", index, disabled = false }: {
  item: typeof sections[number]; checked: boolean; onToggle: () => void; variant?: string; index?: number; disabled?: boolean;
}) {
  const Icon = item.icon;
  return <div className={`np-toggle-row np-toggle-${variant}`}>
    {index !== undefined && <span className="np-row-index">{String(index).padStart(2, "0")}</span>}
    <span className="np-toggle-icon"><Icon aria-hidden="true" /></span>
    <span className="np-toggle-copy"><strong>{item.title}</strong><small>{item.detail}</small></span>
    <button type="button" className={`np-switch ${checked ? "np-switch-on" : ""}`} role="switch" disabled={disabled} aria-checked={checked} aria-label={`${checked ? "Desativar" : "Ativar"}: ${item.title}`} onClick={onToggle}><span /></button>
  </div>;
}

export function PreviewButton({ onClick, variant = "primary" }: { onClick: () => void; variant?: "primary" | "secondary" | "quiet" }) {
  return <button type="button" className={`np-button np-button-${variant}`} onClick={onClick}><Eye aria-hidden="true" /><span>Pré-visualizar e-mail</span></button>;
}

export function SaveButton({ onClick, saved, dirty, variant = "primary" }: { onClick: () => void; saved: boolean; dirty: boolean; variant?: "primary" | "secondary" }) {
  return <div className="np-save-wrap"><button type="button" className={`np-button np-button-${variant}`} onClick={onClick}><Save aria-hidden="true" /><span>{saved && !dirty ? "Preferências salvas" : "Salvar preferências"}</span></button>{saved && !dirty && <span className="np-saved-note"><Check aria-hidden="true" /> Salvo neste protótipo</span>}</div>;
}

export function SectionList({ content, toggle, variant = "default", groups = false, allowed }: { content: NotificationContent; toggle: (id: ContentKey) => void; variant?: string; groups?: boolean; allowed?: NotificationContent }) {
  const visibleGroups = groups ? ["Vencimentos", "Movimentações"] as const : [];
  if (!groups) return <div className={`np-options-list np-options-${variant}`}>{sections.map((item, index) => <ToggleRow key={item.id} item={item} disabled={allowed ? !allowed[item.id] : false} checked={content[item.id]} onToggle={() => toggle(item.id)} variant={variant} index={variant === "numbered" ? index + 1 : undefined} />)}</div>;
  return <div className="np-option-groups">{visibleGroups.map(group => <section className="np-option-group" key={group}>
    <h3>{group}<span>{sections.filter(item => item.group === group && content[item.id]).length} ativos</span></h3>
    <div className={`np-options-list np-options-${variant}`}>{sections.filter(item => item.group === group).map(item => <ToggleRow key={item.id} item={item} checked={content[item.id]} onToggle={() => toggle(item.id)} variant={variant} />)}</div>
  </section>)}</div>;
}

export function PrototypeHeader({ openPreview, save, saved, dirty }: { selectedCount: number; openPreview: () => void; save: () => void; saved: boolean; dirty: boolean }) {
  return <header className="np-prototype-header">
    <div className="np-header-copy"><span className="np-eyebrow"><Bell aria-hidden="true" /> NOTIFICAÇÕES INTERNAS</span><h2>Configure o seu resumo diário</h2><p>Escolha o horário e os assuntos que ajudam a acompanhar os recebíveis.</p></div>
    <div className="np-header-actions"><PreviewButton onClick={openPreview} variant="secondary" /><SaveButton onClick={save} saved={saved} dirty={dirty} /></div>
  </header>;
}

export function SummaryMailPreview({ content, time, timezone, onOpen }: { content: NotificationContent; time: string; timezone: string; onOpen: () => void }) {
  const selected = sections.filter(item => content[item.id]);
  return <aside className="np-mail-side" aria-label="Resumo da prévia">
    <div className="np-mail-side-top"><span className="np-mail-icon"><Mail aria-hidden="true" /></span><span className="np-live-dot"><i /> Prévia dinâmica</span></div>
    <span className="np-mail-label">RESUMO FINANCEIRO · AMANHÃ</span>
    <h3>Um e-mail com o que merece atenção.</h3>
    <p>Entrega diária às <strong>{time || "--:--"}</strong> no fuso selecionado.</p>
    <div className="np-selected-list">{selected.length ? selected.map(item => <span key={item.id}><CheckCircle2 aria-hidden="true" />{item.title}</span>) : <span className="np-empty-option">Nenhum assunto selecionado</span>}</div>
    <span className="np-mail-timezone">{timezone.replaceAll("_", " ")}</span>
    <button type="button" className="np-side-open" onClick={onOpen}>Abrir prévia do e-mail <span aria-hidden="true">↗</span></button>
  </aside>;
}

export function PreviewModal({ content, time, timezone, onClose, user = { nome: "Augusto Gabriel", email: "usuário interno" } }: { content: NotificationContent; time: string; timezone: string; onClose: () => void; user?: { nome: string; email: string } }) {
  const selected = sections.filter(item => content[item.id]);
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        const controls = dialogRef.current?.querySelectorAll<HTMLElement>('button, [href], input, select, [tabindex="0"]');
        if (!controls?.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); document.body.style.overflow = previousOverflow; previousFocus?.focus(); };
  }, [onClose]);

  return <div className="np-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className="np-preview-modal" role="dialog" aria-modal="true" aria-labelledby="np-preview-title">
      <header className="np-modal-header"><div><span className="np-eyebrow">SIMULAÇÃO DO ENVIO</span><h2 id="np-preview-title">Pré-visualização do e-mail</h2><p>O conteúdo acompanha as opções marcadas na tela.</p></div><button type="button" className="np-modal-close" onClick={onClose} aria-label="Fechar pré-visualização"><X aria-hidden="true" /></button></header>
      <div className="np-preview-notice"><span>i</span><p><strong>Prévia ilustrativa.</strong> Valores de exemplo não representam dados reais do sistema.</p></div>
      <div className="np-email-meta"><span>Para<strong>{user.nome} · {user.email}</strong></span><span>Envio previsto<strong>{time || "--:--"} · {timezone.replaceAll("_", " ")}</strong></span></div>
      {selected.length ? <iframe className="np-approved-email-preview" title="Resumo financeiro completo — prévia ilustrativa" srcDoc={renderDailySummaryHtml(emailPreviewData(content, timezone, user.nome))} sandbox="" /> : <div className="np-empty-preview"><Bell aria-hidden="true" /><strong>Nenhum assunto incluído</strong><span>Ative ao menos uma informação para compor o resumo.</span></div>}
      <footer className="np-modal-actions"><span><ShieldCheck aria-hidden="true" /> Somente usuários internos</span><button type="button" className="np-button np-button-primary" onClick={onClose}>Voltar às configurações</button></footer>
    </section>
  </div>;
}

