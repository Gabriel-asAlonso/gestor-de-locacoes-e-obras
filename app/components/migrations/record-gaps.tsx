"use client";

import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MIGRATION_SEVERITY_LABEL, migrationsService, type RecordGapEntity, type RecordGaps } from '../../services/migrations.service';

type RecordGapsState = { byRecord: Map<string, RecordGaps>; canResolve: boolean; reload: () => void };
const RecordGapsContext = createContext<RecordGapsState>({ byRecord: new Map(), canResolve: false, reload: () => undefined });
const recordKey = (entidade: RecordGapEntity, id: string) => `${entidade}:${id}`;
const SEVERITY_TONE = { critica: 'error', atencao: 'warn', informativa: 'info' } as const;

/** Imports store "Não informado" where a value is unknown; forms start those fields empty so typing doesn't append to the placeholder. */
export const withoutPlaceholder = (value: string | undefined) => value && !value.toLocaleLowerCase('pt-BR').includes('não informad') ? value : '';

/** Loads the incomplete records once and again whenever `refreshKey` changes (a drawer opened, a form closed...). */
export function RecordGapsProvider({ refreshKey, canResolve, children }: { refreshKey: string; canResolve: boolean; children: ReactNode }) {
  const [rows, setRows] = useState<RecordGaps[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    // A failure here only hides the warnings; the record pages keep working.
    migrationsService.recordGaps().then((data) => { if (active) setRows(data); }).catch(() => undefined);
    return () => { active = false; };
  }, [refreshKey, version]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const value = useMemo(() => ({ byRecord: new Map(rows.map((row) => [recordKey(row.entidade, row.registroId), row])), canResolve, reload }), [rows, canResolve, reload]);
  return <RecordGapsContext.Provider value={value}>{children}</RecordGapsContext.Provider>;
}

export function useRecordGaps(entidade: RecordGapEntity, id: string | undefined) {
  const { byRecord } = useContext(RecordGapsContext);
  return id ? byRecord.get(recordKey(entidade, id)) : undefined;
}

/** Puts records with missing data at the top of a list, keeping the original order inside each group. */
export function useIncompleteFirst<T extends { databaseId?: string }>(entidade: RecordGapEntity, rows: T[]) {
  const { byRecord } = useContext(RecordGapsContext);
  const isIncomplete = (row: T) => Boolean(row.databaseId && byRecord.has(recordKey(entidade, row.databaseId)));
  return [...rows.filter(isIncomplete), ...rows.filter((row) => !isIncomplete(row))];
}

/** Small pill for lists and cards: tells the record still has missing data. */
export function MissingDataBadge({ entidade, id }: { entidade: RecordGapEntity; id: string | undefined }) {
  const gaps = useRecordGaps(entidade, id);
  if (!gaps) return null;
  return <span className="missing-data-badge" title={gaps.itens.map((item) => item.titulo).join('\n')}><AlertTriangle aria-hidden="true" />A complementar</span>;
}

/** Warning shown at the top of a record page listing what is missing or provisional. */
export function MissingDataNotice({ entidade, id, editHint }: { entidade: RecordGapEntity; id: string | undefined; editHint?: string }) {
  const gaps = useRecordGaps(entidade, id);
  const { canResolve, reload } = useContext(RecordGapsContext);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  if (!gaps) return null;
  const resolve = async (pendenciaId: string) => {
    setBusy(pendenciaId); setError('');
    try { await migrationsService.resolve(pendenciaId, 'Resolvida na página do cadastro.'); reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível resolver a pendência.'); }
    finally { setBusy(''); }
  };
  return <section className="missing-data-notice" aria-labelledby={`missing-data-${gaps.registroId}`}>
    <header><AlertTriangle aria-hidden="true" /><div><h3 id={`missing-data-${gaps.registroId}`}>Dados a complementar</h3>
      <p>Este cadastro veio da pré-importação e permanece disponível para uso. Nenhuma informação será removida automaticamente. {editHint ?? 'Complete os campos abaixo quando as informações forem confirmadas; o aviso some sozinho quando o dado é preenchido.'}</p></div></header>
    <ul>{gaps.itens.map((item, index) => <li key={`${item.titulo}-${index}`}>
      <span className={`log-level ${SEVERITY_TONE[item.severidade]}`}>{MIGRATION_SEVERITY_LABEL[item.severidade]}</span>
      <div><strong>{item.titulo}</strong>{item.descricao && <small>{item.descricao}</small>}{item.pendenciaCodigo && <small className="missing-data-code">Pendência {item.pendenciaCodigo} · resolva quando confirmar o dado</small>}</div>
      {item.origem === 'pendencia' && item.pendenciaId && canResolve && <button type="button" disabled={busy === item.pendenciaId} onClick={() => void resolve(item.pendenciaId!)}><CheckCircle2 aria-hidden="true" />{busy === item.pendenciaId ? 'Salvando…' : 'Resolvida'}</button>}
    </li>)}</ul>
    {error && <p className="missing-data-error" role="alert">{error}</p>}
  </section>;
}
