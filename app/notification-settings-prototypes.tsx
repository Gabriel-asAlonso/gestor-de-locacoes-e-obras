"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell, CalendarClock, Check, CheckCircle2, ChevronDown, Clock3, Eye,
  FileClock, Mail, ReceiptText, Save, ShieldCheck, Wallet, X, LayoutDashboard, Building2, Settings, ChevronRight, ArrowLeft, ArrowRight, Menu,
} from "lucide-react";

import { sections, timezones, TimezoneSelect, ScheduleFields, SectionList, PreviewButton, SaveButton, PrototypeHeader, SummaryMailPreview, PreviewModal, type NotificationContent, type ContentKey } from "./notification-settings-ui";

type PrototypeId = "digest" | "groups" | "dispatch" | "workspace" | "wide" | "journey";
const prototypeOptions: Array<{ id: PrototypeId; number: string; name: string; description: string; structure: string }> = [
  { id: "workspace", number: "04", name: "Central de preferências", description: "Navegação lateral e página operacional completa.", structure: "Página com sidebar" },
  { id: "wide", number: "05", name: "Rotina em panorama", description: "Navegação superior e configurações em faixas amplas.", structure: "Página horizontal" },
  { id: "journey", number: "06", name: "Configuração guiada", description: "Três etapas com conferência antes de salvar.", structure: "Página por etapas" },
  { id: "digest", number: "01", name: "Resumo em foco", description: "Configurações ao lado da prévia do e-mail.", structure: "Duas colunas" },
  { id: "groups", number: "02", name: "Preferências por assunto", description: "Envio separado do conteúdo, em uma lista direta.", structure: "Fluxo vertical" },
  { id: "dispatch", number: "03", name: "Mesa de envio", description: "Horário em um painel marinho; conteúdo em linhas abertas.", structure: "Painel dividido" },
];

export function NotificationSettingsPrototypes() {
  const [active, setActive] = useState<PrototypeId>("workspace");
  const [time, setTime] = useState("08:00");
  const [timezone, setTimezone] = useState("America/Sao_Paulo");
  const [content, setContent] = useState<NotificationContent>({ dueSoon: true, overdue: true, newCharges: true, receipts: true, payables: true, contractExpirations: true });
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const selectedCount = useMemo(() => sections.filter(item => content[item.id]).length, [content]);

  const updateTime = (value: string) => { setTime(value); setDirty(true); setSaved(false); };
  const updateTimezone = (value: string) => { setTimezone(value); setDirty(true); setSaved(false); };
  const toggle = (id: ContentKey) => { setContent(current => ({ ...current, [id]: !current[id] })); setDirty(true); setSaved(false); };
  const save = () => { setDirty(false); setSaved(true); };
  const scheduleProps = { time, timezone, setTime: updateTime, setTimezone: updateTimezone };

  if (["workspace", "wide", "journey"].includes(active)) return <main className={`np-prototype-page np-full-page np-full-${active}`}>
    <nav className="nf-gallery" aria-label="Comparar protótipos"><span><Eye size={15} /> Protótipos</span>{prototypeOptions.map(option => <button key={option.id} type="button" aria-pressed={active === option.id} onClick={() => setActive(option.id)}><b>{option.number}</b> {option.name}</button>)}<small>Dados ilustrativos</small></nav>
    <FullScreenLayout key={active} variant={active as "workspace" | "wide" | "journey"} scheduleProps={scheduleProps} content={content} toggle={toggle} selectedCount={selectedCount} openPreview={() => setPreviewOpen(true)} save={save} saved={saved} dirty={dirty} />
    {previewOpen && <PreviewModal content={content} time={time} timezone={timezone} onClose={() => setPreviewOpen(false)} />}
  </main>;

  return <main className={`np-prototype-page np-prototype-${active}`}>
    <div className="np-page-inner">
      <div className="np-prototype-banner"><span><Eye aria-hidden="true" /> Galeria de propostas</span><strong>Protótipo visual · sem salvar no sistema</strong></div>
      <header className="np-page-title"><div><span className="np-page-kicker">JCK / CHECKY <i /> CONFIGURAÇÕES</span><h1>Notificações por e-mail</h1><p>Três formas de organizar o resumo diário para os usuários internos.</p></div><span className="np-internal-pill"><ShieldCheck aria-hidden="true" /> Somente uso interno</span></header>
      <nav className="np-prototype-chooser" role="tablist" aria-label="Escolher layout do protótipo">{prototypeOptions.map((option, index) => <button type="button" role="tab" key={option.id} aria-selected={active === option.id} aria-controls="np-selected-prototype" className={`np-choice ${active === option.id ? "np-choice-active" : ""}`} onClick={() => setActive(option.id)}><span className="np-choice-number">{option.number}</span><span className="np-choice-copy"><strong>{option.name}</strong><small>{option.description}</small></span><span className="np-choice-structure">{option.structure}</span></button>)}</nav>
      <div id="np-selected-prototype" role="tabpanel" aria-label={prototypeOptions.find(option => option.id === active)?.name}>
        <PrototypeHeader selectedCount={selectedCount} openPreview={() => setPreviewOpen(true)} save={save} saved={saved} dirty={dirty} />
        {active === "digest" && <DigestLayout scheduleProps={scheduleProps} content={content} toggle={toggle} selectedCount={selectedCount} openPreview={() => setPreviewOpen(true)} save={save} saved={saved} dirty={dirty} />}
        {active === "groups" && <GroupsLayout selectedCount={selectedCount} scheduleProps={scheduleProps} content={content} toggle={toggle} openPreview={() => setPreviewOpen(true)} save={save} saved={saved} dirty={dirty} />}
        {active === "dispatch" && <DispatchLayout selectedCount={selectedCount} scheduleProps={scheduleProps} content={content} toggle={toggle} openPreview={() => setPreviewOpen(true)} save={save} saved={saved} dirty={dirty} />}
      </div>
      <footer className="np-page-footnote"><span><ShieldCheck aria-hidden="true" /> Avisos destinados apenas a usuários internos.</span><span>O painel de preferências e a prévia usam dados demonstrativos.</span></footer>
    </div>
    {previewOpen && <PreviewModal content={content} time={time} timezone={timezone} onClose={() => setPreviewOpen(false)} />}
  </main>;
}

type LayoutProps = {
  scheduleProps: { time: string; timezone: string; setTime: (value: string) => void; setTimezone: (value: string) => void };
  content: NotificationContent;
  toggle: (id: ContentKey) => void;
  selectedCount: number;
  openPreview: () => void;
  save: () => void;
  saved: boolean;
  dirty: boolean;
};

function FullScreenLayout(props: LayoutProps & { variant: "workspace" | "wide" | "journey" }) {
  const { variant, scheduleProps, content, toggle, selectedCount, openPreview, save, saved, dirty } = props;
  const [step, setStep] = useState(0);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(0);
  useEffect(() => {
    if (previousStep.current !== step) {
      stepHeadingRef.current?.focus({ preventScroll: true });
      stepHeadingRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
      previousStep.current = step;
    }
  }, [step]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const valid = () => {
    if (!scheduleProps.time) { setError("Escolha o horário de envio para continuar."); return false; }
    if (!selectedCount) { setError("Selecione pelo menos um assunto para compor o resumo."); return false; }
    setError(""); return true;
  };
  const confirm = () => { if (valid()) save(); };
  const brand = <div className="nf-brand"><span>L·R</span><div>JCK / Checky<small>Locações e recebíveis</small></div></div>;
  const account = <div className="nf-account"><span>AG</span><div>Augusto Gabriel<small>Conta interna</small></div></div>;
  const navigation = <nav className={`nf-app-nav ${menuOpen ? "nf-mobile-nav-open" : ""}`} aria-label="Navegação ilustrativa"><span><LayoutDashboard /> Visão geral</span><span><Building2 /> Imóveis</span><span><ReceiptText /> Cobranças</span><span><Wallet /> Fluxo de caixa</span><span className="nf-nav-active"><Settings /> Configurações</span></nav>;
  const status = <span className="nf-status" role="status">{saved && !dirty ? <><CheckCircle2 /> Preferências salvas no protótipo</> : dirty ? "Alterações não salvas" : "Resumo diário · uso interno"}</span>;
  const actions = <div className="nf-actions"><PreviewButton onClick={openPreview} variant="secondary" /><SaveButton onClick={confirm} saved={saved} dirty={dirty} /></div>;
  const delivery = <div className="nf-delivery"><div className="nf-section-title"><Clock3 /><div><h3>Quando você quer receber?</h3><p>Um único resumo por dia, no horário local escolhido.</p></div></div><ScheduleFields {...scheduleProps} /><div className="nf-recipient"><ShieldCheck /><span><strong>Destinatário interno</strong><small>Augusto Gabriel · augusto.gabriel0212@gmail.com</small></span><span className="nf-only-internal">Somente você</span></div></div>;
  const contents = <div className="nf-contents"><div className="nf-section-title"><Mail /><div><h3>O que vai no seu resumo?</h3><p>Selecione os assuntos que ajudam na sua rotina financeira.</p></div><span className="nf-count">{selectedCount} de 4</span></div><SectionList content={content} toggle={toggle} variant="flat" /></div>;
  const heading = <><span className="nf-breadcrumb">Configurações <ChevronRight /> Notificações por e-mail</span><div className="nf-page-heading"><div><span className="np-eyebrow">SUA ROTINA FINANCEIRA</span><h1>Notificações por e-mail</h1><p>As informações certas, reunidas no seu resumo diário.</p></div>{variant !== "journey" && actions}</div></>;

  return <div className={`nf-shell nf-shell-${variant}`}>
    {variant === "workspace" && <aside className={`nf-sidebar ${menuOpen ? "nf-sidebar-open" : ""}`}>{brand}<button className="nf-mobile-close" onClick={() => setMenuOpen(false)} aria-label="Fechar menu"><X /></button><span className="nf-nav-label">GESTÃO DE LOCAÇÕES</span>{navigation}<div className="nf-sidebar-bottom"><ShieldCheck /><p>Informações financeiras<br /><strong>sempre por perto.</strong></p></div>{account}</aside>}
    {variant === "journey" && <aside className="nf-icon-rail"><span className="nf-rail-brand">L·R</span><LayoutDashboard /><Building2 /><ReceiptText /><span className="nf-rail-active"><Settings /></span><span className="nf-rail-account">AG</span></aside>}
    <div className="nf-workspace">
      <header className="nf-app-header">{variant === "wide" ? brand : <div className="nf-header-context">{variant === "workspace" && <button className="nf-mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Abrir menu"><Menu /></button>}<Settings /><span>Configurações da conta</span></div>}{variant === "wide" && <><button className="nf-mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Alternar navegação" aria-expanded={menuOpen}><Menu /></button>{navigation}</>}{account}</header>
      <div className="nf-page-content">
        {heading}
        {error && <p className="nf-error" role="alert">{error}</p>}
        {variant === "workspace" && <div className="nf-central-grid"><div className="nf-central-settings"><section>{delivery}</section><section>{contents}</section><footer className="nf-save-footer">{status}<button className="nf-text-button" onClick={openPreview}><Eye /> Conferir e-mail <ChevronRight /></button></footer></div><aside className="nf-context"><span className="nf-context-icon"><Mail /></span><span className="np-eyebrow">SEU RESUMO</span><h2>Uma visão do dia.<br />No seu e-mail.</h2><div className="nf-big-time">{scheduleProps.time || "--:--"}</div><p>Todos os dias · {timezones.find(zone => zone.value === scheduleProps.timezone)?.label.split(" · ")[0]}</p><div className="nf-context-list">{sections.filter(item => content[item.id]).map(item => <span key={item.id}><Check />{item.title}</span>)}{!selectedCount && <span>Nenhum assunto selecionado</span>}</div><button className="nf-text-button" onClick={openPreview}>Ver prévia completa <ArrowRight /></button><small>Envio exclusivo para o usuário interno.<br />Locatários não recebem estes avisos.</small></aside></div>}
        {variant === "wide" && <><nav className="nf-local-tabs" aria-label="Seções da página"><a href="#nf-schedule">Entrega diária</a><a href="#nf-content">Conteúdo do resumo</a><button onClick={openPreview}>Prévia do e-mail <Eye /></button></nav><section id="nf-schedule" className="nf-wide-section"><div className="nf-wide-intro"><span className="np-eyebrow">ENTREGA</span><h2>Seu dia começa <br />bem informado.</h2><p>Configure uma vez e ajuste sempre que precisar.</p><span className="nf-daily-chip"><CalendarClock /> Um e-mail por dia</span></div>{delivery}</section><section id="nf-content" className="nf-wide-section nf-wide-content"><div className="nf-wide-intro"><span className="np-eyebrow">CONTEÚDO</span><h2>Você escolhe <br />o que acompanhar.</h2><p>Os assuntos selecionados formam um único e-mail.</p><span className="nf-count">{selectedCount} assuntos selecionados</span></div>{contents}</section><footer className="nf-wide-footer">{status}<span><ShieldCheck /> Exclusivo para uso interno</span>{actions}</footer></>}
        {variant === "journey" && <><div className="nf-steps" aria-label="Etapas da configuração">{["Horário e destinatário", "Conteúdo do resumo", "Conferir e salvar"].map((label, index) => <button type="button" key={label} onClick={() => setStep(index)} aria-current={step === index ? "step" : undefined} className={step === index ? "nf-step-active" : ""}><span>{index < step ? <Check /> : index + 1}</span><strong>{label}</strong><ChevronRight /></button>)}</div><div className="nf-journey-body"><section className="nf-step-content"><span className="np-eyebrow">ETAPA {step + 1} DE 3</span><h2 ref={stepHeadingRef} tabIndex={-1}>{["Defina a sua rotina de envio", "Monte o seu resumo diário", "Tudo pronto para o próximo resumo?"][step]}</h2><p className="nf-step-description">{["Escolha o melhor momento para conferir suas finanças.", "Ative os blocos de informação que deseja receber.", "Revise as escolhas e confira o e-mail antes de salvar."][step]}</p>{step === 0 && delivery}{step === 1 && contents}{step === 2 && <div className="nf-review"><div><Clock3 /><span>Horário do envio<strong>{scheduleProps.time || "Não definido"} · {scheduleProps.timezone}</strong></span><button onClick={() => setStep(0)}>Editar</button></div><div><Mail /><span>Conteúdo selecionado<strong>{selectedCount} assuntos no resumo diário</strong></span><button onClick={() => setStep(1)}>Editar</button></div><div><ShieldCheck /><span>Destinatário<strong>augusto.gabriel0212@gmail.com</strong></span></div><PreviewButton onClick={openPreview} variant="secondary" /></div>}<footer className="nf-step-footer"><button className="nf-text-button" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft /> Voltar</button>{step < 2 ? <button className="np-button np-button-primary" onClick={() => { if (valid()) setStep(step + 1); }}>Continuar <ArrowRight /></button> : <SaveButton onClick={confirm} saved={saved} dirty={dirty} />}</footer></section><aside className="nf-journey-summary"><span className="np-eyebrow">ACOMPANHE SUAS ESCOLHAS</span><h3>Seu próximo resumo</h3><div className="nf-summary-time"><Clock3 /><strong>{scheduleProps.time || "--:--"}</strong><span>Todos os dias<br />{timezones.find(zone => zone.value === scheduleProps.timezone)?.label.split(" · ")[0]}</span></div><div className="nf-context-list">{sections.map(item => <span className={!content[item.id] ? "nf-excluded" : ""} key={item.id}>{content[item.id] ? <Check /> : <X />}{item.title}</span>)}</div><button className="nf-text-button" onClick={openPreview}><Eye /> Pré-visualizar e-mail</button><div className="nf-summary-note"><ShieldCheck /><p>Um lembrete para você.<br />Nenhum e-mail ao locatário.</p></div>{status}</aside></div></>}
        <p className="nf-prototype-note">Protótipo para aprovação de layout · preferências simuladas nesta página</p>
      </div>
    </div>
  </div>;
}

function DigestLayout({ scheduleProps, content, toggle, selectedCount, openPreview, save, saved, dirty }: LayoutProps) {
  return <div className="np-layout np-layout-digest">
    <div className="np-digest-main">
      <section className="np-panel np-delivery-panel"><div className="np-section-heading"><span className="np-section-icon"><Clock3 aria-hidden="true" /></span><div><span className="np-section-overline">ENTREGA</span><h3>Horário do resumo</h3><p>Defina quando o e-mail diário deve chegar.</p></div><span className="np-everyday-chip">Todos os dias</span></div><ScheduleFields {...scheduleProps} /></section>
      <section className="np-panel np-content-panel"><div className="np-section-heading"><span className="np-section-icon"><ReceiptText aria-hidden="true" /></span><div><span className="np-section-overline">CONTEÚDO</span><h3>O que incluir no e-mail?</h3><p>Ative somente as informações úteis para sua rotina.</p></div><span className="np-count-chip">{selectedCount} de 4</span></div><SectionList content={content} toggle={toggle} /></section>
      <div className="np-save-bar"><span>{dirty ? "Você tem alterações não salvas." : saved ? "Suas preferências foram atualizadas neste protótipo." : "As preferências podem ser editadas a qualquer momento."}</span><SaveButton onClick={save} saved={saved} dirty={dirty} /></div>
    </div>
    <SummaryMailPreview content={content} time={scheduleProps.time} timezone={scheduleProps.timezone} onOpen={openPreview} />
  </div>;
}

function GroupsLayout({ scheduleProps, content, toggle, openPreview, save, saved, dirty }: LayoutProps) {
  return <div className="np-layout np-layout-groups">
    <aside className="np-groups-rail"><span className="np-groups-rail-icon"><Mail aria-hidden="true" /></span><span className="np-section-overline">FREQUÊNCIA</span><h3>Um resumo. Todo dia.</h3><p>Um único envio concentra o que pede sua atenção.</p><ScheduleFields {...scheduleProps} compact /><div className="np-groups-rail-note"><ShieldCheck aria-hidden="true" /><span>O destinatário é o usuário interno da conta.</span></div></aside>
    <div className="np-groups-content"><div className="np-groups-content-head"><div><span className="np-section-overline">ASSUNTOS DO E-MAIL</span><h3>Selecione as informações</h3><p>O conteúdo da prévia muda conforme você ativa ou desativa cada assunto.</p></div><span className="np-selection-count"><strong>{sections.filter(item => content[item.id]).length}</strong><small>assuntos<br />selecionados</small></span></div>
      <SectionList content={content} toggle={toggle} groups variant="flat" />
      <div className="np-groups-bottom"><div className="np-bottom-caption"><span className="np-live-line" />Enviado apenas a usuários internos. Locatários não recebem esses avisos.</div><div><PreviewButton onClick={openPreview} variant="secondary" /><SaveButton onClick={save} saved={saved} dirty={dirty} /></div></div>
    </div>
  </div>;
}

function DispatchLayout({ scheduleProps, content, toggle, openPreview, save, saved, dirty }: LayoutProps) {
  return <div className="np-layout np-layout-dispatch">
    <aside className="np-dispatch-panel"><div className="np-dispatch-topline"><span className="np-dispatch-mark">L·R</span><span>ROTINA DE ENVIO</span><i /></div><div className="np-dispatch-copy"><span className="np-dispatch-eyebrow">RESUMO DIÁRIO</span><h3>Comece o dia no ritmo certo.</h3><p>Escolha o horário local em que o resumo deve chegar.</p></div>
      <div className="np-clock-block"><span>HORA PROGRAMADA</span><label><input type="time" value={scheduleProps.time} onChange={event => scheduleProps.setTime(event.target.value)} aria-label="Horário padrão de envio" /><Clock3 aria-hidden="true" /></label><small>Todos os dias</small></div>
      <TimezoneSelect value={scheduleProps.timezone} onChange={scheduleProps.setTimezone} dark />
      <div className="np-dispatch-endpoint"><span className="np-endpoint-dot" /><span><strong>Destinatário</strong><small>Usuário interno · Augusto Gabriel</small></span></div>
      <div className="np-dispatch-foot"><ShieldCheck aria-hidden="true" /> Envio interno. Sem mensagens ao locatário.</div>
    </aside>
    <div className="np-dispatch-content"><div className="np-dispatch-heading"><div><span className="np-section-overline">CONTEÚDO DO E-MAIL</span><h3>O que precisa chegar até você?</h3><p>Marque os blocos que devem compor o resumo diário.</p></div><span className="np-count-orbit"><strong>{sections.filter(item => content[item.id]).length}</strong><small>/ 4</small></span></div>
      <SectionList content={content} toggle={toggle} variant="numbered" />
      <div className="np-dispatch-actions"><div><strong>{dirty ? "Alterações pendentes" : saved ? "Preferências salvas" : "Configuração local do protótipo"}</strong><span>{dirty ? "Salve para atualizar a prévia simulada." : "Os dados não são enviados ao sistema."}</span></div><div><PreviewButton onClick={openPreview} variant="secondary" /><SaveButton onClick={save} saved={saved} dirty={dirty} /></div></div>
    </div>
  </div>;
}




