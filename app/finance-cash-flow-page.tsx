"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, ChartNoAxesCombined, Check, ChevronRight, RefreshCw, TriangleAlert, X } from 'lucide-react';
import type { ChargeRecord, ExpenseRecord } from './services/registry.service';
import { cashAddDays, cashGroups, cashMovements, cashReport, cashToday, type CashDay, type CashMovement } from './cash-flow';
import './finance-cash-flow.css';

const money = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const compact = (cents: number) => new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(cents / 100);
const dateLabel = (iso: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const colors = ['#199f97', '#73c6ba', '#4686a4', '#b8dcd3', '#94b0c3'];
type View = 'Consolidado' | 'Realizado' | 'Projetado';
type Grouping = 'day' | 'week' | 'month';
type Props = { charges: ChargeRecord[]; expenses: ExpenseRecord[]; expenseProperty: (expense: ExpenseRecord) => string; onOpenCharge: (charge: ChargeRecord) => void; onOpenExpense: (expense: ExpenseRecord) => void; onRefresh: () => Promise<void> };

function Panel({ title, subtitle, action, children, className = '' }: { title: string; subtitle: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`cf-panel ${className}`}><header><div><h2>{title}</h2><p>{subtitle}</p></div>{action}</header>{children}</section>;
}
function Spark({ days, kind }: { days: CashDay[]; kind: 'balance' | 'actualIn' | 'actualOut' }) {
  const values = days.map((day) => day[kind]);
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  return <svg viewBox="0 0 100 32" aria-hidden="true"><polyline points={values.map((value, index) => `${index / Math.max(1, values.length - 1) * 100},${30 - (value - min) / (max - min) * 27}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;
}
function chartBuckets(days: CashDay[], grouping: Grouping) {
  const buckets: Array<CashDay & { firstDate: string }> = [];
  for (const day of days) {
    const key = grouping === 'month' ? day.date.slice(0, 7) : grouping === 'week' ? cashAddDays(day.date, -(new Date(`${day.date}T12:00:00Z`).getUTCDay() + 6) % 7) : day.date;
    const previous = buckets.at(-1);
    const previousKey = previous && (grouping === 'month' ? previous.date.slice(0, 7) : grouping === 'week' ? cashAddDays(previous.date, -(new Date(`${previous.date}T12:00:00Z`).getUTCDay() + 6) % 7) : previous.date);
    if (previous && key === previousKey) { previous.date = day.date; previous.balance = day.balance; previous.actualIn += day.actualIn; previous.actualOut += day.actualOut; previous.forecastIn += day.forecastIn; previous.forecastOut += day.forecastOut; }
    else buckets.push({ ...day, firstDate: day.date });
  }
  return buckets;
}
function CashChart({ days, today, view, grouping, onSelect }: { days: CashDay[]; today: string; view: View; grouping: Grouping; onSelect: (start: string, end: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const points = chartBuckets(days, grouping).map((point) => ({ ...point, actualBalance: days.filter((day) => day.date >= point.firstDate && day.date <= point.date && day.date <= today).at(-1)?.balance ?? point.balance }));
  const active = points.find((point) => point.date === hover);
  function graph(mobile: boolean) {
    const width = mobile ? 360 : 1060, height = mobile ? 260 : 320;
    const left = mobile ? 45 : 67, right = width - (mobile ? 14 : 65), top = 30, bottom = height - 40;
    const min = Math.min(0, ...days.map((day) => day.balance));
    const max = Math.max(100, ...days.map((day) => day.balance));
    const range = max - min || 100;
    const x = (i: number) => points.length === 1 ? (left + right) / 2 : left + i / (points.length - 1) * (right - left);
    const y = (value: number) => bottom - (value - min) / range * (bottom - top);
    const barMax = Math.max(100, ...points.flatMap((point) => [point.actualIn + point.forecastIn, point.actualOut + point.forecastOut]));
    const barHeight = (value: number) => value / barMax * (bottom - top) * .58;
    const actual = points.map((point, index) => ({ point: { ...point, balance: point.actualBalance }, index })).filter(({ point }) => point.firstDate <= today);
    const future = points.map((point, index) => ({ point, index })).filter(({ point }) => point.date > today);
    const futureLine = actual.length && future.length && future[0].index !== actual.at(-1)!.index ? [actual.at(-1)!, ...future] : future;
    const toPath = (list: typeof actual) => list.map(({ point, index }, i) => `${i ? 'L' : 'M'} ${x(index)} ${y(point.balance)}`).join(' ');
    const linePoints = view === 'Realizado' ? actual : view === 'Projetado' ? futureLine : points.map((point, index) => ({ point, index }));
    const first = linePoints[0], last = linePoints.at(-1);
    const barWidth = Math.max(2, Math.min(11, (right - left) / Math.max(1, points.length) * .24));
    const tickCount = Math.min(mobile ? 3 : 7, points.length);
    const tickIndexes = new Set(Array.from({ length: tickCount }, (_, i) => Math.round(i / Math.max(1, tickCount - 1) * (points.length - 1))));
    return <svg className={mobile ? 'cf-chart-mobile' : 'cf-chart-desktop'} viewBox={`0 0 ${width} ${height}`} role="group" aria-roledescription="gráfico interativo" aria-label={`Evolução do saldo acumulado e ${mobile ? 'projeção' : 'movimentos financeiros'} no período`}>
      <defs><linearGradient id={`cf-area-${mobile ? 'mobile' : 'desktop'}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#36a9af" stopOpacity=".22" /><stop offset="1" stopColor="#36a9af" stopOpacity="0" /></linearGradient></defs>
      {Array.from({ length: 5 }, (_, i) => { const value = min + range * i / 4; return <g key={i}><line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#e6edf2" /><text x={left - 10} y={y(value) + 4} textAnchor="end">{compact(value)}</text>{!mobile && <text x={right + 11} y={bottom - (bottom - top) * .58 * i / 4 + 4}>{compact(barMax * i / 4)}</text>}</g>; })}
      {!mobile && <><text x={left} y="14" className="cf-axis-caption">SALDO · R$</text><text x={right} y="14" textAnchor="end" className="cf-axis-caption">MOVIMENTAÇÃO · R$</text></>}
      {first && last && <path d={`${toPath(linePoints)} L ${x(last.index)} ${bottom} L ${x(first.index)} ${bottom} Z`} fill={`url(#cf-area-${mobile ? 'mobile' : 'desktop'})`} />}
      {!mobile && points.map((point, i) => { const entry = (view !== 'Projetado' ? point.actualIn : 0) + (view !== 'Realizado' ? point.forecastIn : 0), exit = (view !== 'Projetado' ? point.actualOut : 0) + (view !== 'Realizado' ? point.forecastOut : 0); return <g key={point.date} opacity={point.firstDate > today ? .6 : 1}><rect x={x(i) - barWidth - 1} y={bottom - barHeight(entry)} width={barWidth} height={barHeight(entry)} rx="2" fill="#2bb3a2" /><rect x={x(i) + 1} y={bottom - barHeight(exit)} width={barWidth} height={barHeight(exit)} rx="2" fill="#e58899" /></g>; })}
      {view !== 'Projetado' && actual.length > 0 && <path d={toPath(actual)} fill="none" stroke="#2c638a" strokeWidth="3" />}
      {view !== 'Realizado' && futureLine.length > 0 && <path d={toPath(futureLine)} fill="none" stroke="#258b9c" strokeWidth="3" strokeDasharray="6 5" />}
      {points.map((point, i) => { const visible = view === 'Consolidado' || (view === 'Realizado' ? point.firstDate <= today : point.date > today); return <g key={point.date}>{tickIndexes.has(i) && <text x={x(i)} y={height - 12} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>{dateLabel(point.date)}</text>}{visible && <circle cx={x(i)} cy={y(point.balance)} r={hover === point.date ? 6 : i === points.length - 1 || point.date === today || points.length === 1 ? 4 : 9} className="cf-chart-point" fill={hover === point.date ? '#1b8a91' : i === points.length - 1 || point.date === today || points.length === 1 ? '#fff' : 'transparent'} stroke={hover === point.date || i === points.length - 1 || point.date === today || points.length === 1 ? '#2b8092' : 'transparent'} strokeWidth="2" tabIndex={0} role="button" aria-label={`${dateLabel(point.firstDate)}${point.firstDate !== point.date ? ` a ${dateLabel(point.date)}` : ''}: saldo ${money(point.balance)}. Abrir movimentos.`} onMouseEnter={() => setHover(point.date)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(point.date)} onBlur={() => setHover(null)} onClick={() => onSelect(point.firstDate, point.date)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(point.firstDate, point.date); } }}><title>{dateLabel(point.date)} · Saldo {money(point.balance)}</title></circle>}</g>; })}
    </svg>;
  }
  return <div className="cf-chart"><div className="cf-chart-readout" aria-live="polite">{active ? <><b>{dateLabel(active.firstDate)}{active.firstDate !== active.date ? ` — ${dateLabel(active.date)}` : ''}</b><span>Entradas {money(active.actualIn + active.forecastIn)}</span><span>Saídas {money(active.actualOut + active.forecastOut)}</span><strong>Saldo {money(active.balance)}</strong></> : <span>Selecione um ponto para consultar os movimentos de origem.</span>}</div>{graph(false)}{graph(true)}<p className="cf-chart-note"><span className="cf-desktop-copy">Linha: saldo acumulado (eixo esquerdo) · Barras: movimentação (eixo direito).</span><span className="cf-mobile-copy">Evolução do saldo acumulado.</span> Tracejado indica projeção.</p></div>;
}

export function FinanceCashFlowPage({ charges, expenses, expenseProperty, onOpenCharge, onOpenExpense, onRefresh }: Props) {
  const today = cashToday();
  const [start, setStart] = useState(() => { const date = new Date(`${today}T12:00:00Z`); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() - 1); return date.toISOString().slice(0, 10); });
  const [end, setEnd] = useState(() => { const date = new Date(`${today}T12:00:00Z`); date.setUTCMonth(date.getUTCMonth() + 1, 0); return date.toISOString().slice(0, 10); });
  const [property, setProperty] = useState('all'), [direction, setDirection] = useState('all'), [view, setView] = useState<View>('Consolidado'), [grouping, setGrouping] = useState<Grouping>('day');
  const [selection, setSelection] = useState<{ start: string; end: string } | null>(null), [category, setCategory] = useState<string | null>(null), [showOverdue, setShowOverdue] = useState(false);
  const [refreshing, setRefreshing] = useState(false), [error, setError] = useState(''), [visibleCount, setVisibleCount] = useState(20);
  const source = useMemo(() => cashMovements(charges, expenses, today, expenseProperty), [charges, expenses, today, expenseProperty]);
  const validPeriod = Boolean(start && end && start <= end && (Date.parse(end) - Date.parse(start)) / 86400000 <= 365);
  const scoped = (rows: CashMovement[]) => rows.filter((row) => (property === 'all' || row.property === property) && (direction === 'all' || row.direction === direction));
  const model = cashReport(scoped(source.movements), validPeriod ? start : today, validPeriod ? end : today, today);
  const overdue = scoped(source.overdue);
  const propertyOptions = [...new Set([...charges.map((charge) => charge.property), ...expenses.map(expenseProperty)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const analysisRows = model.rows.filter((row) => view === 'Consolidado' || row.phase === (view === 'Realizado' ? 'actual' : 'forecast'));
  const entries = cashGroups(analysisRows, 'in'), exits = cashGroups(analysisRows, 'out');
  const entryGroups = entries.length > 4 ? [...entries.slice(0, 4), { label: 'Outros imóveis', cents: entries.slice(4).reduce((sum, item) => sum + item.cents, 0) }] : entries;
  const entryTotal = entryGroups.reduce((sum, item) => sum + item.cents, 0);
  const gradient = entryGroups.map((item, index) => {
    const previous = entryGroups.slice(0, index).reduce((sum, group) => sum + group.cents, 0) / entryTotal * 100;
    return `${colors[index]} ${previous}% ${previous + item.cents / entryTotal * 100}%`;
  }).join(',');
  const resetDetail = () => { setSelection(null); setCategory(null); setShowOverdue(false); setVisibleCount(20); };
  const detailRows = (showOverdue ? overdue : analysisRows).filter((row) => (!selection || (row.date >= selection.start && row.date <= selection.end)) && (!category || row.category === category));
  const futureNet = model.forecastIn - model.forecastOut;
  async function refresh() { setRefreshing(true); setError(''); try { await onRefresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar. Tente novamente.'); } finally { setRefreshing(false); } }
  function open(row: CashMovement) { if (row.kind === 'charge') { const charge = charges.find((item) => item.databaseId === row.recordId); if (charge) onOpenCharge(charge); } else { const expense = expenses.find((item) => item.databaseId === row.recordId); if (expense) onOpenExpense(expense); } }
  return <div className="cash-flow-page">
    <section className="page-heading"><div><p className="eyebrow">Gestão financeira</p><h1>Fluxo de caixa</h1><p>O que entrou. O que saiu. O que vem pela frente.</p></div><button type="button" className="secondary-button button-with-icon" onClick={refresh} disabled={refreshing}><RefreshCw className={refreshing ? 'cf-spinning' : ''} aria-hidden="true" />{refreshing ? 'Atualizando…' : 'Atualizar dados'}</button></section>
    {error && <div className="cf-error" role="alert">{error}<button type="button" onClick={refresh}>Tentar novamente</button></div>}
    <section className="cf-summary" aria-label="Resumo do fluxo de caixa">
      <div className="cf-summary-lead"><div><span>Saldo projetado · {dateLabel(validPeriod ? end : today)}</span><small>{futureNet >= 0 ? '+' : '−'} {money(Math.abs(futureNet))} em movimentos futuros</small></div><strong>{money(model.closing)}</strong><p>Saldo acumulado dos registros disponíveis</p><small>Abertura do período: {money(model.opening)}</small></div>
      {[{ label: 'Saldo realizado', value: model.actualBalance, caption: `Acumulado até ${dateLabel(end < today ? end : today)}`, kind: 'balance' as const, tone: 'balance' }, { label: 'Entradas realizadas', value: model.actualIn, caption: 'Locações e Recebíveis · no período', kind: 'actualIn' as const, tone: 'income' }, { label: 'Saídas realizadas', value: model.actualOut, caption: 'Pagamentos do Financeiro · no período', kind: 'actualOut' as const, tone: 'expense' }].map((item) => <div className={`cf-summary-stat cf-${item.tone}`} key={item.kind}><span>{item.label}</span><strong>{money(item.value)}</strong><small>{item.caption}</small><Spark days={model.days} kind={item.kind} /></div>)}
    </section>
    <div className="cf-filters"><div className="cf-view-tabs" role="group" aria-label="Exibição dos gráficos e movimentos">{(['Consolidado', 'Realizado', 'Projetado'] as View[]).map((value) => <button type="button" key={value} aria-pressed={view === value} onClick={() => { setView(value); resetDetail(); }}>{value}</button>)}</div><div className="cf-filter-controls"><label>De<input type="date" value={start} max={end || undefined} onChange={(event) => { setStart(event.target.value); resetDetail(); }} /></label><label>Até<input type="date" value={end} min={start || undefined} onChange={(event) => { setEnd(event.target.value); resetDetail(); }} /></label><label>Movimentos<select aria-label="Movimentos" value={direction} onChange={(event) => { setDirection(event.target.value); resetDetail(); }}><option value="all">Entradas e saídas</option><option value="in">Entradas</option><option value="out">Saídas</option></select></label><label>Imóvel<select aria-label="Imóvel" value={property} onChange={(event) => { setProperty(event.target.value); resetDetail(); }}><option value="all">Todos os imóveis</option>{propertyOptions.map((name) => <option key={name}>{name}</option>)}</select></label><label>Agrupar<select aria-label="Agrupar" value={grouping} onChange={(event) => { setGrouping(event.target.value as Grouping); resetDetail(); }}><option value="day">Por dia</option><option value="week">Por semana</option><option value="month">Por mês</option></select></label></div></div>
    {!validPeriod ? <div className="cf-error" role="alert">Selecione um período válido de até 366 dias.</div> : <>
      <div className={`cf-insight ${model.firstNegative ? 'cf-attention' : ''}`}><span className="cf-insight-icon">{model.firstNegative ? <TriangleAlert /> : <ArrowUpRight />}</span><div><strong>{model.firstNegative ? `O saldo fica negativo em ${dateLabel(model.firstNegative.date)}: ${money(model.firstNegative.balance)}.` : futureNet !== 0 ? `O período tem ${money(Math.abs(futureNet))} em ${futureNet >= 0 ? 'entradas líquidas' : 'saídas líquidas'} futuras.` : model.rows.length ? 'Acompanhe a posição realizada e os próximos vencimentos registrados.' : 'O fluxo começa com os recebimentos e pagamentos registrados no sistema.'}</strong><p>Entradas previstas de {money(model.forecastIn)} e pagamentos previstos de {money(model.forecastOut)} até {dateLabel(end)}.</p></div><span className="cf-insight-status">{model.firstNegative ? 'Atenção ao caixa' : <><Check /> Projeção consolidada</>}</span></div>
      <Panel title="O movimento do seu caixa" subtitle={<><span className="cf-desktop-copy">{view === 'Realizado' ? 'Recebimentos e pagamentos registrados, na data em que impactam o caixa.' : view === 'Projetado' ? 'Saldo projetado a partir dos vencimentos futuros já lançados.' : 'Recebimentos, pagamentos e saldo na mesma linha do tempo.'}</span><span className="cf-mobile-copy">{view === 'Realizado' ? 'Evolução do saldo realizado.' : view === 'Projetado' ? 'Saldo previsto pelos vencimentos futuros.' : 'Evolução do saldo realizado e projetado.'}</span></>} action={<div className="cf-legend"><span className="cf-bars-legend"><i className="cf-entry-dot" />Entradas</span><span className="cf-bars-legend"><i className="cf-exit-dot" />Saídas</span><span><i className="cf-balance-dot" />Saldo</span></div>}>
        <div className="cf-chart-focus"><div><small>FECHAMENTO PROJETADO</small><strong>{money(model.closing)}</strong></div><div className="cf-minimum"><span>Menor saldo futuro<b>{model.minimum ? money(model.minimum.balance) : '—'}</b></span><span>Data do menor saldo<b>{model.minimum ? dateLabel(model.minimum.date) : 'Sem datas futuras'}</b></span></div></div>
        {analysisRows.length ? <CashChart days={model.days} today={today} view={view} grouping={grouping} onSelect={(from, to) => { setSelection({ start: from, end: to }); setCategory(null); setShowOverdue(false); setVisibleCount(20); }} /> : <div className="cf-empty"><ChartNoAxesCombined aria-hidden="true" /><strong>Nenhum movimento nesta consulta</strong><p>Ajuste o período e os filtros ou registre recebimentos e pagamentos nas telas de origem.</p></div>}
      </Panel>
      <div className="cf-analysis-grid">
        <Panel title="De onde vem o dinheiro" subtitle={`Entradas por imóvel · ${view.toLowerCase()}`}><div className="cf-origins">{entryTotal ? <><div className="cf-donut" style={{ '--cf-donut': `conic-gradient(${gradient})` } as CSSProperties} role="img" aria-label={`Entradas de ${money(entryTotal)}, divididas em ${entryGroups.length} grupos`}><div><small>ENTRADAS NO PERÍODO</small><strong>{money(entryTotal)}</strong><span>{view}</span></div></div><div className="cf-source-list">{entryGroups.map((item, index) => <button type="button" key={item.label} onClick={() => { setCategory(item.label === 'Outros imóveis' ? null : item.label); setDirection('in'); setSelection(null); setShowOverdue(false); setVisibleCount(20); }}><i style={{ background: colors[index] }} /><span title={item.label}>{item.label}</span><b>{(item.cents / entryTotal * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</b></button>)}</div></> : <p className="cf-no-values">Nenhuma entrada nesta consulta.</p>}</div></Panel>
        <Panel title="Para onde vai" subtitle={`Pagamentos por categoria · ${view.toLowerCase()}`}><div className="cf-ranking">{exits.length ? exits.slice(0, 5).map((item) => <button type="button" key={item.label} onClick={() => { setCategory(item.label); setDirection('out'); setSelection(null); setShowOverdue(false); setVisibleCount(20); }}><span title={item.label}>{item.label}</span><strong>{money(item.cents)}</strong><i><b style={{ width: `${item.cents / Math.max(1, exits[0].cents) * 100}%` }} /></i></button>) : <p className="cf-no-values">Nenhuma saída nesta consulta.</p>}{exits.length > 5 && <small>As cinco categorias com maior valor.</small>}</div></Panel>
        <Panel title="Até o fim do período" subtitle="Valores em aberto com datas futuras"><div className="cf-forecast-stats"><span>A receber<strong>{money(model.forecastIn)}</strong></span><span>A pagar<strong>{money(model.forecastOut)}</strong></span></div><div className={`cf-net ${futureNet < 0 ? 'cf-negative' : ''}`}><small>RESULTADO FUTURO</small><strong>{futureNet > 0 ? '+ ' : ''}{money(futureNet)}</strong><div><i style={{ width: `${model.forecastIn + model.forecastOut ? model.forecastIn / (model.forecastIn + model.forecastOut) * 100 : 0}%` }} /></div><p>Somente lançamentos existentes, com seus saldos restantes.</p></div></Panel>
      </div>
      {overdue.length > 0 && <button type="button" className="cf-overdue" onClick={() => { setShowOverdue(true); setSelection(null); setCategory(null); setVisibleCount(20); }}><TriangleAlert /><span><strong>{overdue.length} {overdue.length === 1 ? 'compromisso sem data futura' : 'compromissos sem data futura'}</strong>Vencimentos de hoje ou anteriores permanecem fora da projeção. Consulte e revise as datas na origem.</span><ChevronRight /></button>}
      <Panel title={showOverdue ? 'Vencimentos sem data futura' : category ? `Movimentos · ${category}` : selection ? `Movimentos · ${dateLabel(selection.start)}${selection.start !== selection.end ? ` a ${dateLabel(selection.end)}` : ''}` : 'Movimentos que compõem o caixa'} subtitle="Abra o registro para consultar os recebimentos ou pagamentos associados." action={(selection || category || showOverdue) && <button type="button" className="cf-clear-selection" onClick={resetDetail}><X />Limpar seleção</button>}>
        {detailRows.length ? <><div className="cf-table-wrap"><table className="cf-movements"><thead><tr><th>Data</th><th>Movimentação</th><th>Origem</th><th>Situação</th><th className="cf-align-right">Valor</th><th><span className="sr-only">Ação</span></th></tr></thead><tbody>{detailRows.slice(0, visibleCount).map((row) => <tr key={row.id}><td>{dateLabel(row.date)}<small>{row.date.slice(0, 4)}</small></td><td><strong>{row.title}</strong><small>{row.context}</small></td><td>{row.kind === 'charge' ? 'Locações e Recebíveis' : 'Financeiro'}</td><td><span className={`cf-phase cf-${row.phase}`}>{showOverdue ? 'Sem data futura' : row.phase === 'actual' ? 'Realizado' : 'Projetado'}</span></td><td className={`cf-align-right cf-money cf-${row.direction}`}>{row.direction === 'in' ? '+' : '−'} {money(row.cents)}</td><td><button type="button" className="cf-open" onClick={() => open(row)} aria-label={`Abrir origem de ${row.title}`}><ChevronRight /></button></td></tr>)}</tbody></table></div><footer className="cf-table-footer"><span>{Math.min(visibleCount, detailRows.length)} de {detailRows.length} movimentos</span>{detailRows.length > visibleCount && <button type="button" onClick={() => setVisibleCount((count) => count + 30)}>Carregar mais</button>}</footer></> : <div className="cf-empty cf-empty-small"><p>Nenhum movimento para esta seleção.</p></div>}
      </Panel>
    </>}
    <footer className="cf-footnote"><span>Saldo calculado a partir dos registros disponíveis; não representa saldo bancário conciliado. Despesas de obras ficam no módulo de Obras.</span><span>Posição em {today.split('-').reverse().join('/')}</span></footer>
  </div>;
}
