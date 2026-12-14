"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Building2, CalendarDays, Check, CircleHelp, Clock3, Coins, Download, FileText, History, Layers3, Plus, Printer, RefreshCw, Save, UsersRound } from "lucide-react";
import { apiClient } from "./services/auth.service";
import "./finance-rateios-operational.css";

type Unit = { id: string; nome: string; codigo: string | null; imovelId: string };
type Property = { id: string; nome: string; codigo: string | null; unidades: Unit[] };
type Partner = { id: string; nome: string };
type Distribution = { socioId: string; socioNome: string; percentual: string };
type Rule = { id: string; alvoTipo: "imovel" | "unidade"; imovelId: string; unidadeId: string | null; vigenteDesde: string; vigenteAte: string | null; distribuicoes: Distribution[] };
type Configuration = { imoveis: Property[]; socios: Partner[]; regras: Rule[] };
type ExpenseAllocation = { unidadeId: string; unidadeNome: string; valor: string };
type PropertyExpense = { id: string; codigo: string | null; descricao: string; fornecedor: string; valor: string; vencimento: string; alocacoes: ExpenseAllocation[] };
type Tab = "apuracao" | "regras" | "despesas";
type ApurationTarget = { key: string; tipo: "imovel" | "unidade"; imovelId: string; imovelNome: string; unidadeId: string | null; unidadeNome: string | null; receitasCents: number; despesasCents: number; resultadoCents: number; saldoAnteriorCents: number; resultadoDisponivelCents: number; saldoNegativoSeguinteCents: number; regraCompleta: boolean; regraDistribuicoes: Array<{ socioId: string; socioNome: string; percentualCentesimos: number; valorCents: number }>; movimentos: Array<{ tipo: "receita" | "despesa"; descricao: string; referencia: string; data: string; valorCents: number }> };
type ApurationPartner = { socioId: string; socioNome: string; totalCents: number; itens: Array<{ alvoKey: string; alvoNome: string; valorCents: number; percentualCentesimos: number }> };
type Apuration = { competencia: string; geradaEm: string; estado: "aberto" | "fechado"; versaoFechamento: number | null; totalReceitasCents: number; totalDespesasCents: number; resultadoCents: number; receitasAlocadasCents: number; despesasAlocadasCents: number; pendencias: string[]; avisos: string[]; alvos: ApurationTarget[]; socios: ApurationPartner[] };
type CloseVersion = { id: string; competencia: string; versao: number; motivo: string | null; fechadoEm: string; totalReceitasCents: number; totalDespesasCents: number; resultadoCents: number; demonstrativo: Apuration };
type ApurationResponse = Apuration & { fechamentoAtual: CloseVersion | null };

const money = (value: string | number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);
const percentLabel = (value: number) => `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(value)}%`;
const periodNow = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; };
const periodLabel = (period: string) => {
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(year!, month! - 1, 1));
};
const asCents = (value: string | number) => Math.round((Number(value) || 0) * 100);

function getRule(rules: Rule[], type: "imovel" | "unidade", propertyId: string, unitId: string | null, period: string) {
  return rules.find(rule => rule.alvoTipo === type && rule.imovelId === propertyId && rule.unidadeId === unitId
    && rule.vigenteDesde <= period && (!rule.vigenteAte || period < rule.vigenteAte));
}

function ruleTotal(rule?: Rule) {
  return (rule?.distribuicoes ?? []).reduce((total, item) => total + asCents(item.percentual), 0);
}

export function FinanceRateiosPage() {
  const [configuration, setConfiguration] = useState<Configuration | null>(null);
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [period, setPeriod] = useState(periodNow);
  const [tab, setTab] = useState<Tab>("apuracao");
  const [targetType, setTargetType] = useState<"imovel" | "unidade">("imovel");
  const [targetUnitId, setTargetUnitId] = useState("");
  const [percentages, setPercentages] = useState<Record<string, string>>({});
  const [expenses, setExpenses] = useState<PropertyExpense[]>([]);
  const [expenseDraftId, setExpenseDraftId] = useState("");
  const [expenseDraft, setExpenseDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiClient.request<Configuration>("/rateios/configuracoes", { signal: controller.signal })
      .then(data => { setConfiguration(data); setSelectedPropertyId(current => current || data.imoveis[0]?.id || ""); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Não foi possível carregar as regras."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const selectedProperty = configuration?.imoveis.find(property => property.id === selectedPropertyId);
  const selectedRule = useMemo(() => {
    if (!configuration || !selectedProperty) return undefined;
    if (targetType === "imovel") return getRule(configuration.regras, "imovel", selectedProperty.id, null, period);
    return getRule(configuration.regras, "unidade", selectedProperty.id, targetUnitId || null, period)
      ?? getRule(configuration.regras, "imovel", selectedProperty.id, null, period);
  }, [configuration, period, selectedProperty, targetType, targetUnitId]);
  const exactTargetRule = targetType === "imovel" ? selectedRule : configuration && selectedProperty
    ? getRule(configuration.regras, "unidade", selectedProperty.id, targetUnitId || null, period) : undefined;
  const currentTotal = Object.values(percentages).reduce((total, value) => total + asCents(value), 0);
  const currentRules = (configuration?.regras ?? []).filter(rule => rule.vigenteDesde <= period && (!rule.vigenteAte || period < rule.vigenteAte));
  const propertyRuleCount = currentRules.filter(rule => rule.alvoTipo === "imovel").length;
  const unitRuleCount = currentRules.filter(rule => rule.alvoTipo === "unidade").length;
  const draftCount = currentRules.filter(rule => ruleTotal(rule) !== 10_000).length;

  useEffect(() => {
    if (!configuration || !selectedProperty) return;
    const chosen = targetType === "imovel"
      ? getRule(configuration.regras, "imovel", selectedProperty.id, null, period)
      : getRule(configuration.regras, "unidade", selectedProperty.id, targetUnitId || null, period)
        ?? getRule(configuration.regras, "imovel", selectedProperty.id, null, period);
    const values = Object.fromEntries(configuration.socios.map(partner => [partner.id,
      chosen?.distribuicoes.find(item => item.socioId === partner.id)?.percentual ?? "0"]));
    setPercentages(values);
  }, [configuration, period, selectedProperty, targetType, targetUnitId]);

  useEffect(() => {
    if (targetType !== "unidade" || selectedProperty?.unidades.some(unit => unit.id === targetUnitId)) return;
    setTargetUnitId(selectedProperty?.unidades[0]?.id ?? "");
  }, [selectedProperty, targetType, targetUnitId]);

  useEffect(() => {
    if (tab !== "despesas" || !selectedPropertyId) return;
    const controller = new AbortController();
    setLoadingExpenses(true);
    setExpenseDraftId("");
    apiClient.request<{ data: PropertyExpense[] }>(`/rateios/imoveis/${selectedPropertyId}/despesas`, { signal: controller.signal })
      .then(result => setExpenses(result.data))
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Não foi possível carregar as despesas deste imóvel."); })
      .finally(() => { if (!controller.signal.aborted) setLoadingExpenses(false); });
    return () => controller.abort();
  }, [selectedPropertyId, tab]);

  const selectProperty = (id: string) => { setSelectedPropertyId(id); setError(""); setNotice(""); setTargetType("imovel"); setTargetUnitId(""); };
  const selectTarget = (type: "imovel" | "unidade", unitId = "") => { setTargetType(type); setTargetUnitId(unitId); setError(""); setNotice(""); };

  const saveRule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedProperty || !configuration || currentTotal > 10_000) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await apiClient.request<Configuration>("/rateios/regras", { method: "POST", body: JSON.stringify({
        alvoTipo: targetType, imovelId: selectedProperty.id, unidadeId: targetType === "unidade" ? targetUnitId : null,
        vigenteDesde: period,
        distribuicoes: configuration.socios.map(partner => ({ socioId: partner.id, percentual: (Number(percentages[partner.id]) || 0).toFixed(2) })).filter(row => Number(row.percentual) > 0),
      }) });
      setConfiguration(result);
      setNotice(currentTotal === 10_000 ? "Regra salva. Ela será carregada automaticamente nas próximas competências." : "Rascunho salvo. A apuração ficará bloqueada até a soma chegar a 100%.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível salvar a regra."); }
    finally { setSaving(false); }
  };

  const beginExpenseEdit = (expense: PropertyExpense) => {
    setExpenseDraftId(expense.id);
    setExpenseDraft(Object.fromEntries(selectedProperty?.unidades.map(unit => [unit.id,
      expense.alocacoes.find(item => item.unidadeId === unit.id)?.valor ?? ""] ) ?? []));
    setError(""); setNotice("");
  };
  const saveExpenseSplit = async (expense: PropertyExpense) => {
    const alocacoes = Object.entries(expenseDraft).filter(([, value]) => Number(value) > 0)
      .map(([unidadeId, valor]) => ({ unidadeId, valor: Number(valor).toFixed(2) }));
    const sum = alocacoes.reduce((total, item) => total + asCents(item.valor), 0);
    if (alocacoes.length && sum !== asCents(expense.valor)) {
      setError("A soma distribuída deve ser igual ao valor total da despesa."); return;
    }
    setSaving(true); setError(""); setNotice("");
    try {
      await apiClient.request(`/rateios/despesas/${expense.id}/unidades`, { method: "PUT", body: JSON.stringify({ alocacoes }) });
      const result = await apiClient.request<{ data: PropertyExpense[] }>(`/rateios/imoveis/${selectedPropertyId}/despesas`);
      setExpenses(result.data); setExpenseDraftId("");
      setNotice(alocacoes.length ? "Distribuição da despesa salva para as unidades." : "Distribuição manual removida; a despesa continua vinculada ao imóvel.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível salvar a distribuição."); }
    finally { setSaving(false); }
  };

  if (tab === "apuracao") return <FinanceRateiosApuration period={period} onPeriodChange={setPeriod} onTabChange={setTab} />;

  return <div className="rateios-page">
    <header className="page-heading rateios-heading">
      <div><p className="eyebrow">Financeiro · Patrimônio</p><h1>Rateios</h1><p>Configure as participações dos sócios e classifique despesas por unidade.</p></div>
      <label className="rateios-period"><CalendarDays aria-hidden="true" /><span>Competência</span><input aria-label="Competência das regras" type="month" value={period} onChange={event => { if (event.target.value) setPeriod(event.target.value); setNotice(""); }} /></label>
    </header>
    <section className="rateios-summary" aria-label="Resumo das regras na competência selecionada">
      <article><span className="rateios-summary-icon"><Building2 aria-hidden="true" /></span><small>Regras de imóvel</small><strong>{propertyRuleCount}</strong><span>vigentes em {periodLabel(period)}</span></article>
      <article><span className="rateios-summary-icon"><Layers3 aria-hidden="true" /></span><small>Exceções por unidade</small><strong>{unitRuleCount}</strong><span>substituem a regra do imóvel</span></article>
      <article className={draftCount ? "is-pending" : "is-ready"}><span className="rateios-summary-icon">{draftCount ? <AlertTriangle aria-hidden="true" /> : <Check aria-hidden="true" />}</span><small>Regras incompletas</small><strong>{draftCount}</strong><span>{draftCount ? "precisam fechar em 100%" : "nenhum rascunho nesta competência"}</span></article>
    </section>
    {(error || notice) && <div className={`rateios-feedback ${error ? "is-error" : "is-success"}`} role={error ? "alert" : "status"}>{error ? <AlertTriangle aria-hidden="true" /> : <Check aria-hidden="true" />}<span>{error || notice}</span><button type="button" onClick={() => { setError(""); setNotice(""); }} aria-label="Fechar aviso">×</button></div>}
    <div className="rateios-layout">
      <aside className="rateios-property-list" aria-label="Selecionar imóvel">
        <div className="rateios-panel-heading"><div><span className="rateios-overline">PATRIMÔNIO</span><h2>Imóveis</h2></div><span>{configuration?.imoveis.length ?? 0}</span></div>
        {loading ? <p className="rateios-empty">Carregando imóveis…</p> : configuration?.imoveis.length ? configuration.imoveis.map(property => {
          const activeRule = getRule(configuration.regras, "imovel", property.id, null, period);
          return <button type="button" key={property.id} className={`rateios-property-option ${selectedPropertyId === property.id ? "is-selected" : ""}`} onClick={() => selectProperty(property.id)} aria-pressed={selectedPropertyId === property.id}>
            <span className="rateios-building-icon"><Building2 aria-hidden="true" /></span><span className="rateios-property-text"><strong>{property.nome}</strong><small>{property.unidades.length} {property.unidades.length === 1 ? "unidade" : "unidades"}</small></span>
            <i className={activeRule ? (ruleTotal(activeRule) === 10_000 ? "is-ready" : "is-pending") : "is-empty"} aria-label={activeRule ? (ruleTotal(activeRule) === 10_000 ? "Regra completa" : "Regra incompleta") : "Sem regra"} />
          </button>;
        }) : <p className="rateios-empty">Cadastre um imóvel antes de configurar o rateio.</p>}
      </aside>

      <main className="rateios-main">
        <div className="rateios-main-header"><div><span className="rateios-overline">CONFIGURAÇÃO DO RESULTADO</span><h2>{selectedProperty?.nome ?? "Selecione um imóvel"}</h2><p>Regras salvas valem a partir da competência indicada e seguem para os meses seguintes.</p></div><span className="rateios-main-month"><Clock3 aria-hidden="true" />{periodLabel(period)}</span></div>
        <nav className="rateios-tabs" aria-label="Configurações de rateio"><button type="button" onClick={() => setTab("apuracao")}>Apuração mensal</button><button type="button" className={tab === "regras" ? "is-active" : ""} aria-current={tab === "regras" ? "page" : undefined} onClick={() => { setTab("regras"); setError(""); }}>Participação dos sócios</button><button type="button" className={tab === "despesas" ? "is-active" : ""} aria-current={tab === "despesas" ? "page" : undefined} onClick={() => { setTab("despesas"); setError(""); }}>Despesas por unidade</button></nav>
        {!selectedProperty && !loading ? <div className="rateios-empty-panel"><Building2 aria-hidden="true" /><h3>Nenhum imóvel disponível</h3><p>Cadastre um imóvel no módulo patrimonial para começar.</p></div> : tab === "regras" ? <div className="rateios-rule-workspace">
          <section className="rateios-rule-editor">
            <div className="rateios-section-title"><div><span className="rateios-step">01</span><div><h3>Defina a divisão</h3><p>Você pode salvar um rascunho e completá-lo depois.</p></div></div><span className={`rateios-rule-status ${exactTargetRule ? (ruleTotal(exactTargetRule) === 10_000 ? "is-ready" : "is-pending") : "is-inherited"}`}>{exactTargetRule ? (ruleTotal(exactTargetRule) === 10_000 ? "Completa" : "Rascunho") : targetType === "unidade" && selectedRule ? "Herdada do imóvel" : "Nova regra"}</span></div>
            <div className="rateios-target-fields"><label>Aplicar a<select value={targetType} onChange={event => selectTarget(event.target.value as "imovel" | "unidade", selectedProperty?.unidades[0]?.id ?? "")}><option value="imovel">Todo o imóvel</option><option value="unidade" disabled={!selectedProperty?.unidades.length}>Uma unidade específica</option></select></label>{targetType === "unidade" && <label>Unidade<select value={targetUnitId} onChange={event => selectTarget("unidade", event.target.value)}>{selectedProperty?.unidades.map(unit => <option key={unit.id} value={unit.id}>{unit.nome}{unit.codigo ? ` · ${unit.codigo}` : ""}</option>)}</select></label>}</div>
            {targetType === "unidade" && <p className="rateios-inheritance-note"><CircleHelp aria-hidden="true" />Uma regra específica substitui a participação do imóvel. Sem ela, esta unidade herda a regra do imóvel.</p>}
            <form onSubmit={event => void saveRule(event)}>
              <div className="rateios-partner-heading"><span>Sócio</span><span>Participação</span></div>
              {!configuration?.socios.length ? <p className="rateios-empty">Cadastre sócios antes de montar uma regra. Você ainda pode salvar um rascunho vazio.</p> : configuration.socios.map(partner => <label className="rateios-partner-row" key={partner.id}><span className="rateios-partner-avatar"><UsersRound aria-hidden="true" /></span><span className="rateios-partner-name"><strong>{partner.nome}</strong><small>Sócio cadastrado</small></span><span className="rateios-percent-input"><input type="number" min="0" max="100" step="0.01" inputMode="decimal" aria-label={`Participação de ${partner.nome}`} value={percentages[partner.id] ?? "0"} onChange={event => setPercentages(current => ({ ...current, [partner.id]: event.target.value }))} /><span>%</span></span></label>)}
              <div className={`rateios-total ${currentTotal === 10_000 ? "is-ready" : currentTotal > 10_000 ? "is-error" : "is-pending"}`}><span>Total distribuído</span><strong>{percentLabel(currentTotal / 100)}</strong><small>{currentTotal === 10_000 ? "A regra está pronta para uma futura apuração." : currentTotal > 10_000 ? "A soma não pode ultrapassar 100%." : "Rascunho permitido; a apuração ficará bloqueada até 100%."}</small></div>
              <div className="rateios-form-footer"><span><CalendarDays aria-hidden="true" />Válida a partir de {periodLabel(period)}</span><button type="submit" className="primary-button" disabled={saving || !selectedProperty || currentTotal > 10_000}><Save aria-hidden="true" />{saving ? "Salvando…" : currentTotal === 10_000 ? "Salvar regra" : "Salvar rascunho"}</button></div>
            </form>
          </section>
          <aside className="rateios-rule-overview"><div className="rateios-overview-heading"><span className="rateios-overline">VISÃO DA COMPETÊNCIA</span><h3>Regras aplicadas</h3><p>Unidades herdam o imóvel até uma exceção ser cadastrada.</p></div>
            {selectedProperty && <RuleSummary title={selectedProperty.nome} subtitle="Regra do imóvel" rule={getRule(configuration?.regras ?? [], "imovel", selectedProperty.id, null, period)} />}
            {selectedProperty?.unidades.map(unit => { const own = getRule(configuration?.regras ?? [], "unidade", selectedProperty.id, unit.id, period); const effective = own ?? getRule(configuration?.regras ?? [], "imovel", selectedProperty.id, null, period); return <button type="button" key={unit.id} className="rateios-unit-summary" onClick={() => { selectTarget("unidade", unit.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}><span><strong>{unit.nome}</strong><small>{own ? "Regra própria" : effective ? "Herdada do imóvel" : "Sem regra"}</small></span><b className={effective ? (ruleTotal(effective) === 10_000 ? "is-ready" : "is-pending") : "is-empty"}>{effective ? percentLabel(ruleTotal(effective) / 100) : "—"}</b></button>; })}
          </aside>
        </div> : <section className="rateios-expenses-panel">
          <div className="rateios-expenses-intro"><span className="rateios-step">02</span><div><h3>Divida despesas do imóvel entre unidades</h3><p>Use esta opção para custos comuns. Despesas vinculadas a uma unidade específica já ficam classificadas individualmente.</p></div></div>
          {loadingExpenses ? <p className="rateios-empty">Carregando despesas…</p> : expenses.length ? <div className="rateios-expense-list">{expenses.map(expense => {
            const allocated = expense.alocacoes.reduce((total, item) => total + asCents(item.valor), 0);
            const editing = expenseDraftId === expense.id;
            const draftTotal = Object.values(expenseDraft).reduce((total, value) => total + asCents(value), 0);
            const validDraft = draftTotal === 0 || draftTotal === asCents(expense.valor);
            return <article className={`rateios-expense-card ${editing ? "is-editing" : ""}`} key={expense.id}>
              <div className="rateios-expense-summary"><div><span className="rateios-expense-code">{expense.codigo ?? "Despesa"} · {expense.fornecedor}</span><h4>{expense.descricao}</h4><small>Vencimento {new Intl.DateTimeFormat("pt-BR").format(new Date(`${expense.vencimento}T12:00:00`))}</small></div><div className="rateios-expense-amount"><small>Valor total</small><strong>{money(expense.valor)}</strong><span className={allocated ? "is-ready" : "is-empty"}>{allocated ? `${expense.alocacoes.length} unidades · ${money(allocated / 100)}` : "Sem divisão por unidade"}</span></div><button type="button" className="secondary-button" onClick={() => editing ? setExpenseDraftId("") : beginExpenseEdit(expense)}>{editing ? "Cancelar" : <><Plus aria-hidden="true" />{allocated ? "Editar divisão" : "Dividir"}</>}</button></div>
              {editing && <div className="rateios-expense-editor"><div className="rateios-partner-heading"><span>Unidade</span><span>Valor alocado</span></div>{selectedProperty?.unidades.map(unit => <label className="rateios-allocation-row" key={unit.id}><span><Building2 aria-hidden="true" /><strong>{unit.nome}</strong></span><span className="rateios-percent-input"><input type="number" min="0" step="0.01" inputMode="decimal" aria-label={`Valor da despesa alocado a ${unit.nome}`} placeholder="0,00" value={expenseDraft[unit.id] ?? ""} onChange={event => setExpenseDraft(current => ({ ...current, [unit.id]: event.target.value }))} /><span>R$</span></span></label>)}<div className={`rateios-total ${validDraft ? "is-ready" : "is-error"}`}><span>Total dividido</span><strong>{money(draftTotal / 100)}</strong><small>{draftTotal === 0 ? "Sem valores: a despesa permanece no nível do imóvel." : validDraft ? "A distribuição fecha com o valor da despesa." : `Faltam ${money(Math.abs(asCents(expense.valor) - draftTotal) / 100)} para fechar o total.`}</small></div><div className="rateios-form-footer"><span>O mesmo lançamento será repartido; não cria despesas duplicadas.</span><button type="button" className="primary-button" disabled={saving || !validDraft || (!draftTotal && !expense.alocacoes.length)} onClick={() => void saveExpenseSplit(expense)}><Save aria-hidden="true" />{saving ? "Salvando…" : draftTotal === 0 ? "Remover divisão" : "Salvar divisão"}</button></div></div>}
            </article>;
          })}</div> : <div className="rateios-empty-panel"><Coins aria-hidden="true" /><h3>Nenhuma despesa vinculada diretamente ao imóvel</h3><p>Ao cadastrar uma despesa, selecione “Imóvel” na alocação para disponibilizá-la aqui.</p></div>}
        </section>}
        <footer className="rateios-page-note"><CircleHelp aria-hidden="true" /><span>As alterações nas regras são auditadas e passam a valer na competência definida; fechamentos já registrados mantêm seus demonstrativos como histórico.</span></footer>
      </main>
    </div>
  </div>;
}

function RuleSummary({ title, subtitle, rule }: { title: string; subtitle: string; rule?: Rule }) {
  const total = ruleTotal(rule);
  return <section className="rateios-rule-summary"><header><span className="rateios-overline">{subtitle}</span><strong>{title}</strong></header>{rule ? <><div className="rateios-rule-summary-total"><b className={total === 10_000 ? "is-ready" : "is-pending"}>{percentLabel(total / 100)}</b><small>{total === 10_000 ? "distribuído" : "rascunho"}</small></div><div className="rateios-summary-shares">{rule.distribuicoes.map(item => <div key={item.socioId}><span>{item.socioNome}</span><b>{percentLabel(Number(item.percentual))}</b></div>)}</div><small className="rateios-validity">Desde {periodLabel(rule.vigenteDesde)}{rule.vigenteAte ? ` · até ${periodLabel(rule.vigenteAte)}` : " · sem data final"}</small></> : <p className="rateios-empty">Nenhuma regra. Esta participação não pode entrar em uma futura apuração até que você configure uma.</p>}</section>;
}

function FinanceRateiosApuration({ period, onPeriodChange, onTabChange }: { period: string; onPeriodChange: (period: string) => void; onTabChange: (tab: Tab) => void }) {
  const [data, setData] = useState<ApurationResponse | null>(null);
  const [history, setHistory] = useState<CloseVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [preparingCorrection, setPreparingCorrection] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [showLive, setShowLive] = useState(false);
  const [partnerFocus, setPartnerFocus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    apiClient.request<Apuration & { fechamentoAtual: CloseVersion | null }>(`/rateios/apuracao?competencia=${encodeURIComponent(period)}`, { signal: controller.signal })
      .then(result => { setData(result); setPartnerFocus(current => current || result.socios[0]?.socioId || ""); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Não foi possível carregar a apuração."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [period]);

  const close = data?.fechamentoAtual ?? null;
  const displayed: Apuration | null = close && !showLive && !preparingCorrection ? close.demonstrativo : data;
  const formattedPeriod = periodLabel(period);
  const currency = (centsValue: number) => money(centsValue / 100);
  const loadHistory = async () => {
    setShowHistory(value => !value);
    if (!showHistory) {
      try { setHistory(await apiClient.request<CloseVersion[]>(`/rateios/fechamentos/${encodeURIComponent(period)}`)); }
      catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível consultar o histórico."); }
    }
  };
  const refreshData = async () => {
    const result = await apiClient.request<Apuration & { fechamentoAtual: CloseVersion | null }>(`/rateios/apuracao?competencia=${encodeURIComponent(period)}`);
    setData(result); setShowLive(false); setPreparingCorrection(false); setCorrectionReason("");
    return result;
  };
  const saveClose = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!displayed || displayed.pendencias.length || (close && correctionReason.trim().length < 8)) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await apiClient.request<CloseVersion>("/rateios/fechamentos", { method: "POST", body: JSON.stringify({ competencia: period, motivo: close ? correctionReason.trim() : null }) });
      await refreshData();
      setNotice(close ? "Nova versão do fechamento registrada. A versão anterior permanece no histórico." : "Competência fechada. O demonstrativo desta versão ficou preservado no histórico.");
      if (showHistory) setHistory(await apiClient.request<CloseVersion[]>(`/rateios/fechamentos/${encodeURIComponent(period)}`));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível registrar o fechamento."); }
    finally { setSaving(false); }
  };
  const exportPartner = (partner: ApurationPartner) => {
    const cell = (value: string | number) => `"${String(value).replaceAll('"', '""').replace(/^[=+@-]/, "'$&")}"`;
    const lines = [
      ["JCK/Checky · Demonstrativo interno", formattedPeriod],
      ["Sócio", partner.socioNome],
      ["Imóvel / unidade", "Percentual", "Valor distribuído"],
      ...partner.itens.map(item => [item.alvoNome, percentLabel(item.percentualCentesimos / 100), currency(item.valorCents)]),
      ["Total", "", currency(partner.totalCents)],
    ].map(row => row.map(cell).join(";"));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
    link.download = `demonstrativo-${partner.socioNome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${period}.csv`;
    link.click(); URL.revokeObjectURL(link.href);
  };

  return <div className="rateios-page rateios-apuration-page">
    <header className="page-heading rateios-heading rateios-apuration-heading">
      <div><p className="eyebrow">Financeiro · Patrimônio</p><h1>Rateios</h1><p>Confira o resultado realizado, distribuições e fechamentos mensais.</p></div>
      <div className="rateios-apuration-actions"><label className="rateios-period"><CalendarDays aria-hidden="true" /><span>Competência</span><input aria-label="Competência da apuração" type="month" value={period} onChange={event => { if (event.target.value) { onPeriodChange(event.target.value); setPreparingCorrection(false); setShowHistory(false); setNotice(""); } }} /></label><button className="secondary-button" type="button" onClick={() => void refreshData()} disabled={loading}><RefreshCw aria-hidden="true" />Atualizar</button></div>
    </header>
    <nav className="rateios-tabs rateios-apuration-tabs" aria-label="Seções de rateios"><button type="button" className="is-active" aria-current="page">Apuração mensal</button><button type="button" onClick={() => onTabChange("regras")}>Participação dos sócios</button><button type="button" onClick={() => onTabChange("despesas")}>Despesas por unidade</button></nav>
    {(error || notice) && <div className={`rateios-feedback ${error ? "is-error" : "is-success"}`} role={error ? "alert" : "status"}>{error ? <AlertTriangle aria-hidden="true" /> : <Check aria-hidden="true" />}<span>{error || notice}</span><button type="button" onClick={() => { setError(""); setNotice(""); }} aria-label="Fechar aviso">×</button></div>}
    {loading || !displayed ? <div className="rateios-apuration-empty">{loading ? "Calculando os movimentos realizados…" : "Não foi possível exibir a apuração."}</div> : <>
      <section className="rateios-close-banner" data-state={close ? "closed" : "open"}><span className="rateios-close-mark">{close ? <Check aria-hidden="true" /> : <Clock3 aria-hidden="true" />}</span><div><small>{preparingCorrection ? "NOVA VERSÃO EM PREPARAÇÃO" : close ? `FECHAMENTO V${close.versao}` : "COMPETÊNCIA EM ABERTO"}</small><strong>{preparingCorrection ? "Confira os registros atuais antes de corrigir" : close ? `Fechado em ${new Intl.DateTimeFormat("pt-BR").format(new Date(`${close.fechadoEm.slice(0, 10)}T12:00:00`))}` : `Apuração de ${formattedPeriod}`}</strong><span>{close ? "O demonstrativo fechado permanece preservado no histórico; alterações exigem uma nova versão." : "Somente recebimentos e pagamentos efetivos deste mês compõem o resultado."}</span></div><button type="button" className="rateios-history-button" onClick={() => void loadHistory()}><History aria-hidden="true" />Histórico</button></section>
      <section className="rateios-apuration-summary" aria-label="Resumo financeiro do período"><article><span>Recebido no mês</span><strong>{currency(displayed.totalReceitasCents)}</strong><small>Data de crédito ou de recebimento</small></article><article><span>Pago no mês</span><strong>{currency(displayed.totalDespesasCents)}</strong><small>Pagamentos efetivos, inclusive parciais</small></article><article className={displayed.resultadoCents < 0 ? "is-negative" : "is-positive"}><span>Resultado líquido</span><strong>{currency(displayed.resultadoCents)}</strong><small>Receitas menos despesas realizadas</small></article><article><span>Distribuído aos sócios</span><strong>{currency(displayed.socios.reduce((sum, partner) => sum + partner.totalCents, 0))}</strong><small>Após compensar saldos negativos anteriores</small></article></section>
      {(displayed.pendencias.length > 0 || displayed.avisos.length > 0) && <section className={`rateios-apuration-alerts ${displayed.pendencias.length ? "has-blockers" : ""}`}><div><AlertTriangle aria-hidden="true" /><div><strong>{displayed.pendencias.length ? `${displayed.pendencias.length} pendência${displayed.pendencias.length === 1 ? "" : "s"} bloqueia${displayed.pendencias.length === 1 ? "" : "m"} o fechamento` : "Confira estes avisos antes de fechar"}</strong>{[...displayed.pendencias, ...displayed.avisos].map((item, index) => <span key={`${index}-${item}`}>{item}</span>)}</div></div>{displayed.pendencias.length > 0 && <button type="button" onClick={() => onTabChange("regras")}>Revisar regras</button>}</section>}
      <div className="rateios-apuration-grid">
        <section className="rateios-partner-statements"><header><div><span className="rateios-overline">PRESTAÇÃO DE CONTAS</span><h2>Demonstrativos por sócio</h2><p>Valores do período calculados pelas regras vigentes em cada imóvel ou unidade.</p></div><button className="secondary-button rateios-print-button" type="button" onClick={() => window.print()}><Printer aria-hidden="true" />Imprimir</button></header>
          {displayed.socios.length ? displayed.socios.map(partner => <article className={`rateios-partner-statement ${partnerFocus === partner.socioId ? "is-focused" : ""}`} key={partner.socioId} onClick={() => setPartnerFocus(partner.socioId)}><div className="rateios-statement-heading"><span className="rateios-partner-avatar"><UsersRound aria-hidden="true" /></span><div><strong>{partner.socioNome}</strong><small>{partner.itens.length} participação{partner.itens.length === 1 ? "" : "ões"} no demonstrativo</small></div><b>{currency(partner.totalCents)}</b><button type="button" className="rateios-statement-download" aria-label={`Baixar demonstrativo de ${partner.socioNome}`} onClick={event => { event.stopPropagation(); exportPartner(partner); }}><Download aria-hidden="true" /></button></div>
            {partner.itens.map((item, index) => <div className="rateios-statement-line" key={`${item.alvoKey}-${index}`}><span>{item.alvoNome}<small>{percentLabel(item.percentualCentesimos / 100)} de participação</small></span><strong>{currency(item.valorCents)}</strong></div>)}
          </article>) : <div className="rateios-apuration-empty"><FileText aria-hidden="true" /><strong>Sem distribuições neste mês</strong><span>Quando houver resultado distribuível e regras completas, os demonstrativos aparecerão aqui.</span></div>}
        </section>
        <section className="rateios-target-results"><header><div><span className="rateios-overline">RESULTADO POR ATIVO</span><h2>Imóveis e unidades</h2><p>Receitas e despesas seguem a data em que o dinheiro entrou ou saiu.</p></div></header>
          {displayed.alvos.length ? displayed.alvos.map(target => <article className="rateios-target-card" key={target.key}><div className="rateios-target-title"><span className="rateios-building-icon">{target.tipo === "unidade" ? <Layers3 aria-hidden="true" /> : <Building2 aria-hidden="true" />}</span><div><strong>{target.unidadeNome ? `${target.imovelNome} · ${target.unidadeNome}` : target.imovelNome}</strong><small>{target.regraCompleta ? "Regra completa" : "Regra pendente"}</small></div><b className={target.resultadoCents < 0 ? "is-negative" : ""}>{currency(target.resultadoCents)}</b></div><div className="rateios-target-metrics"><span>Recebido <b>{currency(target.receitasCents)}</b></span><span>Pago <b>{currency(target.despesasCents)}</b></span><span>Saldo anterior <b>{currency(target.saldoAnteriorCents)}</b></span><span>Disponível para rateio <b>{currency(Math.max(0, target.resultadoDisponivelCents))}</b></span></div>{target.regraDistribuicoes.length > 0 && <div className="rateios-target-partners">{target.regraDistribuicoes.map(share => <span key={share.socioId}>{share.socioNome}<b>{currency(share.valorCents)}</b></span>)}</div>}{target.movimentos.length > 0 && <details className="rateios-movements"><summary>{target.movimentos.length} movimento{target.movimentos.length === 1 ? "" : "s"} realizados</summary>{target.movimentos.map((movement, index) => <div key={`${movement.referencia}-${index}`}><span><i data-kind={movement.tipo} />{movement.descricao}<small>{movement.referencia} · {new Intl.DateTimeFormat("pt-BR").format(new Date(`${movement.data}T12:00:00`))}</small></span><b>{currency(movement.valorCents)}</b></div>)}</details>}</article>) : <div className="rateios-apuration-empty">Nenhum recebimento ou pagamento efetivo nesta competência.</div>}
        </section>
      </div>
      <footer className="rateios-apuration-footer"><span>Demonstrativos para uso interno. Exportar gera um arquivo CSV com os valores apurados.</span>{close && !preparingCorrection ? <button type="button" className="secondary-button" onClick={() => { setPreparingCorrection(true); setShowLive(true); setCorrectionReason(""); }}><RefreshCw aria-hidden="true" />Preparar correção</button> : <form onSubmit={event => void saveClose(event)}>{close && <label className="rateios-correction-reason">Motivo da correção<textarea value={correctionReason} onChange={event => setCorrectionReason(event.target.value)} minLength={8} maxLength={1000} placeholder="Descreva o ajuste feito nos registros e por que o fechamento será atualizado." required /></label>}<button type="submit" className="primary-button" disabled={saving || displayed.pendencias.length > 0 || Boolean(close && correctionReason.trim().length < 8)}><Check aria-hidden="true" />{saving ? "Salvando…" : close ? "Registrar nova versão" : "Fechar competência"}</button>{preparingCorrection && <button type="button" className="secondary-button" onClick={() => { setPreparingCorrection(false); setShowLive(false); setCorrectionReason(""); }}>Cancelar</button>}</form>}</footer>
      {showHistory && <section className="rateios-close-history"><header><div><span className="rateios-overline">TRILHA DE FECHAMENTO</span><h2>Histórico de {formattedPeriod}</h2></div><button type="button" className="secondary-button" onClick={() => setShowHistory(false)}>Fechar</button></header>{history.length ? history.map(row => <article key={row.id}><span>Versão {row.versao}</span><strong>{currency(row.resultadoCents)}</strong><small>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.fechadoEm))}</small><p>{row.motivo ?? "Fechamento inicial"}</p></article>) : <p>Nenhum fechamento registrado para esta competência.</p>}</section>}
    </>}
  </div>;
}
