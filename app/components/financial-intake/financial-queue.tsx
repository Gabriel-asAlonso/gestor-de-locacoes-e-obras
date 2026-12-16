"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Inbox, LoaderCircle, Paperclip, Plus, RefreshCw } from "lucide-react";
import { registryService, type CategoryRecord, type FinancialIntakeRecord, type SupplierRecord } from "../../services/registry.service";
import "../../financial-intake.css";

type Props = {
  suppliers: SupplierRecord[];
  categories: CategoryRecord[];
  notify: (message: string, reference: string) => void;
  onCountChange: (count: number) => void;
  onRegistered: () => void | Promise<void>;
};

const CONFIANCA_LABEL: Record<string, string> = { alta: "Confiança alta", media: "Confiança média", baixa: "Confiança baixa" };

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function formatInstant(value: string | null): string {
  if (!value) return "data não informada";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

/** Tela de revisão humana da fila de boletos recebidos por e-mail. Nada vira despesa sem esta confirmação. */
export function FinancialIntakeQueue({ suppliers, categories, notify, onCountChange, onRegistered }: Props) {
  const [records, setRecords] = useState<FinancialIntakeRecord[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [discardId, setDiscardId] = useState<string | null>(null);
  const canSubmit = suppliers.length > 0 && categories.length > 0;
  const count = records?.length ?? 0;

  const load = useCallback(async () => {
    setError("");
    try {
      const rows = await registryService.listFinancialIntake();
      setRecords(rows);
      onCountChange(rows.length);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar a fila.");
      setRecords([]);
    }
  }, [onCountChange]);

  useEffect(() => { void load(); }, [load]);

  async function openAttachment(id: string) {
    setPreviewId(id);
    try {
      const blob = await registryService.financialIntakeAttachment(id);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Não foi possível abrir o anexo.", "erro");
    } finally {
      setPreviewId(null);
    }
  }

  async function register(item: FinancialIntakeRecord, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filled = new FormData(event.currentTarget);
    const value = (key: string) => String(filled.get(key) ?? "").trim();
    setBusyId(item.id);
    try {
      await registryService.registerFinancialIntake(item.id, {
        fornecedorId: value("fornecedorId"), categoriaId: value("categoriaId"), descricao: value("descricao"),
        valor: value("valor"), vencimento: value("vencimento"),
        competencia: value("competencia") || undefined,
        numeroDocumento: value("numeroDocumento") || undefined,
        dataEmissao: value("dataEmissao") || undefined,
      });
      notify("Despesa cadastrada a partir do e-mail.", item.assunto ?? item.id);
      setOpenId(null);
      await load();
      await onRegistered();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Não foi possível cadastrar a despesa.", "erro");
    } finally {
      setBusyId(null);
    }
  }

  async function discard(item: FinancialIntakeRecord, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const motivo = String(new FormData(event.currentTarget).get("motivo") ?? "").trim();
    if (!motivo) return;
    setBusyId(item.id);
    try {
      await registryService.discardFinancialIntake(item.id, motivo);
      notify("Entrada descartada.", item.assunto ?? item.id);
      setDiscardId(null);
      await load();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Não foi possível descartar a entrada.", "erro");
    } finally {
      setBusyId(null);
    }
  }

  function matchSupplier(item: FinancialIntakeRecord): string {
    const name = item.dados?.fornecedorNome;
    if (!name) return "";
    const target = normalize(name);
    return suppliers.find((supplier) => normalize(supplier.name) === target)?.databaseId
      ?? suppliers.find((supplier) => normalize(supplier.name).includes(target) || target.includes(normalize(supplier.name)))?.databaseId
      ?? "";
  }

  return (
    <div className="expenses-page intake-page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">Automação financeira</p>
          <h1>Fila financeira</h1>
          <p>Boletos recebidos por e-mail aguardando sua conferência. Nenhum valor é lançado sem a sua aprovação.</p>
        </div>
      </section>

      {error && <p className="intake-alert intake-alert-error" role="alert">{error}</p>}
      {!canSubmit && count > 0 && (
        <p className="intake-alert intake-alert-warning" role="note">Para cadastrar, é preciso ter fornecedores e categorias cadastrados e permissão para consultá-los.</p>
      )}

      <section className="table-section">
        <div className="table-toolbar">
          <p className="intake-toolbar-hint">Confira cada boleto e cadastre a despesa — ou descarte o que não for pertinente.</p>
          <button type="button" className="secondary-button button-with-icon" onClick={() => { void load(); }} disabled={records === null}><RefreshCw aria-hidden="true" />Atualizar</button>
        </div>

        <div className="table-wrap">
          {records === null && <div className="intake-loading"><LoaderCircle className="intake-spin" aria-hidden="true" />Carregando a fila…</div>}

          {records !== null && count === 0 && !error && (
            <section className="empty-state empty-state-expense" aria-live="polite">
              <div className="empty-state-copy">
                <p className="empty-state-eyebrow"><span aria-hidden="true">BO</span>Caixa de entrada em dia</p>
                <h3>Nenhuma entrada pendente</h3>
                <p>Quando um boleto chegar por e-mail, ele aparece aqui para você conferir e cadastrar.</p>
              </div>
              <div className="empty-state-visual" aria-hidden="true">
                <span className="empty-state-orbit" />
                <span className="empty-state-sheet"><b>BO</b><i /><i /><em><Inbox /></em></span>
              </div>
            </section>
          )}

          {records && count > 0 && (
            <div className="intake-stack" aria-label="Boletos aguardando conferência">
              {records.map((item) => {
                const dados = item.dados;
                const confianca = item.confianca ?? dados?.confianca ?? null;
                const isOpen = openId === item.id;
                const isDiscarding = discardId === item.id;
                const busy = busyId === item.id;
                return (
                  <article key={item.id} className={`intake-entry intake-entry-${confianca ?? "neutro"}`}>
                    <div className="intake-entry-head">
                      <div className="intake-entry-title">
                        <strong>{item.assunto?.trim() || "(sem assunto)"}</strong>
                        <small>De {item.remetente?.trim() || "remetente desconhecido"} · recebido em {formatInstant(item.recebidoEm)}</small>
                      </div>
                      {confianca && <span className={`intake-pill intake-pill-${confianca}`}><i aria-hidden="true" />{CONFIANCA_LABEL[confianca] ?? confianca}</span>}
                    </div>

                    <dl className="intake-entry-grid">
                      <div><dt>Fornecedor lido</dt><dd>{dados?.fornecedorNome?.trim() || "—"}</dd></div>
                      <div><dt>Valor lido</dt><dd>{dados?.valor?.trim() ? `R$ ${dados.valor}` : "—"}</dd></div>
                      <div><dt>Vencimento lido</dt><dd>{dados?.vencimento?.trim() || "—"}</dd></div>
                      <div><dt>Documento</dt><dd>{dados?.numeroDocumento?.trim() || "—"}</dd></div>
                    </dl>

                    {item.motivo && <p className="intake-entry-note">{item.motivo}</p>}

                    {!isOpen && !isDiscarding && (
                      <div className="intake-entry-actions">
                        {item.anexoNome && (
                          <button type="button" className="secondary-button button-with-icon" disabled={previewId === item.id} onClick={() => { void openAttachment(item.id); }}>
                            {previewId === item.id ? <LoaderCircle className="intake-spin" aria-hidden="true" /> : <Paperclip aria-hidden="true" />}
                            Ver anexo
                          </button>
                        )}
                        <button type="button" className="primary-button button-with-icon" onClick={() => setOpenId(item.id)} disabled={busy}><Plus aria-hidden="true" />Conferir e cadastrar</button>
                        <button type="button" className="intake-link" onClick={() => { setDiscardId(item.id); setOpenId(null); }} disabled={busy}>Descartar</button>
                      </div>
                    )}

                    {isOpen && (
                      <form className="form-grid intake-entry-form" onSubmit={(event) => { void register(item, event); }}>
                        <p className="full-field intake-form-note">Revise e ajuste os campos. A despesa só é criada quando você confirmar.</p>
                        <label>Fornecedor<select name="fornecedorId" required defaultValue={matchSupplier(item)} disabled={busy}>
                          <option value="">Selecione</option>
                          {suppliers.map((supplier) => <option key={supplier.databaseId} value={supplier.databaseId}>{supplier.name}</option>)}
                        </select></label>
                        <label>Categoria<select name="categoriaId" required defaultValue="" disabled={busy}>
                          <option value="">Selecione</option>
                          {categories.map((category) => <option key={category.databaseId} value={category.databaseId}>{category.name}</option>)}
                        </select></label>
                        <label className="full-field">Descrição<input name="descricao" maxLength={500} required defaultValue={dados?.descricao?.trim() || item.assunto?.trim() || ""} disabled={busy} /></label>
                        <label>Valor (R$)<input name="valor" required inputMode="decimal" placeholder="0.00" pattern="\d+([.]\d{1,2})?" defaultValue={dados?.valor?.trim() || ""} disabled={busy} /></label>
                        <label>Vencimento<input name="vencimento" type="date" required defaultValue={dados?.vencimento?.trim() || ""} disabled={busy} /></label>
                        <label>Competência (opcional)<input name="competencia" placeholder="AAAA-MM" pattern="\d{4}-\d{2}" defaultValue={dados?.competencia?.trim() || ""} disabled={busy} /></label>
                        <input type="hidden" name="numeroDocumento" defaultValue={dados?.numeroDocumento?.trim() || ""} />
                        <input type="hidden" name="dataEmissao" defaultValue={dados?.dataEmissao?.trim() || ""} />
                        <div className="full-field intake-form-actions">
                          <button type="button" className="intake-link" onClick={() => setOpenId(null)} disabled={busy}>Cancelar</button>
                          <button type="submit" className="primary-button button-with-icon" disabled={busy || !canSubmit}>{busy ? <LoaderCircle className="intake-spin" aria-hidden="true" /> : <><Plus aria-hidden="true" />Cadastrar despesa</>}</button>
                        </div>
                      </form>
                    )}

                    {isDiscarding && (
                      <form className="form-grid intake-entry-form" onSubmit={(event) => { void discard(item, event); }}>
                        <label className="full-field">Motivo do descarte<input name="motivo" maxLength={1000} required placeholder="Ex.: não é boleto / cobrança indevida" disabled={busy} autoFocus /></label>
                        <div className="full-field intake-form-actions">
                          <button type="button" className="intake-link" onClick={() => setDiscardId(null)} disabled={busy}>Voltar</button>
                          <button type="submit" className="danger-button" disabled={busy}>{busy ? <LoaderCircle className="intake-spin" aria-hidden="true" /> : "Confirmar descarte"}</button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="table-footer">
          <span>{count} {count === 1 ? "entrada pendente" : "entradas pendentes"}</span>
          <span>Revisão humana · nada é lançado sozinho</span>
        </div>
      </section>
    </div>
  );
}
