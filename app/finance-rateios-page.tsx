"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDownToLine, ArrowRight, ArrowUpFromLine, ArrowUpRight, Building2, CalendarDays, Check, ChevronDown, ChevronRight, FileText, Info, Network, SlidersHorizontal, TrendingDown, TrendingUp, UsersRound, X } from "lucide-react";
import { ModalPortal } from "./modal-portal";
import {
  RATEIO_DEMO_PARTNERS, RATEIO_DEMO_PERIODS, RATEIO_DEMO_PROPERTIES, RATEIO_GENERAL_SHARES,
  buildRateioSnapshot, getRateioHistory, getRateioShares, rateioMoney, rateioParticipation, rateioPercent, rateioPercentageInput, validRateioShares,
  type RateioPartner, type RateioPartnerResult, type RateioProperty, type RateioRuleOverrides, type RateioSnapshot,
} from "./finance-rateio-model";
import "./finance-rateios.css";

type View = "partners" | "properties" | "distribution";
type Dialog = { kind: "rules" } | { kind: "partner"; id: string } | { kind: "property"; id: string } | { kind: "period" };
const VIEWS: Array<{ id: View; label: string; icon: typeof UsersRound }> = [
  { id: "partners", label: "Por sócio", icon: UsersRound },
  { id: "properties", label: "Por imóvel", icon: Building2 },
  { id: "distribution", label: "Distribuição", icon: Network },
];

function Avatar({ partner, series }: { partner: RateioPartner; series?: number }) {
  return <span className="rr-avatar" aria-hidden="true" style={series === undefined ? undefined : { "--rr-series": "var(--rr-series-" + (series + 1) + ")" } as CSSProperties}>{partner.initials}</span>;
}
function Cover({ property }: { property: Pick<RateioProperty, "cover" | "name"> }) {
  const [failed, setFailed] = useState(false);
  return failed ? <span className="rr-cover-fallback"><Building2 aria-hidden="true" /></span> : <img src={property.cover} alt="" onError={() => setFailed(true)} />;
}
function Delta({ current, previous }: { current: number; previous?: number }) {
  if (!previous) return <span className="rr-delta is-neutral">Primeiro período</span>;
  const change = (current - previous) / Math.abs(previous) * 100;
  const Icon = change < 0 ? TrendingDown : TrendingUp;
  return <span className={"rr-delta " + (change < 0 ? "is-negative" : "")}><Icon aria-hidden="true" />{change > 0 ? "+" : ""}{new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(change)}%</span>;
}

export function FinanceRateiosPage() {
  const [view, setView] = useState<View>("partners");
  const [periodId, setPeriodId] = useState(RATEIO_DEMO_PERIODS.at(-1)!.id);
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [partnerId, setPartnerId] = useState(RATEIO_DEMO_PARTNERS[0].id);
  const [propertyFocus, setPropertyFocus] = useState("horizonte");
  const [rules, setRules] = useState<RateioRuleOverrides>({});
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [previewNotice, setPreviewNotice] = useState(false);
  const closeDialog = useCallback(() => setDialog(null), []);
  const snapshot = useMemo(() => buildRateioSnapshot(periodId, propertyFilter, rules), [periodId, propertyFilter, rules]);
  const allProperties = useMemo(() => buildRateioSnapshot(periodId, "all", rules), [periodId, rules]);
  const previousId = RATEIO_DEMO_PERIODS[RATEIO_DEMO_PERIODS.findIndex(period => period.id === periodId) - 1]?.id;
  const previous = useMemo(() => previousId ? buildRateioSnapshot(previousId, propertyFilter, rules) : undefined, [previousId, propertyFilter, rules]);
  const partner = snapshot.partners.find(item => item.id === partnerId) ?? snapshot.partners[0];
  const focusedProperty = snapshot.properties.find(item => item.id === propertyFocus) ?? snapshot.properties[0];
  const history = useMemo(() => getRateioHistory(partnerId, periodId, propertyFilter, rules), [partnerId, periodId, propertyFilter, rules]);
  const openProperty = (id: string) => setDialog({ kind: "property", id });

  return <div className="rateio-page">
    <section className="page-heading">
      <div><p className="eyebrow">Gestão financeira</p><h1>Rateios</h1><p>O resultado dos seus imóveis. A participação de cada sócio.</p></div>
      <div className="rr-heading-actions"><button type="button" className="secondary-button" onClick={() => setDialog({ kind: "rules" })}><SlidersHorizontal aria-hidden="true" />Regras de divisão</button><button type="button" className="primary-button" onClick={() => setDialog({ kind: "period" })}><CalendarDays aria-hidden="true" />Ver apuração</button></div>
    </section>
    <section className="rr-summary" aria-label="Resultado do período selecionado">
      <div className="rr-summary-lead"><span>Resultado atribuído aos sócios</span><strong>{rateioMoney(snapshot.netCents)}</strong><small><Delta current={snapshot.netCents} previous={previous?.netCents} />{previous ? "em relação ao período anterior" : "no período selecionado"}</small></div>
      <div className="rr-metric is-income"><span className="rr-metric-icon"><ArrowDownToLine aria-hidden="true" /></span><small>Receitas consideradas</small><strong>{rateioMoney(snapshot.incomeCents)}</strong><span>recebimentos do período</span></div>
      <div className="rr-metric is-expense"><span className="rr-metric-icon"><ArrowUpFromLine aria-hidden="true" /></span><small>Despesas consideradas</small><strong>{rateioMoney(snapshot.expenseCents)}</strong><span>custos incluídos na apuração</span></div>
      <div className="rr-metric"><span className="rr-metric-icon"><UsersRound aria-hidden="true" /></span><small>Participantes</small><strong>{snapshot.partners.filter(item => item.totalCents !== 0).length} sócios</strong><span>{snapshot.properties.length} {snapshot.properties.length === 1 ? "imóvel" : "imóveis"} na apuração</span></div>
    </section>
    <div className="rr-toolbar">
      <nav className="rr-view-tabs" role="tablist" aria-label="Visualização dos rateios">{VIEWS.map(({ id, label, icon: Icon }, index) => <button key={id} id={"rr-tab-" + id} role="tab" type="button" aria-selected={view === id} aria-controls="rr-view-panel" tabIndex={view === id ? 0 : -1} onClick={() => setView(id)} onKeyDown={event => {
        const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!offset && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? VIEWS.length - 1 : (index + offset + VIEWS.length) % VIEWS.length;
        setView(VIEWS[next].id);
        (event.currentTarget.parentElement?.children[next] as HTMLButtonElement | undefined)?.focus();
      }}><Icon aria-hidden="true" />{label}</button>)}</nav>
      <div className="rr-filters"><label className="rr-filter rr-period"><span className="sr-only">Período do rateio</span><CalendarDays aria-hidden="true" /><select aria-label="Período do rateio" value={periodId} onChange={event => setPeriodId(event.target.value)}>{RATEIO_DEMO_PERIODS.slice().reverse().map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select><ChevronDown aria-hidden="true" /></label><label className="rr-filter rr-property-filter"><span className="sr-only">Filtrar imóveis do rateio</span><select aria-label="Filtrar imóveis do rateio" value={propertyFilter} onChange={event => setPropertyFilter(event.target.value)}><option value="all">{RATEIO_DEMO_PROPERTIES.length} imóveis</option>{RATEIO_DEMO_PROPERTIES.map(property => <option key={property.id} value={property.id}>{property.name}</option>)}</select><ChevronDown aria-hidden="true" /></label><span className="rr-demo-badge"><i />Demonstração</span></div>
    </div>
    {previewNotice && <div className="rr-preview-notice" role="status"><Check aria-hidden="true" /><span>Os percentuais foram aplicados à demonstração.</span><button type="button" aria-label="Fechar aviso" onClick={() => setPreviewNotice(false)}><X aria-hidden="true" /></button></div>}
    <section id="rr-view-panel" role="tabpanel" aria-labelledby={"rr-tab-" + view}>
      {view === "partners" && <><div className="rr-section-heading"><div><h2>A carteira de cada sócio</h2><p>Selecione uma pessoa e explore o patrimônio que forma seu resultado.</p><small className="rr-swipe-hint">Deslize para escolher outro sócio</small></div><span className="rr-tag">{snapshot.period.label}</span></div><section className="rr-personal-workspace" aria-label="Carteira individual">
        <aside className="rr-partner-directory" aria-label="Selecionar sócio"><span className="rr-directory-label">Sócios · {snapshot.partners.length}</span><div className="rr-directory-list">{snapshot.partners.map(item => <button key={item.id} type="button" className={"rr-directory-person " + (item.id === partner.id ? "is-selected" : "")} aria-pressed={item.id === partner.id} onClick={() => setPartnerId(item.id)}><Avatar partner={item} /><span><strong title={item.name}>{item.name}</strong><small>{rateioMoney(item.totalCents, true)}</small></span><ChevronRight aria-hidden="true" /></button>)}</div><div className="rr-directory-total"><span>Resultado de todos os sócios</span><strong>{rateioMoney(snapshot.netCents, true)}</strong></div></aside>
        <div className="rr-personal-main">
          <header className="rr-personal-identity"><div className="rr-personal-name"><Avatar partner={partner} /><div><h3>{partner.name}</h3><small>{partner.sources.filter(source => source.amountCents !== 0).length} imóveis · {partner.sources.filter(source => source.specificRule && source.amountCents !== 0).length} regras específicas</small></div></div><div className="rr-personal-net"><small>Resultado atribuído em {snapshot.period.label.toLocaleLowerCase("pt-BR")}</small><strong>{rateioMoney(partner.totalCents)}</strong></div></header>
          <PartnerPortfolio partner={partner} onOpen={openProperty} />
          <div className="rr-personal-bottom"><Concentration partner={partner} onRules={() => setDialog({ kind: "rules" })} /><figure className="rr-history"><figcaption><span><strong>Evolução do resultado</strong><small>Últimos {history.length} {history.length === 1 ? "mês" : "meses"}</small></span><Delta current={partner.totalCents} previous={previous?.partners.find(item => item.id === partner.id)?.totalCents} /></figcaption><ol className="rr-history-bars">{history.map(period => <li key={period.id}><button type="button" onClick={() => setPeriodId(period.id)} aria-pressed={period.id === periodId} aria-label={period.label + ": " + rateioMoney(period.amountCents)} title={period.label + " · " + rateioMoney(period.amountCents)} className={period.id === periodId ? "is-current" : ""}><span className="rr-history-track"><i style={{ "--rr-bar-size": Math.max(3, Math.abs(period.amountCents) / Math.max(1, ...history.map(item => Math.abs(item.amountCents))) * 100) + "%" } as CSSProperties} /></span><small>{period.shortLabel}</small></button></li>)}</ol></figure></div>
          <div className="rr-personal-link"><span>Valores atribuídos conforme a regra de cada imóvel.</span><button className="rr-text-button rr-personal-statement" type="button" onClick={() => setDialog({ kind: "partner", id: partner.id })}><FileText aria-hidden="true" />Abrir demonstrativo <ArrowRight aria-hidden="true" /></button></div>
        </div>
      </section></>}
      {view === "properties" && <PropertyView snapshot={snapshot} selected={focusedProperty} onSelect={setPropertyFocus} onOpen={openProperty} />}
      {view === "distribution" && <DistributionView snapshot={snapshot} selected={focusedProperty} onSelect={setPropertyFocus} onRules={() => setDialog({ kind: "rules" })} />}
    </section>
    <p className="rr-demo-note"><Info aria-hidden="true" /><span>Dados de demonstração para validação visual. Seleções e simulações não alteram registros financeiros.</span></p>
    {dialog && <RateioDrawer title={dialog.kind === "rules" ? "Regras de divisão" : dialog.kind === "period" ? "Apuração do período" : "Demonstrativo"} onClose={closeDialog}>
      {dialog.kind === "rules" ? <RulePreview overrides={rules} onApply={(target, shares) => { setRules(current => ({ ...current, [target]: shares })); setPreviewNotice(true); closeDialog(); }} /> : <Statement dialog={dialog} snapshot={snapshot} allProperties={allProperties} />}
    </RateioDrawer>}
  </div>;
}

function PartnerPortfolio({ partner, onOpen }: { partner: RateioPartnerResult; onOpen: (id: string) => void }) {
  const sources = partner.sources.filter(source => source.amountCents !== 0).sort((a, b) => Math.abs(b.amountCents) - Math.abs(a.amountCents));
  if (!sources.length) return <div className="rr-empty"><Building2 aria-hidden="true" /><strong>Sem participação neste recorte</strong><p>Selecione outro imóvel ou sócio para consultar o resultado.</p></div>;
  const split = sources.length === 4 ? 2 : sources.length === 3 ? 1 : sources.length;
  const groups = [sources.slice(0, split), sources.slice(split)].filter(group => group.length);
  return <>
    <div className="rr-mosaic-heading"><h4>O patrimônio por trás do resultado</h4><span>Participação por imóvel</span></div>
    <div className="rr-portfolio-mosaic">{groups.map((group, index) => <div className={"rr-mosaic-level " + (index ? "is-compact" : "")} key={index}>
      {group.map(source => <button key={source.id} type="button" className="rr-source-tile" onClick={() => onOpen(source.id)} aria-label={"Ver demonstrativo de " + source.name + ", resultado atribuído: " + rateioMoney(source.amountCents) + ", participação no imóvel: " + rateioParticipation(source.participation) + ", " + rateioPercent(source.amountCents, partner.totalCents) + " do resultado de " + partner.name} style={{ flexGrow: Math.max(1, Math.abs(source.amountCents)), flexBasis: 0 }}>
        <span className="rr-source-cover"><Cover property={source} /><span className="rr-source-open" aria-hidden="true"><ArrowUpRight /></span></span>
        <span className="rr-source-data">
          <strong>{source.name}</strong><b>{rateioMoney(source.amountCents, true)}</b>
          <small>Participação no imóvel: <strong>{rateioParticipation(source.participation)}</strong></small>
          <small className="rr-result-share"><strong>{rateioPercent(source.amountCents, partner.totalCents)}</strong> do resultado de {partner.name.split(" ")[0]}</small>
        </span>
      </button>)}
    </div>)}</div>
  </>;
}

function Concentration({ partner, onRules }: { partner: RateioPartnerResult; onRules: () => void }) {
  const sources = partner.sources.filter(source => source.amountCents !== 0).sort((a, b) => Math.abs(b.amountCents) - Math.abs(a.amountCents)).slice(0, 2);
  const total = sources.reduce((sum, source) => sum + source.amountCents, 0);
  return <div className="rr-concentration"><span>Concentração do resultado</span><strong>{rateioPercent(total, partner.totalCents)}</strong><p>{sources.length ? "vieram de " + sources.map(source => source.name).join(" e ") + "." : "Não há valores atribuídos neste recorte."}</p><button className="rr-text-button" type="button" onClick={onRules}>Consultar participações <ArrowRight aria-hidden="true" /></button></div>;
}

function PropertyView({ snapshot, selected, onSelect, onOpen }: { snapshot: RateioSnapshot; selected?: RateioProperty; onSelect: (id: string) => void; onOpen: (id: string) => void }) {
  if (!selected) return <div className="rr-empty"><Building2 /><strong>Nenhum imóvel no recorte</strong></div>;
  return <><div className="rr-section-heading"><div><h2>O patrimônio que gera resultado</h2><p>Explore cada imóvel e veja como o resultado foi dividido.</p><small className="rr-swipe-hint">Deslize para escolher outro imóvel</small></div><span className="rr-tag">{snapshot.properties.length} imóveis</span></div><div className="rr-property-workspace"><div className="rr-property-grid">{snapshot.properties.map(property => <button key={property.id} type="button" className={"rr-property-tile " + (property.id === selected.id ? "is-selected" : "")} aria-pressed={property.id === selected.id} onClick={() => onSelect(property.id)}><span className="rr-property-cover"><Cover property={property} /><small>{property.specificRule ? "Divisão específica" : "Regra geral"}</small>{property.id === selected.id && <i><Check aria-hidden="true" /></i>}</span><span className="rr-property-data"><strong>{property.name}</strong><small>{property.city}</small><span>Resultado líquido</span><b>{rateioMoney(property.netCents, true)}</b><small>{property.shares.filter(share => share > 0).length} sócios · {rateioPercent(property.netCents, snapshot.netCents)} do total</small></span></button>)}</div><aside className="rr-property-inspector"><header><span>Imóvel em foco</span><h3>{selected.name}</h3><small>{selected.city}</small></header><div className="rr-property-total"><small>Resultado líquido do período</small><strong>{rateioMoney(selected.netCents)}</strong><div className="rr-inout"><span>Receitas<b>{rateioMoney(selected.incomeCents, true)}</b></span><span>Despesas<b>{rateioMoney(selected.expenseCents, true)}</b></span></div></div><div className="rr-property-split"><h4>Como o resultado foi dividido</h4><div className="rr-stacked" aria-hidden="true">{selected.shares.map((share, index) => share > 0 && <i key={index} style={{ flexGrow: share, background: "var(--rr-series-" + (index + 1) + ")" }} />)}</div>{snapshot.partners.map((partner, index) => selected.shares[index] > 0 && <ParticipationRow key={partner.id} partner={partner} amount={selected.allocations[index]} participation={selected.shares[index]} index={index} />)}</div><p className="rr-property-rule"><SlidersHorizontal aria-hidden="true" /><span>{selected.specificRule ? "Regra específica deste imóvel" : "Regra geral aplicada"}<small>Percentuais considerados na demonstração.</small></span></p><button type="button" className="primary-button rr-inspector-action" onClick={() => onOpen(selected.id)}><FileText aria-hidden="true" />Ver demonstrativo do imóvel <ArrowRight aria-hidden="true" /></button></aside></div></>;
}

function ParticipationRow({ partner, amount, participation, index }: { partner: RateioPartner; amount: number; participation: number; index: number }) {
  return <div className="rr-participation-row"><Avatar partner={partner} series={index} /><span><strong>{partner.name}</strong><small>{rateioParticipation(participation)} de participação</small></span><b>{rateioMoney(amount, true)}</b></div>;
}

function DistributionView({ snapshot, selected, onSelect, onRules }: { snapshot: RateioSnapshot; selected?: RateioProperty; onSelect: (id: string) => void; onRules: () => void }) {
  if (!selected) return <div className="rr-empty"><Network /><strong>Nenhuma distribuição neste recorte</strong></div>;
  const sourceY = snapshot.properties.map((_, index) => (index + 0.5) * 380 / snapshot.properties.length);
  const targetY = snapshot.partners.map((_, index) => (index + 0.5) * 380 / snapshot.partners.length);
  const unit = 50 / Math.max(1, ...snapshot.properties.map(property => Math.abs(property.netCents)), ...snapshot.partners.map(partner => Math.abs(partner.totalCents)));
  const sourceOffset = snapshot.properties.map(property => -Math.abs(property.netCents) * unit / 2);
  const targetOffset = snapshot.partners.map(partner => -Math.abs(partner.totalCents) * unit / 2);
  const connections: Array<{ key: string; sourceId: string; index: number; y1: number; y2: number; width: number; amount: number; participation: number }> = [];
  snapshot.properties.forEach((property, source) => snapshot.partners.forEach((partner, index) => {
    const amount = property.allocations[index], width = Math.abs(amount) * unit;
    const y1 = sourceY[source] + sourceOffset[source] + width / 2, y2 = targetY[index] + targetOffset[index] + width / 2;
    sourceOffset[source] += width; targetOffset[index] += width;
    if (amount) connections.push({ key: property.id + "-" + partner.id, sourceId: property.id, index, y1, y2, width, amount, participation: property.shares[index] });
  }));
  connections.sort((a, b) => Number(a.sourceId === selected.id) - Number(b.sourceId === selected.id));
  return <><section className="rr-flow-panel"><header><div><h2>De cada imóvel para cada sócio</h2><p>Selecione uma origem para destacar percentuais e valores atribuídos.</p></div><span className="rr-tag">{selected.name} em foco</span></header><div className="rr-flow-labels"><span>Imóvel · resultado líquido</span><span>Participações consideradas</span><span>Sócio · total do período</span></div><div className="rr-flow-canvas"><svg viewBox="0 0 1080 380" preserveAspectRatio="none" role="img" aria-label={"Distribuição do resultado de " + selected.name + " entre os sócios"}>{connections.map(connection => <path key={connection.key} d={"M208," + connection.y1 + " C390," + connection.y1 + " 670," + connection.y2 + " 858," + connection.y2} fill="none" stroke={"var(--rr-series-" + (connection.index + 1) + ")"} strokeWidth={connection.width} opacity={connection.sourceId === selected.id ? 0.72 : 0.06} />)}{connections.filter(connection => connection.sourceId === selected.id).map(connection => <g key={connection.key}><rect x="443" y={(connection.y1 + connection.y2) / 2 - 13} width="175" height="27" rx="7" /><text x="530" y={(connection.y1 + connection.y2) / 2 + 5} textAnchor="middle" fill={"var(--rr-series-" + (connection.index + 1) + ")"}>{rateioParticipation(connection.participation)} · {rateioMoney(connection.amount, true)}</text></g>)}</svg><div className="rr-flow-sources">{snapshot.properties.map(property => <button type="button" key={property.id} onClick={() => onSelect(property.id)} aria-pressed={property.id === selected.id} className={"rr-flow-node " + (property.id === selected.id ? "is-selected" : "")}><span className="rr-flow-cover"><Cover property={property} /></span><span><strong>{property.name}</strong><b>{rateioMoney(property.netCents, true)}</b><small>{property.specificRule ? "Regra específica" : "Regra geral"}</small></span></button>)}</div><div className="rr-flow-targets">{snapshot.partners.map((partner, index) => <div className="rr-flow-node" key={partner.id}><Avatar partner={partner} series={index} /><span><strong>{partner.name}</strong><b>{rateioMoney(partner.totalCents, true)}</b><small>Deste imóvel: {rateioMoney(selected.allocations[index], true)}</small></span></div>)}</div></div><div className="rr-flow-mobile"><label className="rr-mobile-origin">Imóvel em foco<select aria-label="Imóvel em foco na distribuição" value={selected.id} onChange={event => onSelect(event.target.value)}>{snapshot.properties.map(property => <option key={property.id} value={property.id}>{property.name}</option>)}</select></label><div className="rr-mobile-flow-total"><small>Resultado de {selected.name}</small><strong>{rateioMoney(selected.netCents)}</strong><span>Veja quanto foi atribuído a cada sócio.</span></div>{snapshot.partners.map((partner, index) => <ParticipationRow key={partner.id} partner={partner} amount={selected.allocations[index]} participation={selected.shares[index]} index={index} />)}</div><footer><Info aria-hidden="true" /><span>O destaque mostra a divisão do resultado de {selected.name}.</span><button type="button" className="rr-text-button" onClick={onRules}>Ver regras <ArrowRight aria-hidden="true" /></button></footer></section><details className="rr-matrix"><summary>Conferir participação por imóvel <ChevronDown aria-hidden="true" /></summary><div className="rr-table-scroll"><table><thead><tr><th>Imóvel</th>{snapshot.partners.map(partner => <th key={partner.id}>{partner.name}</th>)}<th>Total</th></tr></thead><tbody>{snapshot.properties.map(property => <tr key={property.id}><th>{property.name}</th>{property.allocations.map((amount, index) => <td key={index}>{rateioMoney(amount, true)}<small>{rateioParticipation(property.shares[index])}</small></td>)}<td>{rateioMoney(property.netCents, true)}</td></tr>)}</tbody></table></div></details></>;
}

function RateioDrawer({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("button, input, select")?.focus());
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      if (event.key !== "Tab") return;
      const controls = Array.from(panel.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]") ?? []).filter(element => element.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", handleKey);
    return () => { document.removeEventListener("keydown", handleKey); document.body.style.overflow = originalOverflow; window.requestAnimationFrame(() => { if (opener?.isConnected) opener.focus(); }); };
  }, [onClose]);
  return <ModalPortal><div className="modal-layer rr-dialog-layer" role="dialog" aria-modal="true" aria-labelledby="rr-dialog-title"><button className="drawer-backdrop" type="button" onClick={onClose} aria-label="Fechar painel de rateios" /><aside className="rr-drawer" ref={panel}><header><div><span>Rateios · demonstração</span><h2 id="rr-dialog-title">{title}</h2></div><button type="button" className="close-button" onClick={onClose} aria-label="Fechar painel"><X aria-hidden="true" /></button></header><div className="rr-drawer-body">{children}</div></aside></div></ModalPortal>;
}

function RulePreview({ overrides, onApply }: { overrides: RateioRuleOverrides; onApply: (target: string, shares: number[]) => void }) {
  const [target, setTarget] = useState("general");
  const [values, setValues] = useState(() => (overrides.general ?? RATEIO_GENERAL_SHARES).map(value => String(value / 100)));
  const parsed = values.map(rateioPercentageInput);
  const shares = parsed.map(value => value ?? 0);
  const valid = parsed.every(value => value !== null) && validRateioShares(shares);
  const total = shares.reduce((sum, value) => sum + value, 0);
  return <form onSubmit={event => { event.preventDefault(); if (valid) onApply(target, shares); }}><p className="rr-drawer-intro">Simule os percentuais e veja como mudam os resultados da demonstração.</p><label className="rr-rule-scope">Aplicação da regra<select value={target} onChange={event => { const next = event.target.value; setTarget(next); setValues((next === "general" ? overrides.general ?? RATEIO_GENERAL_SHARES : getRateioShares(next, overrides)).map(value => String(value / 100))); }}><option value="general">Regra geral</option>{RATEIO_DEMO_PROPERTIES.map(property => <option key={property.id} value={property.id}>{property.name}</option>)}</select></label><p className="rr-rule-hint">{target === "general" ? "Aplicada aos imóveis que não têm uma divisão específica." : "Esta divisão substitui a regra geral no imóvel selecionado."}</p><div className="rr-rule-partners">{RATEIO_DEMO_PARTNERS.map((partner, index) => <label key={partner.id}><Avatar partner={partner} /><span>{partner.name}</span><span className="rr-rule-percent"><input aria-label={"Participação de " + partner.name} inputMode="decimal" value={values[index]} onChange={event => setValues(current => current.map((value, position) => position === index ? event.target.value : value))} aria-invalid={parsed[index] === null} /><span>%</span></span></label>)}</div><div className={"rr-rule-total " + (valid ? "is-valid" : "is-invalid")} aria-live="polite"><span>Total distribuído</span><strong>{rateioParticipation(total)}</strong><small>{valid ? "Percentuais fecham em 100%." : "Informe percentuais válidos que somem 100%."}</small></div><p className="rr-rule-demo"><Info aria-hidden="true" />Esta simulação fica apenas na visualização atual. As regras operacionais ainda não são gravadas no sistema.</p><button type="submit" className="primary-button rr-rule-apply" disabled={!valid}><Check aria-hidden="true" />Aplicar à demonstração</button></form>;
}

function Statement({ dialog, snapshot, allProperties }: { dialog: Exclude<Dialog, { kind: "rules" }>; snapshot: RateioSnapshot; allProperties: RateioSnapshot }) {
  const property = dialog.kind === "property" ? allProperties.properties.find(item => item.id === dialog.id) : undefined;
  const partner = dialog.kind === "partner" ? snapshot.partners.find(item => item.id === dialog.id) : undefined;
  const title = property?.name ?? partner?.name ?? snapshot.period.label;
  const total = property?.netCents ?? partner?.totalCents ?? snapshot.netCents;
  return <><p className="rr-drawer-period">{snapshot.period.label} · dados de demonstração</p><h3 className="rr-statement-name">{title}</h3><div className="rr-statement-total"><small>Resultado atribuído</small><strong>{rateioMoney(total)}</strong></div>{property ? <><div className="rr-inout"><span>Receitas<b>{rateioMoney(property.incomeCents)}</b></span><span>Despesas<b>{rateioMoney(property.expenseCents)}</b></span></div>{RATEIO_DEMO_PARTNERS.map((item, index) => <ParticipationRow key={item.id} partner={item} amount={property.allocations[index]} participation={property.shares[index]} index={index} />)}</> : partner ? <div className="rr-statement-sources">{partner.sources.map(source => <div key={source.id}><span className="rr-statement-cover"><Cover property={source} /></span><span><strong>{source.name}</strong><small>{rateioParticipation(source.participation)} de participação</small></span><b>{rateioMoney(source.amountCents)}</b></div>)}</div> : <><div className="rr-inout"><span>Receitas<b>{rateioMoney(snapshot.incomeCents)}</b></span><span>Despesas<b>{rateioMoney(snapshot.expenseCents)}</b></span></div>{snapshot.partners.map((item, index) => <ParticipationRow key={item.id} partner={item} amount={item.totalCents} participation={snapshot.netCents ? Math.round(item.totalCents / snapshot.netCents * 10000) : 0} index={index} />)}</>}<p className="rr-rule-demo"><Info aria-hidden="true" />Resultado atribuído representa a participação no exemplo. Não é um pagamento realizado ao sócio.</p></>;
}
