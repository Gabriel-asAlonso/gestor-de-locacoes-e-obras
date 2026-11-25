"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Building2, Check, HandCoins, Phone, Plus, Search, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import type { ExpenseRecord, SupplierRecord } from "./services/registry.service";
import type { WorkSupplier } from "./work-detail-mocks";
import { ModalPortal } from "./modal-portal";
import { ApiError } from './services/api-client';

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function FinanceSuppliersPage({ suppliers, expenses, workCounts = {}, workContracts = [], showWorks, canCreate, onCreate }: {
  suppliers: SupplierRecord[];
  expenses: ExpenseRecord[];
  workCounts?: Record<string, number>;
  workContracts?: WorkSupplier[];
  showWorks: boolean;
  canCreate: boolean;
  onCreate: (data: FormData) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [linkedOnly, setLinkedOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<SupplierRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!creating && !selected) return;
    const panel = dialogRef.current;
    if (!panel) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (panel.querySelector<HTMLElement>('input, button') ?? panel).focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setCreating(false); setSelected(null); }
      if (event.key !== 'Tab') return;
      const controls = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled)')).filter(el => el.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); document.body.style.overflow = overflow; window.requestAnimationFrame(() => { if (opener?.isConnected) opener.focus(); }); };
  }, [creating, selected]);
  const financeCount = (supplier: SupplierRecord) => expenses.filter(expense => expense.supplierId === supplier.databaseId).length;
  const workCount = (supplier: SupplierRecord) => workCounts[supplier.databaseId] ?? 0;
  const linkedCount = (supplier: SupplierRecord) => financeCount(supplier) + workCount(supplier);
  const phoneCount = suppliers.filter(supplier => supplier.phone).length;
  const linkedSuppliersCount = suppliers.filter(supplier => linkedCount(supplier) > 0).length;
  const totalWorkLinks = Object.values(workCounts).reduce((sum, count) => sum + count, 0);
  const filtered = suppliers.filter(supplier => {
    const term = query.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
    const matches = !term || `${supplier.name} ${supplier.phone ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").includes(term);
    const digits = term.replace(/\D/g, "");
    const phoneMatches = digits.length > 0 && (supplier.phone ?? "").replace(/\D/g, "").includes(digits);
    return (matches || phoneMatches) && (!linkedOnly || linkedCount(supplier) > 0);
  }).sort((a,b) => a.name.localeCompare(b.name, "pt-BR"));
  const save = async (data: FormData) => {
    if (saving) return;
    setSaving(true); setError("");
    try { await onCreate(data); setCreating(false); }
    catch (cause) { setError(cause instanceof ApiError && cause.details.length ? [...new Set(cause.details.map(detail => detail.message))].join(' ') : cause instanceof Error ? cause.message : "Não foi possível cadastrar o fornecedor."); }
    finally { setSaving(false); }
  };
  const relatedExpenses = selected ? expenses.filter(expense => expense.supplierId === selected.databaseId) : [];
  const relatedWorkContracts = selected ? workContracts.filter(contract => contract.supplierDatabaseId === selected.databaseId) : [];
  const recentPayments = relatedExpenses.flatMap(expense => (expense.payments ?? []).map(payment => ({
    key: `${expense.databaseId}-${payment.id}`, description: expense.description, date: payment.dateIso, amount: payment.amount,
  }))).sort((a,b) => b.date.localeCompare(a.date));

  return <div className="finance-suppliers-page">
    <section className="page-heading finance-suppliers-heading"><div><p className="eyebrow">Base compartilhada</p><h1>Fornecedores</h1><p>Contatos e relações organizados em um diretório de consulta rápida.</p></div>{canCreate && <button type="button" className="primary-button button-with-icon" onClick={() => { setError(""); setCreating(true); }}><Plus aria-hidden="true" />Adicionar fornecedor</button>}</section>

    <section className="expense-command-overview supplier-command-overview" aria-label="Resumo de fornecedores">
      <div className="expense-command-payable"><span>Base de fornecedores</span><strong>{suppliers.length}</strong><small>Cadastro manual · contato por telefone</small><div><span><b>{phoneCount} com telefone</b><small>{suppliers.length ? `${Math.round(phoneCount / suppliers.length * 100)}% da base` : "Aguardando cadastros"}</small></span><i aria-hidden="true"><b style={{ width: `${suppliers.length ? phoneCount / suppliers.length * 100 : 0}%` }} /></i></div></div>
      <div className="expense-command-card supplier-command-finance"><span>Financeiro</span><strong>{expenses.length}</strong><small>despesas vinculadas</small><span className="structure-overview-icon" aria-hidden="true"><HandCoins /></span></div>
      <div className="expense-command-card supplier-command-works"><span>Obras</span><strong>{showWorks ? totalWorkLinks : "—"}</strong><small>{showWorks ? "contratos vinculados" : "acesso às obras restrito"}</small><span className="structure-overview-icon" aria-hidden="true"><Building2 /></span></div>
      <div className="expense-command-card supplier-command-phone"><span>Contato</span><strong>{phoneCount}</strong><small>com telefone cadastrado</small><span className="structure-overview-icon" aria-hidden="true"><Phone /></span></div>
    </section>

    <div className="supplier-directory-heading"><div><span>SEUS PARCEIROS</span><p>{filtered.length} {filtered.length === 1 ? "contato" : "contatos"}{linkedOnly ? " com vínculos" : " na base"}</p></div></div>
    <div className="table-toolbar supplier-directory-toolbar"><label className="search-field"><Search aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por nome ou telefone" aria-label="Buscar fornecedor por nome ou telefone" /></label><label className={`filter-select ${linkedOnly ? "is-active" : ""}`}><span className="sr-only">Filtrar fornecedores por vínculo</span><SlidersHorizontal className="filter-select-icon" aria-hidden="true" /><select aria-label="Filtrar fornecedores por vínculo" value={linkedOnly ? "linked" : "all"} onChange={event => setLinkedOnly(event.target.value === "linked")}><option value="all">Todos ({suppliers.length})</option><option value="linked">Com vínculos ({linkedSuppliersCount})</option></select><span className="filter-select-chevron" aria-hidden="true" /></label><span className="supplier-directory-sort">Ordem: A–Z</span></div>

    {filtered.length ? <section className="supplier-directory-grid" aria-label="Lista de fornecedores">
      {filtered.map((supplier, index) => <article className={`supplier-directory-card supplier-tone-${index % 6}`} key={supplier.databaseId}>
        <button type="button" className="supplier-directory-main" onClick={() => setSelected(supplier)} aria-label={`Ver detalhes de ${supplier.name}`}>
          <span className="supplier-directory-avatar" aria-hidden="true">{supplier.name.split(/\s+/).slice(0,2).map(word => word[0]).join("").toUpperCase()}</span>
          <span className="supplier-directory-copy"><strong>{supplier.name}</strong><small>{supplier.phone || "Telefone não cadastrado"}</small></span>
          <ArrowRight className="supplier-directory-arrow" aria-hidden="true" />
        </button>
        {supplier.phone ? <a className="supplier-directory-call" href={`tel:${supplier.phone.replace(/[^+\d]/g, "")}`}><Phone aria-hidden="true" />Ligar para fornecedor</a> : <span className="supplier-directory-no-phone">Telefone não informado</span>}
        <div className="supplier-directory-links"><span><b>{financeCount(supplier)}</b> {financeCount(supplier) === 1 ? "despesa" : "despesas"} no Financeiro</span><span><b>{showWorks ? workCount(supplier) : "—"}</b> {showWorks ? (workCount(supplier) === 1 ? "vínculo" : "vínculos") : "em Obras"}</span></div>
      </article>)}
    </section> : <div className="supplier-directory-empty"><span><Search aria-hidden="true" /></span><strong>{suppliers.length ? "Nenhum fornecedor encontrado" : "Sua base começa aqui"}</strong><p>{suppliers.length ? "Tente outro nome ou telefone, ou remova o filtro de vínculos." : "Cadastre os fornecedores uma vez e selecione-os nas despesas e nas obras."}</p>{!suppliers.length && canCreate && <button type="button" className="primary-button button-with-icon" onClick={() => setCreating(true)}><Plus aria-hidden="true" />Adicionar fornecedor</button>}</div>}

    <p className="supplier-directory-note">As contagens de Financeiro e Obras são independentes. Contratações de obras não compõem despesas financeiras.</p>

    {creating && <ModalPortal><div className="modal-layer" role="dialog" aria-modal="true" aria-labelledby="supplier-create-title">
      <button type="button" className="drawer-backdrop" onClick={() => setCreating(false)} aria-label="Fechar cadastro" />
      <form ref={element => { dialogRef.current = element; }} className="receipt-modal entity-modal entity-portfolio-modal entity-wizard-modal entity-structure-modal supplier-create-modal" onSubmit={event => { event.preventDefault(); void save(new FormData(event.currentTarget)); }} onInputCapture={() => error && setError("")}>
        <aside className="structure-form-rail" aria-label="Etapas do cadastro de fornecedor">
          <div className="structure-form-rail-brand"><span aria-hidden="true">L·R</span><strong>Cadastro guiado</strong></div>
          <div className="structure-form-rail-title"><p>Base compartilhada</p><h2>Fornecedores</h2><span>Cadastre uma vez e reutilize este contato nas despesas e nas obras.</span></div>
          <ol><li className="is-active" aria-current="step"><i aria-hidden="true" /><strong>Identificação</strong><small>Nome e telefone</small></li></ol>
          <p className="structure-form-rail-note">O fornecedor será selecionável nos vínculos de Financeiro e Obras após o cadastro.</p>
        </aside>
        <header className="entity-form-hero"><span className="entity-form-mark" aria-hidden="true">FO</span><div><p>Base compartilhada</p><h2 id="supplier-create-title">Adicionar fornecedor</h2><span>Informe o nome e o telefone do contato.</span></div><b>Novo cadastro</b><button type="button" className="close-button" onClick={() => setCreating(false)} aria-label="Fechar formulário"><X aria-hidden="true" /></button></header>
        <div className="entity-modal-body">
          <header className="structure-form-step-intro"><p>01 · Identificação</p><h3>Quem vamos cadastrar?</h3><span>Preencha os dados de contato para incluir este fornecedor na base compartilhada.</span></header>
          {error && <p className="inline-field-error" role="alert"><span aria-hidden="true"><TriangleAlert /></span>{error}</p>}
          <div className="form-grid entity-grid"><section className="entity-form-section full-field supplier-create-fields"><div className="entity-form-section-fields">
            <label className="full-field">Nome do fornecedor<span className="portfolio-input-control"><input name="nome" maxLength={200} placeholder="Razão social ou nome de identificação" required autoFocus /><Building2 aria-hidden="true" /></span></label>
            <label className="full-field">Telefone<span className="portfolio-input-control"><input name="telefone" type="tel" maxLength={32} placeholder="(11) 99999-9999" required /><Phone aria-hidden="true" /></span></label>
          </div></section></div>
        </div>
        <footer className="entity-form-footer portfolio-wizard-footer"><div className="structure-form-validation-note"><i aria-hidden="true" /><span>Cadastro manual · disponível para despesas e obras.</span></div><button type="button" className="secondary-button button-with-icon" onClick={() => setCreating(false)} disabled={saving}>Cancelar</button><button type="submit" className="primary-button button-with-icon" disabled={saving} aria-busy={saving}>{saving ? "Salvando…" : <><Check aria-hidden="true" />Cadastrar fornecedor</>}</button></footer>
      </form>
    </div></ModalPortal>}

    {selected && <ModalPortal><div className="modal-layer supplier-profile-layer" role="dialog" aria-modal="true" aria-labelledby="supplier-profile-title"><button type="button" className="drawer-backdrop" onClick={() => setSelected(null)} aria-label="Fechar detalhes" /><aside ref={element => { dialogRef.current = element; }} className="supplier-profile-drawer">
      <section className="supplier-profile-aside" aria-label="Perfil do fornecedor">
        <div className="supplier-profile-identity"><span className="supplier-profile-avatar" aria-hidden="true">{selected.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}</span><p className="eyebrow">Fornecedor cadastrado</p><h2 id="supplier-profile-title">{selected.name}</h2></div>
        <div className="supplier-profile-contact"><p className="eyebrow">Contato</p>{selected.phone ? <a href={`tel:${selected.phone.replace(/[^+\d]/g, "")}`}><Phone aria-hidden="true" /><span><small>Telefone</small>{selected.phone}</span></a> : <p>Telefone não informado</p>}</div>
        <div className="supplier-profile-links"><p className="eyebrow">Resumo de vínculos</p><div><small>Financeiro</small><strong>{relatedExpenses.length} {relatedExpenses.length === 1 ? "despesa" : "despesas"}</strong></div><div><small>Obras</small><strong>{showWorks ? `${workCount(selected)} ${workCount(selected) === 1 ? "contrato" : "contratos"}` : "Acesso restrito"}</strong></div></div>
        <button type="button" className="supplier-profile-close" onClick={() => setSelected(null)}><X aria-hidden="true" />Fechar detalhes</button>
      </section>
      <div className="supplier-profile-main">
        <header className="supplier-profile-main-heading"><div><p className="eyebrow">Histórico do fornecedor</p><h3>Registros recentes</h3></div><button type="button" onClick={() => setSelected(null)} aria-label="Fechar detalhes"><X aria-hidden="true" /></button></header>
        <div className="supplier-profile-body">
          <section className="supplier-profile-finance"><div className="supplier-profile-section-heading"><div><p className="eyebrow">Financeiro</p><h4>Despesas vinculadas</h4></div><span>{relatedExpenses.length} {relatedExpenses.length === 1 ? "registro" : "registros"}</span></div><div className="supplier-expense-links">{relatedExpenses.map(expense => <article key={expense.databaseId}><div><strong>{expense.description}</strong><small>{expense.id} · {expense.status}</small></div><b>{brl.format(expense.amount)}</b></article>)}</div><p className="supplier-profile-section-caption">Histórico de pagamentos realizados</p>{recentPayments.length ? <div className="supplier-payment-history">{recentPayments.map(payment => <article key={payment.key}><span><Check aria-hidden="true" /></span><div><strong>{payment.description}</strong><small>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${payment.date}T12:00:00Z`))}</small><b>{brl.format(payment.amount)}</b></div></article>)}</div> : <p className="supplier-profile-muted">{relatedExpenses.length ? "Nenhum pagamento registrado nas despesas financeiras." : "Nenhuma despesa vinculada."}</p>}</section>
          <section className="supplier-profile-works"><div className="supplier-profile-section-heading"><div><p className="eyebrow">Obras</p><h4>Contratos e pagamentos</h4></div><span>{showWorks ? `${workCount(selected)} ${workCount(selected) === 1 ? "vínculo" : "vínculos"}` : "—"}</span></div><p className="supplier-profile-section-caption">Contratações registradas nas obras</p>{showWorks ? relatedWorkContracts.length ? relatedWorkContracts.map(contract => <article className="supplier-work-history" key={contract.databaseId ?? contract.id}><strong>{contract.description}</strong><small>{contract.supplyType} · contratado {brl.format(contract.contractedAmount)}</small>{contract.payments.length ? contract.payments.map(payment => <span key={payment.id}>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${payment.dateIso}T12:00:00Z`))}<b>{brl.format(payment.amount)}</b></span>) : <span>Sem pagamentos registrados</span>}</article>) : <p className="supplier-profile-muted">Nenhuma contratação vinculada a obras.</p> : <p className="supplier-profile-muted">Acesso aos vínculos de Obras não disponível para este perfil.</p>}</section>
          <p className="supplier-profile-separation-note">Despesas financeiras e pagamentos de obras permanecem em históricos distintos.</p>
        </div>
      </div>
    </aside></div></ModalPortal>}
  </div>;
}
