'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowDownToLine, CalendarDays, Check, ChevronRight, FileText, FileChartColumn, HardHat, Info, LoaderCircle, Receipt, Sheet, SlidersHorizontal, Users, Wallet, CircleCheck, Search } from 'lucide-react';
import { registryService } from './services/registry.service';
import { apiClient } from './services/auth.service';
import { REPORT_DEFINITIONS, REPORT_UNAVAILABLE, buildReportDocument, displayReportCell, hasReportPermission, initialReportFilters, reportFilterOptions, validateReportFilters, type RateioReportApuration, type ReportDefinition, type ReportDocument, type ReportFilters, type ReportId, type ReportSources } from './reports-model';
import './reports-page.css';

const ICONS = { contracts: FileText, charges: Receipt, expenses: Wallet, works: HardHat, cash: FileChartColumn, statements: Users };
type Props = { sources: ReportSources; permissions: readonly string[] };
type Format = 'PDF' | 'Excel';
type RateioApurationResponse = RateioReportApuration & { fechamentoAtual: { versao: number; demonstrativo: RateioReportApuration } | null };

function monthlyFilters(month: string): Pick<ReportFilters, 'start' | 'end'> {
  const [year, monthNumber] = month.split('-').map(Number);
  return { start: `${month}-01`, end: new Date(Date.UTC(year!, monthNumber!, 0)).toISOString().slice(0, 10) };
}

function reportApuration(response: RateioApurationResponse): RateioReportApuration {
  return {
    ...(response.fechamentoAtual?.demonstrativo ?? response),
    estado: response.fechamentoAtual ? 'fechado' : 'aberto',
    versaoFechamento: response.fechamentoAtual?.versao ?? null,
  };
}

async function freshReportSources(id: ReportId, current: ReportSources, month: string): Promise<ReportSources> {
  if (id === 'contracts') return { ...current, contracts: await registryService.listContracts() };
  if (id === 'charges') return { ...current, charges: (await registryService.listCharges()).map(b => b.charge) };
  if (id === 'expenses') return { ...current, expenses: await registryService.listExpenses() };
  if (id === 'works') { const [works, finances] = await Promise.all([registryService.listWorks(), registryService.listWorkFinances()]); return { ...current, works, workFinances: Object.fromEntries(finances.map(f => [f.workDatabaseId, f])) }; }
  if (id === 'cash') { const [charges, expenses] = await Promise.all([registryService.listCharges(), registryService.listExpenses()]); return { ...current, charges: charges.map(b => b.charge), expenses }; }
  if (id === 'statements') {
    const response = await apiClient.request<RateioApurationResponse>(`/rateios/apuracao?competencia=${encodeURIComponent(month)}`);
    return { ...current, rateioApuracao: reportApuration(response) };
  }
  throw new Error(REPORT_UNAVAILABLE);
}

function FormatOptions({ value, onChange }: { value: Format; onChange: (value: Format) => void }) {
  return <div className="format-options" role="group" aria-label="Formato do arquivo">{(['PDF', 'Excel'] as const).map(format => <button type="button" key={format} aria-pressed={value === format} onClick={() => onChange(format)}>{format === 'PDF' ? <FileText aria-hidden="true" /> : <Sheet aria-hidden="true" />}<span><strong>{format}</strong><small>{format === 'PDF' ? 'Leitura e impressão' : 'Conferência e análise'}</small></span><span className="choice-mark" aria-hidden="true">{value === format && <Check />}</span></button>)}</div>;
}

function ReportPreview({ model, format }: { model: ReportDocument | null; format: Format }) {
  return <section className="document-preview" aria-label="Prévia do documento"><div className="preview-heading"><span><FileText aria-hidden="true" />Prévia do documento</span><span>{format === 'PDF' ? '.pdf' : '.xlsx'}</span></div><div className={'paper editorial-paper' + (format === 'Excel' ? ' spreadsheet' : '')}><div className="paper-brand"><b aria-hidden="true">L·R</b><span>Locações & Recebíveis<small>Dados dos módulos de origem</small></span></div><h3>{model?.title ?? 'Prepare seu relatório'}</h3><p>{model?.criteria[0].value ?? 'Informe um período válido.'}</p><div className="paper-context">{model?.criteria[1].value} {model && `· ${model.rows.length} registros`}</div>{model?.rows.length ? <><div className="paper-table"><div className="paper-table-head"><span>Amostra do conteúdo</span><span>{model.columns.filter(c => c.total)[0]?.label}</span></div>{model.rows.slice(0, 4).map((row, index) => { const amount = model.columns.find(c => c.total), identity = model.id === 'cash' ? row.description : row.person; return <div className="paper-row" key={index}><span><b>{String(identity ?? row.id ?? '')}</b><small>{String(row.property ?? '')}</small><small>{String(row.id ?? row.reference ?? '')} · {String(row.status ?? '')}</small></span><strong>{amount ? displayReportCell(row[amount.key], amount) : ''}</strong></div>; })}</div><p className="preview-completeness">Amostra de até 4 registros. O arquivo inclui todos os {model.rows.length} registros e {model.columns.length} colunas.</p></> : <div className="preview-empty"><Search aria-hidden="true" /><strong>Nenhum registro neste recorte</strong><span>Ajuste o período ou os critérios.</span></div>}<div className="paper-bottom"><span>{format === 'PDF' ? 'PDF com paginação automática' : 'Excel com filtros e valores numéricos'}</span></div></div></section>;
}

function Criteria({ definition, filters, setFilters, options, error }: { definition: ReportDefinition; filters: ReportFilters; setFilters: (filters: ReportFilters) => void; options: ReturnType<typeof reportFilterOptions>; error: string }) {
  if (definition.id === 'statements') {
    const setMonth = (month: string) => setFilters({ ...filters, ...monthlyFilters(month) });
    const previous = new Date(); previous.setDate(1); previous.setMonth(previous.getMonth() - 1);
    const previousMonth = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
    return <>
      <div className="field-section"><p className="field-title"><CalendarDays aria-hidden="true" />Competência da apuração</p><div className="quick-period"><button type="button" aria-pressed={filters.start === initialReportFilters().start} onClick={() => setMonth(initialReportFilters().start.slice(0, 7))}>Este mês</button><button type="button" onClick={() => setMonth(previousMonth)}>Mês passado</button></div><div className="fields two"><label className="wide">Competência<input type="month" value={filters.start.slice(0, 7)} aria-invalid={Boolean(error)} aria-describedby={error ? 'report-date-error' : 'report-date-criterion'} onChange={event => setMonth(event.target.value)} required /></label></div><p className="field-help" id="report-date-criterion">A apuração considera somente recebimentos e pagamentos efetivos desta competência.</p>{error && <p className="field-error" id="report-date-error" role="alert">{error}</p>}</div>
      <div className="field-section"><p className="field-title"><SlidersHorizontal aria-hidden="true" />O que incluir</p><div className="fields two"><label>Imóvel<select aria-label="Imóvel" value={filters.property} onChange={event => setFilters({ ...filters, property: event.target.value })}><option value="all">Todos os imóveis</option>{options.properties.map(property => <option key={property}>{property}</option>)}</select></label><label>Sócio<select aria-label="Sócio" value={filters.person} onChange={event => setFilters({ ...filters, person: event.target.value })}><option value="all">Todos os sócios</option>{options.persons.map(person => <option key={person}>{person}</option>)}</select></label><label className="wide">Regra<select aria-label="Regra" value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })}><option value="all">Todas as regras</option>{options.statuses.map(status => <option key={status}>{status}</option>)}</select></label></div></div>
    </>;
  }
  return <><div className="field-section"><p className="field-title"><CalendarDays aria-hidden="true" />Período do documento</p><div className="quick-period"><button type="button" aria-pressed={filters.start === initialReportFilters().start && filters.end === initialReportFilters().end} onClick={() => setFilters({ ...filters, ...initialReportFilters(), property: filters.property, person: filters.person, status: filters.status })}>Este mês</button><button type="button" onClick={() => { const now = new Date(); now.setDate(1); now.setMonth(now.getMonth() - 1); const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`; setFilters({ ...filters, ...initialReportFilters(iso), property: filters.property, person: filters.person, status: filters.status }); }}>Mês passado</button></div><div className="fields two"><label>De<input type="date" value={filters.start} aria-invalid={Boolean(error)} aria-describedby={error ? 'report-date-error' : 'report-date-criterion'} onChange={e => setFilters({ ...filters, start: e.target.value })} required /></label><label>Até<input type="date" value={filters.end} aria-invalid={Boolean(error)} aria-describedby={error ? 'report-date-error' : 'report-date-criterion'} onChange={e => setFilters({ ...filters, end: e.target.value })} required /></label></div><p className="field-help" id="report-date-criterion">Critério: {definition.basis.toLowerCase()}.</p>{error && <p className="field-error" id="report-date-error" role="alert">{error}</p>}</div><div className="field-section"><p className="field-title"><SlidersHorizontal aria-hidden="true" />O que incluir</p><div className="fields two"><label>Imóvel<select aria-label="Imóvel" value={filters.property} onChange={e => setFilters({ ...filters, property: e.target.value })}><option value="all">Todos os imóveis</option>{options.properties.map(p => <option key={p}>{p}</option>)}</select></label><label>{definition.dimension}<select aria-label={definition.dimension} value={filters.person} onChange={e => setFilters({ ...filters, person: e.target.value })}><option value="all">{definition.dimension === 'Locatário' ? 'Todos os locatários' : definition.dimension === 'Fornecedor' ? 'Todos os fornecedores' : definition.dimension === 'Responsável' ? 'Todos os responsáveis' : 'Entradas e saídas'}</option>{options.persons.map(p => <option key={p}>{p}</option>)}</select></label><label className="wide">{definition.id === 'cash' ? 'Incluir' : 'Situação'}<select aria-label={definition.id === 'cash' ? 'Incluir' : 'Situação'} value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}><option value="all">{definition.id === 'cash' ? 'Realizado e projetado' : 'Todas as situações'}</option>{options.statuses.map(s => <option key={s}>{s}</option>)}</select></label></div></div></>;
}

export function ReportsPage({ sources, permissions }: Props) {
  const [step, setStep] = useState(1), [id, setId] = useState<ReportId>('contracts'), [filters, setFilters] = useState<ReportFilters>(initialReportFilters), [format, setFormat] = useState<Format>('PDF');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [downloaded, setDownloaded] = useState(''), [resolved, setResolved] = useState<ReportDocument | null>(null);
  const [rateioApuracao, setRateioApuracao] = useState<RateioReportApuration | undefined>();
  const [rateioLoading, setRateioLoading] = useState(false), [rateioError, setRateioError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null), active = useRef(true), firstStep = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (firstStep.current) { firstStep.current = false; return; } heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'start', behavior: 'auto' }); }, [step]);
  const definition = REPORT_DEFINITIONS.find(r => r.id === id)!;
  const dateError = validateReportFilters(filters), allowed = hasReportPermission(id, permissions);
  const reportSources = useMemo(() => rateioApuracao ? { ...sources, rateioApuracao } : sources, [sources, rateioApuracao]);
  const options = useMemo(() => reportFilterOptions(id, reportSources, permissions), [id, reportSources, permissions]);
  const preview = useMemo(() => { if (dateError || !allowed || (id === 'statements' && !rateioApuracao)) return null; return buildReportDocument(id, filters, reportSources, permissions); }, [id, filters, reportSources, permissions, dateError, allowed, rateioApuracao]);
  const model = resolved ?? preview;
  useEffect(() => {
    if (id !== 'statements') { setRateioLoading(false); return; }
    const controller = new AbortController(), month = filters.start.slice(0, 7);
    setRateioApuracao(undefined); setRateioError(''); setRateioLoading(true);
    apiClient.request<RateioApurationResponse>(`/rateios/apuracao?competencia=${encodeURIComponent(month)}`, { signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setRateioApuracao(reportApuration(response)); })
      .catch(reason => { if (!controller.signal.aborted) { const message = reason instanceof Error ? reason.message : 'Não foi possível carregar a apuração mensal.'; setRateioError(message); setError(message); } })
      .finally(() => { if (!controller.signal.aborted) setRateioLoading(false); });
    return () => controller.abort();
  }, [id, filters.start]);
  const updateFilters = (next: ReportFilters) => { setFilters(next); setResolved(null); setError(''); setDownloaded(''); };
  const move = (next: number) => { if (busy) return; setStep(next); setError(''); setDownloaded(''); };
  const choose = (report: ReportDefinition) => { if (!hasReportPermission(report.id, permissions)) return; setId(report.id); setFilters(initialReportFilters()); setRateioApuracao(undefined); setRateioError(''); setResolved(null); setFormat('PDF'); setError(''); setDownloaded(''); setStep(2); };
  async function generate() {
    if (busy || dateError || !allowed || !model?.rows.length) return;
    setBusy(true); setError(''); setDownloaded('');
    try {
      const fresh = await freshReportSources(id, sources, filters.start.slice(0, 7)), document = buildReportDocument(id, filters, fresh, permissions);
      if (!active.current) return;
      setResolved(document); if (!document.rows.length) throw new Error('Os dados foram atualizados e nenhum registro corresponde à seleção. Volte e ajuste os critérios.');
      const exporter = await import('./reports-export');
      const bytes = format === 'PDF' ? await exporter.createReportPdf(document) : await exporter.createReportExcel(document);
      if (active.current) setDownloaded(exporter.downloadReport(bytes, document, format));
    } catch (cause) { if (active.current) setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o documento. Tente novamente.'); }
    finally { if (active.current) setBusy(false); }
  }
  return <div className="reports-page"><div className="page-heading"><div><p className="eyebrow">Documentos do sistema</p><h1>Relatórios e exportações</h1><p>Escolha o relatório, defina o período e baixe em PDF ou Excel.</p></div><div className="supported"><FileText aria-hidden="true" />PDF<span>ou</span><Sheet aria-hidden="true" />Excel</div></div><nav className="wizard-progress" aria-label="Etapas da exportação">{['Escolher relatório', 'Definir critérios', 'Conferir e exportar'].map((title, index) => <button type="button" key={title} disabled={index + 1 > step || busy} aria-current={step === index + 1 ? 'step' : undefined} onClick={() => move(index + 1)}><b aria-hidden="true">{step > index + 1 ? <Check /> : index + 1}</b><span><small>Etapa {index + 1}</small><strong>{title}</strong></span>{index < 2 && <ChevronRight aria-hidden="true" />}</button>)}</nav>
      {step === 1 ? <section className="wizard-pick"><div className="catalog-heading"><h2 ref={heading} tabIndex={-1}>O que você deseja exportar?</h2><span>Comece escolhendo uma opção</span></div><div className="wizard-choices">{REPORT_DEFINITIONS.map(report => { const Icon = ICONS[report.id], permitted = hasReportPermission(report.id, permissions); return <button type="button" key={report.id} className="wizard-report" disabled={!permitted} onClick={() => choose(report)} aria-label={`Preparar ${report.title}`}><span className="report-icon"><Icon aria-hidden="true" /></span><span><small>{report.module}</small><strong>{report.title}</strong><p>{report.description}</p>{!permitted && <span className="availability">Acesso não permitido para seu perfil</span>}</span>{permitted && <ArrowRight aria-hidden="true" />}</button>; })}</div><div className="wizard-tip"><FileText aria-hidden="true" /><span><strong>Seu documento em três passos</strong><p>Na próxima etapa, escolha o período e os dados que entram no relatório.</p></span><div><span>PDF para compartilhar</span><span>Excel para analisar</span></div></div></section> : <section className="wizard-config" aria-busy={busy || rateioLoading}><header className="wizard-config-heading"><button type="button" className="text-button" disabled={busy} onClick={() => move(step - 1)}><ArrowLeft aria-hidden="true" />{step === 2 ? 'Trocar relatório' : 'Voltar aos critérios'}</button><span>{definition.module} · {definition.title}</span></header><div className="wizard-columns"><div>{step === 2 ? <><h2 ref={heading} tabIndex={-1}>Defina o conteúdo</h2><p className="muted">{definition.title}</p><Criteria definition={definition} filters={filters} setFilters={updateFilters} options={options} error={dateError} /></> : <><h2 ref={heading} tabIndex={-1}>Confira e escolha o formato</h2><p className="muted">O mesmo recorte será usado no PDF ou Excel.</p><fieldset disabled={busy}><div className="field-section"><p className="field-title"><ArrowDownToLine aria-hidden="true" />Formato do arquivo</p><FormatOptions value={format} onChange={value => { setFormat(value); setDownloaded(''); setError(''); }} /></div></fieldset><dl className="recap"><div><dt>Relatório</dt><dd>{definition.title}</dd></div>{model?.criteria.map(c => <div key={c.label}><dt>{c.label}</dt><dd>{c.value}</dd></div>)}<div><dt>Registros</dt><dd>{model?.rows.length ?? 0}</dd></div></dl>{downloaded && <div className="generation-message" role="status"><CircleCheck aria-hidden="true" /><div><strong>Arquivo gerado</strong><p>{downloaded}</p></div></div>}</>}{!model?.rows.length && !dateError && <div className="no-data" role="status"><Info aria-hidden="true" /><span>{id === 'statements' && rateioLoading ? 'Carregando a apuração da competência…' : 'Nenhum registro encontrado. Ajuste o período ou os critérios.'}</span></div>}{error && <div className="field-error export-error" role="alert">{error}</div>}</div><ReportPreview model={model} format={format} /></div>{model && <details className="report-notes"><summary>Como os dados deste documento são considerados</summary><ul>{model.notes.map(note => <li key={note}>{note}</li>)}</ul></details>}<footer className="wizard-footer"><span>{step === 2 ? definition.basis : `${model?.rows.length ?? 0} registros · ${format}`}</span>{step === 2 ? <button type="button" className="button primary" disabled={Boolean(dateError) || !allowed || !model?.rows.length || rateioLoading} onClick={() => move(3)}>Continuar<ArrowRight aria-hidden="true" /></button> : <button type="button" className="button primary" disabled={busy || !allowed || !model?.rows.length || rateioLoading} onClick={() => void generate()}>{busy ? <LoaderCircle className="spinning" aria-hidden="true" /> : <ArrowDownToLine aria-hidden="true" />}{busy ? 'Preparando…' : `Gerar e baixar ${format}`}</button>}</footer></section>}
    </div>;
}
