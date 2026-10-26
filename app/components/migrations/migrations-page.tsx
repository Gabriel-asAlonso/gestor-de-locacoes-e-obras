"use client";

import { AlertTriangle, CheckCircle2, FileQuestion, GitCompareArrows, ListChecks, Search, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  MIGRATION_CATEGORY_LABEL, MIGRATION_SEVERITY_LABEL, migrationsService,
  type MigrationCategory, type MigrationIssue, type MigrationSeverity, type MigrationSituation, type MigrationSummary, type RecordGapEntity, type RecordGaps,
} from '../../services/migrations.service';

const ENTITY_LABEL: Record<RecordGapEntity, string> = { contratos: 'Contratos', imoveis: 'Imóveis', unidades: 'Unidades', locatarios: 'Locatários', carteiras: 'Carteiras', obras: 'Obras' };

const EMPTY: MigrationSummary = { total: 0, abertas: 0, resolvidas: 0, criticas: 0, porCategoria: {} };
const SEVERITY_TONE: Record<MigrationSeverity, string> = { critica: 'error', atencao: 'warn', informativa: 'info' };
const dateTime = (value: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
const SITUATIONS: Array<{ value: MigrationSituation; label: string }> = [
  { value: 'abertas', label: 'Em aberto' }, { value: 'resolvidas', label: 'Resolvidas' }, { value: 'todas', label: 'Todas' },
];

export function MigrationsPage({ canResolve }: { canResolve: boolean }) {
  const [situation, setSituation] = useState<MigrationSituation>('abertas');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<MigrationCategory | ''>('');
  const [severity, setSeverity] = useState<MigrationSeverity | ''>('');
  const [rows, setRows] = useState<MigrationIssue[]>([]);
  const [summary, setSummary] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<MigrationIssue | null>(null);
  const [gaps, setGaps] = useState<RecordGaps[]>([]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await migrationsService.list({ situacao: situation, search: search.trim() || undefined, categoria: category || undefined, severidade: severity || undefined });
      setRows(result.data); setSummary(result.resumo);
      setGaps(await migrationsService.recordGaps().catch(() => []));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as pendências de migração.'); }
    finally { setLoading(false); }
  }, [category, search, severity, situation]);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);
  const chooseSituation = (next: MigrationSituation) => { setSituation(next); setSelected(null); };
  const replaced = (updated: MigrationIssue) => { setSelected(updated); void load(); };

  return <section className="logs-page migrations-page">
    <header className="logs-heading"><div><p className="eyebrow">Pré-importação</p><h1>Dados a complementar</h1><p>Registros trazidos dos arquivos do cliente para facilitar o início da operação. As pendências orientam o preenchimento posterior e não removem nem bloqueiam esses dados.</p></div><button type="button" onClick={() => void load()}>Atualizar</button></header>
    <div className="logs-metrics">
      <article><ListChecks /><span>Em aberto<strong>{summary.abertas}</strong></span></article>
      <article className={summary.criticas ? 'critical' : ''}><AlertTriangle /><span>Críticas em aberto<strong>{summary.criticas}</strong></span></article>
      <article><FileQuestion /><span>Sem local no sistema<strong>{summary.porCategoria.sem_local ?? 0}</strong></span></article>
      <article><GitCompareArrows /><span>Divergências<strong>{summary.porCategoria.divergencia ?? 0}</strong></span></article>
      <article><CheckCircle2 /><span>Resolvidas<strong>{summary.resolvidas} de {summary.total}</strong></span></article>
    </div>
    {gaps.length > 0 && <IncompleteRecords gaps={gaps} />}
    <div className="logs-panel">
      <div className="logs-tabs" role="tablist" aria-label="Situação das pendências">{SITUATIONS.map(option => <button type="button" role="tab" key={option.value} aria-selected={situation === option.value} className={situation === option.value ? 'active' : ''} onClick={() => chooseSituation(option.value)}>{option.label}</button>)}</div>
      <form className="logs-filters" onSubmit={event => { event.preventDefault(); void load(); }}>
        <label><Search aria-hidden="true" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por título, arquivo ou código" aria-label="Buscar pendências" /></label>
        <select value={category} onChange={event => setCategory(event.target.value as MigrationCategory | '')} aria-label="Categoria"><option value="">Todas as categorias</option>{Object.entries(MIGRATION_CATEGORY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}{summary.porCategoria[value as MigrationCategory] ? ` (${summary.porCategoria[value as MigrationCategory]})` : ''}</option>)}</select>
        <select value={severity} onChange={event => setSeverity(event.target.value as MigrationSeverity | '')} aria-label="Severidade"><option value="">Todas as severidades</option>{Object.entries(MIGRATION_SEVERITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button type="submit">Filtrar</button>
      </form>
      {error && <div className="logs-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Tentar novamente</button></div>}
      <div className="logs-table-wrap"><table><thead><tr><th>Código</th><th>Pendência</th><th>Categoria</th><th>Severidade</th><th>Origem</th><th>Cadastro</th><th /></tr></thead><tbody>
        {!loading && !rows.length && <tr><td colSpan={7} className="logs-empty">{summary.total ? 'Nenhuma pendência para os filtros informados.' : 'Nenhum lote de migração importado ainda.'}</td></tr>}
        {rows.map(row => <tr key={row.id} className={row.resolvidaEm ? 'migration-resolved' : undefined}>
          <td><code>{row.codigo}</code></td>
          <td className="migration-title"><strong>{row.titulo}</strong><small>{row.descricao}</small></td>
          <td>{MIGRATION_CATEGORY_LABEL[row.categoria]}</td>
          <td><span className={`log-level ${SEVERITY_TONE[row.severidade]}`}>{MIGRATION_SEVERITY_LABEL[row.severidade]}</span>{row.resolvidaEm && <small>Resolvida</small>}</td>
          <td className="migration-source">{row.arquivo ?? '—'}{row.referencia && <small>{row.referencia}</small>}</td>
          <td>{row.registroCodigo ? <code>{row.registroCodigo}</code> : '—'}</td>
          <td><button type="button" onClick={() => setSelected(row)}>Detalhes</button></td>
        </tr>)}
        {loading && <tr><td colSpan={7} className="logs-empty">Carregando pendências…</td></tr>}
      </tbody></table></div>
      <footer className="logs-pagination"><span>{rows.length} {rows.length === 1 ? 'pendência listada' : 'pendências listadas'}</span></footer>
    </div>
    {selected && <MigrationDetail issue={selected} canResolve={canResolve} onClose={() => setSelected(null)} onChanged={replaced} />}
  </section>;
}

function MigrationDetail({ issue, canResolve, onClose, onChanged }: { issue: MigrationIssue; canResolve: boolean; onClose: () => void; onChanged: (issue: MigrationIssue) => void }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  const run = async (action: () => Promise<MigrationIssue>) => {
    setSaving(true); setError('');
    try { onChanged(await action()); setNote(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar a pendência.'); }
    finally { setSaving(false); }
  };
  return <div className="logs-detail-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <aside role="dialog" aria-modal="true" aria-labelledby="migration-detail-title">
      <header><div><span>{issue.codigo} · {MIGRATION_CATEGORY_LABEL[issue.categoria]}</span><h2 id="migration-detail-title">{issue.titulo}</h2></div><button type="button" onClick={onClose} aria-label="Fechar detalhes"><X /></button></header>
      <div className="logs-detail-body">
        <dl>
          <div><dt>Severidade</dt><dd><span className={`log-level ${SEVERITY_TONE[issue.severidade]}`}>{MIGRATION_SEVERITY_LABEL[issue.severidade]}</span></dd></div>
          <div><dt>Situação</dt><dd>{issue.resolvidaEm ? `Resolvida em ${dateTime(issue.resolvidaEm)}${issue.resolvidaPorNome ? ` por ${issue.resolvidaPorNome}` : ''}` : 'Em aberto'}</dd></div>
          <div><dt>Cadastro relacionado</dt><dd>{issue.registroCodigo ?? (issue.entidade ? `Área: ${issue.entidade}` : '—')}</dd></div>
          <div className="migration-wide"><dt>Arquivo de origem</dt><dd>{issue.arquivo ?? '—'}{issue.referencia ? ` · ${issue.referencia}` : ''}</dd></div>
          <div><dt>Lote</dt><dd>{issue.lote}</dd></div>
        </dl>
        <h3>O que foi encontrado</h3>
        <p className="migration-text">{issue.descricao}</p>
        {issue.acaoSugerida && <><h3>Ação sugerida</h3><p className="migration-text">{issue.acaoSugerida}</p></>}
        {issue.resolucao && <><h3>Resolução registrada</h3><p className="migration-text">{issue.resolucao}</p></>}
        {error && <div className="logs-error" role="alert"><span>{error}</span></div>}
        {canResolve && !issue.resolvidaEm && <form className="migration-resolve" onSubmit={event => { event.preventDefault(); void run(() => migrationsService.resolve(issue.id, note)); }}>
          <label htmlFor="migration-resolution">Como foi resolvida (opcional)</label>
          <textarea id="migration-resolution" rows={3} value={note} onChange={event => setNote(event.target.value)} maxLength={5000} placeholder="Ex.: aditivo recebido e contrato atualizado em 20/10/2026." />
          <button type="submit" disabled={saving}>{saving ? 'Salvando…' : 'Marcar como resolvida'}</button>
        </form>}
        {canResolve && issue.resolvidaEm && <div className="migration-resolve"><button type="button" className="secondary" disabled={saving} onClick={() => void run(() => migrationsService.reopen(issue.id))}>{saving ? 'Salvando…' : 'Reabrir pendência'}</button></div>}
      </div>
    </aside>
  </div>;
}

/** How many records of each kind still have missing or provisional data, and what is missing most often. */
function IncompleteRecords({ gaps }: { gaps: RecordGaps[] }) {
  const groups = (Object.keys(ENTITY_LABEL) as RecordGapEntity[]).map((entity) => {
    const records = gaps.filter((row) => row.entidade === entity);
    const counts = new Map<string, number>();
    for (const row of records) for (const item of row.itens) if (item.origem === 'regra') {
      const title = item.titulo.replace(/ em \d{2}\/\d{2}\/\d{4}/, '');
      counts.set(title, (counts.get(title) ?? 0) + 1);
    }
    return { entity, total: records.length, top: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3) };
  }).filter((group) => group.total > 0);
  return <section className="logs-panel migrations-incomplete" aria-labelledby="migrations-incomplete-title">
    <header><div><h2 id="migrations-incomplete-title">Cadastros a complementar</h2><p>Cada cadastro mostra um aviso na própria página. Os dados já importados são preservados; o aviso some quando a informação for preenchida.</p></div></header>
    <div className="logs-table-wrap"><table><thead><tr><th>Tipo</th><th>Cadastros</th><th>O que mais falta</th></tr></thead><tbody>
      {groups.map((group) => <tr key={group.entity}><td><strong>{ENTITY_LABEL[group.entity]}</strong></td><td>{group.total}</td><td>{group.top.map(([title, count]) => <small key={title}>{title} ({count})</small>)}</td></tr>)}
    </tbody></table></div>
  </section>;
}
