"use client";
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { WorkFinancialEntry } from './work-detail-mocks';
import type { WorkFinanceRecord } from './services/registry.service';
import { WorkSidePanel } from './work-side-panel';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function WorkFinanceSummary({ finance, loading, onOpen }: { finance: WorkFinanceRecord | null; loading: boolean; onOpen: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return <div className={`wo-summary ${expanded ? 'is-expanded' : ''}`}>
    <button type="button" className="secondary-button wo-summary-toggle" aria-expanded={expanded} aria-controls="work-financial-position" onClick={() => setExpanded(value => !value)}>Posição financeira da obra<ChevronDown aria-hidden="true" /></button>
    <div id="work-financial-position" className="wo-summary-content"><dl className="wo-finance-summary payable-summary" aria-label="Posição acumulada da obra" aria-busy={loading}>
      <div className="summary-paid"><dt>Pagamentos registrados</dt><dd>{finance ? brl.format(finance.supplierPaid) : loading ? 'Carregando…' : 'Indisponível'}</dd><small>Saídas efetivas da obra</small></div>
      <div className="summary-upcoming"><dt>Saldo a pagar</dt><dd>{finance ? brl.format(finance.supplierPending) : loading ? 'Carregando…' : 'Indisponível'}</dd><small>Despesas ainda não quitadas</small></div>
      <div className={`summary-payable ${finance && finance.availableCash < 0 ? 'summary-overdue' : ''}`}><dt>Caixa registrado</dt><dd className={finance && finance.availableCash < 0 ? 'wo-negative' : ''}>{finance ? brl.format(finance.availableCash) : loading ? 'Carregando…' : 'Indisponível'}</dd><button type="button" className="wo-link" onClick={onOpen}>Ver entradas e saídas →</button></div>
    </dl><p className="wo-note">Posição acumulada da obra. Os filtros abaixo alteram somente a lista.</p></div>
  </div>;
}

export function WorkCashPanel({ workTitle, finance, entries, loading, error, canAdjust, onClose, onAdjust, onReverse, onRetry }: {
  workTitle: string; finance: WorkFinanceRecord | null; entries: WorkFinancialEntry[]; loading: boolean; error?: string | null;
  canAdjust: boolean; onClose: () => void; onAdjust: () => void; onReverse: (entry: WorkFinancialEntry) => void; onRetry: () => void;
}) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(entries.length / 25));
  const current = Math.min(page, pages);
  return <WorkSidePanel title="Caixa da obra" context={workTitle} onClose={onClose} footer={<><button type="button" className="secondary-button" onClick={onClose}>Fechar</button>{canAdjust && <button type="button" className="primary-button" onClick={onAdjust}>Registrar ajuste de caixa</button>}</>}>
    {loading && <p className="wo-note" role="status">Atualizando o caixa…</p>}
    {error && <div className="wo-error" role="alert"><p>{error}</p><button type="button" className="secondary-button" onClick={onRetry}>Tentar novamente</button></div>}
    {finance && <><dl className="wo-values"><div><dt>Aportes recebidos</dt><dd>{brl.format(finance.contributionsReceived)}</dd></div><div><dt>Pagamentos registrados</dt><dd>− {brl.format(finance.supplierPaid)}</dd></div><div><dt>Ajustes líquidos</dt><dd>{brl.format(finance.cashAdjustments)}</dd></div><div><dt>Caixa registrado</dt><dd className={finance.availableCash < 0 ? 'wo-negative' : ''}>{brl.format(finance.availableCash)}</dd></div></dl>
      <div><h3>Entradas e saídas</h3><p className="wo-note">{entries.length} registros, incluindo estornos.</p></div>
      {entries.length ? <div className="wo-table-wrap"><table className="wo-table"><thead><tr><th>Data / movimento</th><th className="wo-number">Valor</th></tr></thead><tbody>{entries.slice((current - 1) * 25, current * 25).map(entry => <tr key={entry.databaseId ?? entry.id}><td className="wo-identity"><strong>{entry.description}</strong><small>{entry.dateIso.split('-').reverse().join('/')} · {entry.party}</small><small>{entry.status}{entry.sourceId ? ` · ${entry.sourceId}` : ''}</small>{canAdjust && entry.canReverse && <button type="button" className="wo-link" onClick={() => onReverse(entry)}>Estornar ajuste</button>}</td><td className={`wo-number ${entry.amount < 0 ? 'wo-negative' : ''}`} data-label="Valor">{entry.amount > 0 ? '+ ' : ''}{brl.format(entry.amount)}</td></tr>)}</tbody></table></div> : <p className="wo-note">Nenhuma movimentação registrada nesta obra.</p>}
      {pages > 1 && <nav className="wo-pagination" aria-label="Paginação do caixa"><button type="button" className="secondary-button" disabled={current === 1} onClick={() => setPage(current - 1)}>Anterior</button><span>{current} de {pages}</span><button type="button" className="secondary-button" disabled={current === pages} onClick={() => setPage(current + 1)}>Próxima</button></nav>}
    </>}
    <p className="wo-note">O caixa considera recebimentos, pagamentos e ajustes registrados. A alocação da equipe compõe o custo estimado e não confirma uma saída de caixa.</p>
  </WorkSidePanel>;
}
