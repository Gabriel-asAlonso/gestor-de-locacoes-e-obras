"use client";

import { useMemo, useRef, useState } from "react";
import { ConfirmDialog, type ConfirmPrompt } from "./confirm-dialog";
import { ModalPortal } from "./modal-portal";
import {
  ArrowRight,
  Check,
  CircleDollarSign,
  History,
  Landmark,
  Plus,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import type { WorkContribution, WorkContributionShare, WorkPartner } from "./work-detail-mocks";
import {
  contributionPaid,
  contributionRemaining,
  contributionStatus,
  createContributionShares,
  nextPartnerRecordId,
  participationTotal,
  partnerTotals,
  sharePaid,
  shareRemaining,
  shareStatus,
} from "./work-partners-model";

const DEMO_DATE_ISO = new Date().toISOString().slice(0, 10);
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(year, month - 1, day))
    .replace(".", "");
}

function ContributionStatusBadge({ status }: { status: "Pendente" | "Parcialmente pago" | "Pago" }) {
  const slug = status.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, "-");
  return <span className={`work-contribution-status work-contribution-${slug}`}><i aria-hidden="true" />{status}</span>;
}

export function WorkPartnersPanel({ canManage = true, canReceive = true, canRequest = true, partners, contributions, onAddPartner, onEditParticipation, onRemovePartner, onCreateContribution, onRegisterPayment, onNotify }: {
  canManage?: boolean; canReceive?: boolean; canRequest?: boolean;
  partners: WorkPartner[];
  contributions: WorkContribution[];
  onAddPartner: (name: string, participationPercent: number) => Promise<void>;
  onEditParticipation: (partnerId: string, participationPercent: number) => Promise<void>;
  onRemovePartner: (partnerId: string) => Promise<void>;
  onCreateContribution: (data: { description: string; amount: number; dateIso: string }) => Promise<void>;
  onRegisterPayment: (data: { aporteId: string; cotaId: string; amount: number; dateIso: string; note?: string }) => Promise<void>;
  onNotify: (message: string, reference: string) => void;
}) {
  const [editingPartner, setEditingPartner] = useState<WorkPartner | null | undefined>(undefined);
  const [receiptPartnerId, setReceiptPartnerId] = useState<string | null>(null);
  const [confirmPrompt, setConfirmPrompt] = useState<ConfirmPrompt | null>(null);
  const [creatingContribution, setCreatingContribution] = useState(false);
  const [selectedContribution, setSelectedContribution] = useState<WorkContribution | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<{ contribution: WorkContribution; share: WorkContributionShare } | null>(null);
  const distributed = participationTotal(partners);
  const distributionComplete = Math.abs(distributed - 100) < 0.001;
  const partnerSummaries = useMemo(() => partners.map((partner) => ({ partner, ...partnerTotals(partner.id, contributions) })), [contributions, partners]);

  const savePartner = async (partner: WorkPartner) => {
    const existing = partners.some((item) => item.id === partner.id);
    try {
      if (existing) await onEditParticipation(partner.id, partner.participationPercent);
      else await onAddPartner(partner.name, partner.participationPercent);
      onNotify(existing ? "Participação do sócio atualizada." : "Sócio vinculado à obra.", partner.name);
      setEditingPartner(undefined);
    } catch (error) { onNotify(error instanceof Error ? error.message : "Não foi possível salvar o sócio.", "erro"); }
  };

  const removePartner = (partner: WorkPartner) => {
    setConfirmPrompt({
      title: "Remover sócio da distribuição?",
      message: `${partner.name} não participará de novos aportes até ser vinculado novamente. O histórico e os aportes já registrados são preservados.`,
      confirmLabel: "Remover sócio",
      cancelLabel: "Voltar",
      tone: "danger",
      onConfirm: () => {
        void onRemovePartner(partner.id)
          .then(() => onNotify("Sócio removido da distribuição atual. O histórico foi preservado.", partner.name))
          .catch((error) => onNotify(error instanceof Error ? error.message : "Não foi possível remover o sócio.", "erro"));
      },
    });
  };

  const saveContribution = async (data: { amount: number; dateIso: string; description: string }) => {
    try {
      await onCreateContribution({ description: data.description, amount: data.amount, dateIso: data.dateIso });
      onNotify("Aporte solicitado e distribuído entre os sócios.", data.description);
      setCreatingContribution(false);
    } catch (error) { onNotify(error instanceof Error ? error.message : "Não foi possível solicitar o aporte.", "erro"); }
  };

  const savePayment = async (data: { amount: number; dateIso: string; note?: string }) => {
    if (!paymentTarget) return;
    if (!paymentTarget.contribution.databaseId || !paymentTarget.share.cotaId) { onNotify("Aporte sem referência para registrar o pagamento.", "erro"); return; }
    try {
      await onRegisterPayment({ aporteId: paymentTarget.contribution.databaseId, cotaId: paymentTarget.share.cotaId, amount: data.amount, dateIso: data.dateIso, note: data.note });
      onNotify("Pagamento do sócio registrado.", paymentTarget.share.partnerName);
      setPaymentTarget(null);
    } catch (error) { onNotify(error instanceof Error ? error.message : "Não foi possível registrar o pagamento.", "erro"); }
  };

  return <>
    <section className="work-detail-tab-panel work-partners-panel" aria-labelledby="work-partners-title">
      <header>
        <div><p className="eyebrow">Participação financeira desta obra</p><h2 id="work-partners-title">Sócios e aportes</h2><span>Distribuição societária, aportes solicitados e pagamentos efetivamente recebidos.</span></div>
        <div className="work-partners-header-actions"><button type="button" className="secondary-button button-with-icon" hidden={!canManage} disabled={distributed >= 100} onClick={() => setEditingPartner(null)}><Plus aria-hidden="true" />Adicionar sócio</button><button type="button" className="primary-button button-with-icon" hidden={!canRequest} disabled={!distributionComplete} title={!distributionComplete ? "Complete 100% da participação para solicitar um aporte." : undefined} onClick={() => setCreatingContribution(true)}><CircleDollarSign aria-hidden="true" />Solicitar aporte</button></div>
      </header>

      <p className="wo-context">{distributionComplete ? '100% distribuídos. Alterações valem somente para novos aportes.' : `${distributed}% distribuídos. A participação deve totalizar 100% para solicitar um aporte.`}</p>
      {partnerSummaries.length ? <div className="wo-table-wrap wo-entity-table-wrap"><table className="wo-table"><thead><tr><th>Sócio</th><th>Participação</th><th className="wo-number">Solicitado</th><th className="wo-number">Recebido</th><th className="wo-number">Pendente</th><th>Ação</th></tr></thead><tbody>{partnerSummaries.map(({partner,invested,pending})=><tr key={partner.id}><td className="wo-identity"><strong>{partner.name}</strong></td><td data-label="Participação">{canManage ? <button type="button" className="wo-link" onClick={()=>setEditingPartner(partner)} aria-label={`Editar participação de ${partner.name}`}>{partner.participationPercent}%</button> : `${partner.participationPercent}%`}</td><td data-label="Solicitado" className="wo-number">{brl.format(invested+pending)}</td><td data-label="Recebido" className="wo-number">{brl.format(invested)}</td><td data-label="Pendente" className="wo-number">{brl.format(pending)}</td><td className="wo-row-actions">{pending>0 && canReceive ? <button type="button" className="wo-link" onClick={()=>{const targets=contributions.flatMap(contribution=>contribution.shares.filter(share=>share.partnerId===partner.id&&shareRemaining(share)>0).map(share=>({contribution,share})));if(targets.length===1)setPaymentTarget(targets[0]);else setReceiptPartnerId(partner.id);}}>Registrar recebimento</button> : <span className="wo-badge">{pending>0?'Pendente':'Em dia'}</span>}</td></tr>)}</tbody></table></div> : <div className="wo-empty"><h3>Nenhum sócio vinculado</h3><p>{canManage?'Adicione os participantes e distribua 100% antes de solicitar o primeiro aporte.':'Os participantes aparecerão aqui quando forem vinculados à obra.'}</p></div>}
      {receiptPartnerId && <ModalPortal><div className="modal-layer" role="dialog" aria-modal="true" aria-label="Escolher aporte para recebimento"><button type="button" className="drawer-backdrop" onClick={()=>setReceiptPartnerId(null)} aria-label="Fechar seleção"/><div className="receipt-modal wo-contribution-picker"><header className="modal-header"><h2>Qual aporte foi recebido?</h2><button type="button" onClick={()=>setReceiptPartnerId(null)} aria-label="Fechar"><X aria-hidden="true"/></button></header><div>{contributions.flatMap(contribution=>contribution.shares.filter(share=>share.partnerId===receiptPartnerId&&shareRemaining(share)>0).map(share=><button type="button" className="wo-contribution-choice" key={contribution.id+share.partnerId} onClick={()=>{setReceiptPartnerId(null);setPaymentTarget({contribution,share});}}><strong>{contribution.description}</strong><span>{formatDate(contribution.dateIso)} · {brl.format(shareRemaining(share))} pendentes</span></button>))}</div></div></div></ModalPortal>}

      <section className="work-contributions" aria-labelledby="work-contributions-title">
        <header><div><p className="eyebrow">Histórico financeiro</p><h3 id="work-contributions-title">Aportes</h3></div><span>{contributions.length} aporte(s) solicitado(s)</span></header>
        {contributions.length ? <div className="wo-table-wrap wo-entity-table-wrap"><table className="wo-table"><thead><tr><th>Aporte</th><th>Data</th><th>Valor solicitado</th><th>Recebido</th><th>Pendente</th><th>Status</th><th><span className="sr-only">Ações</span></th></tr></thead><tbody>{contributions.map((contribution) => <tr key={contribution.id}><td className="wo-identity"><button type="button" className="wo-link" onClick={() => setSelectedContribution(contribution)}><small>{contribution.id}</small><strong>{contribution.description}</strong></button></td><td data-label="Data">{formatDate(contribution.dateIso)}</td><td data-label="Solicitado" className="wo-number"><b>{brl.format(contribution.amount)}</b></td><td data-label="Recebido" className="wo-number"><b className="positive">{brl.format(contributionPaid(contribution))}</b></td><td data-label="Pendente" className="wo-number"><b className={contributionRemaining(contribution) > 0 ? "negative" : ""}>{brl.format(contributionRemaining(contribution))}</b></td><td data-label="Situação"><ContributionStatusBadge status={contributionStatus(contribution)} /></td><td className="wo-row-actions"><button type="button" className="wo-link" onClick={() => setSelectedContribution(contribution)}>Detalhes<ArrowRight aria-hidden="true" /></button></td></tr>)}</tbody></table></div> : <div className="work-contributions-empty"><History aria-hidden="true" /><strong>Nenhum aporte solicitado</strong><p>Quando a participação totalizar 100%, crie o primeiro aporte para gerar a divisão automática.</p></div>}
      </section>
    </section>

    {canManage && editingPartner !== undefined && <PartnerForm partner={editingPartner} partners={partners} onClose={() => setEditingPartner(undefined)} onSave={savePartner} onRemove={editingPartner ? () => { const target = editingPartner; setEditingPartner(undefined); removePartner(target); } : undefined} />}
    {confirmPrompt && <ConfirmDialog title={confirmPrompt.title} message={confirmPrompt.message} confirmLabel={confirmPrompt.confirmLabel} cancelLabel={confirmPrompt.cancelLabel ?? "Cancelar"} tone={confirmPrompt.tone ?? "default"} onConfirm={() => { confirmPrompt.onConfirm(); setConfirmPrompt(null); }} onCancel={() => setConfirmPrompt(null)} />}
    {canRequest && creatingContribution && <ContributionForm partners={partners} onClose={() => setCreatingContribution(false)} onSave={saveContribution} />}
    {selectedContribution && <ContributionDetail contribution={selectedContribution} onClose={() => setSelectedContribution(null)} canReceive={canReceive} onPayment={(share) => { setPaymentTarget({ contribution: selectedContribution, share }); setSelectedContribution(null); }} />}
    {paymentTarget && <ContributionPaymentForm contribution={paymentTarget.contribution} share={paymentTarget.share} onClose={() => setPaymentTarget(null)} onSave={savePayment} />}
  </>;
}

function usePartnerSaveLock() {
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const save = async (operation: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setSaving(true);
    try { await operation(); } finally { lock.current = false; setSaving(false); }
  };
  return { saving, save };
}

function PartnerForm({ partner, partners, onClose, onSave, onRemove }: { partner: WorkPartner | null; partners: WorkPartner[]; onClose: () => void; onSave: (partner: WorkPartner) => Promise<void>; onRemove?: () => void }) {
  const {saving, save} = usePartnerSaveLock();
  const [error, setError] = useState("");
  const othersTotal = participationTotal(partners.filter((item) => item.id !== partner?.id));
  return <ModalPortal><div className="modal-layer" role="dialog" aria-modal="true" aria-label={partner ? "Editar sócio" : "Adicionar sócio"}><button type="button" className="drawer-backdrop" disabled={saving} onClick={onClose} aria-label="Fechar formulário" /><form className="receipt-modal work-detail-modal partner-form-modal" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const participationPercent = Number(data.get("participationPercent") ?? 0); if (othersTotal + participationPercent > 100) { setError(`A participação total não pode ultrapassar 100%. Há ${100 - othersTotal}% disponíveis.`); return; } void save(() => onSave({ id: partner?.id ?? nextPartnerRecordId("SOC", partners.map((item) => item.id)), name: String(data.get("name") ?? "").trim(), participationPercent })); }}><header className="modal-header"><div><p className="eyebrow">Distribuição dos novos aportes</p><h2>{partner ? "Editar sócio" : "Adicionar sócio"}</h2></div><button type="button" disabled={saving} onClick={onClose} aria-label="Fechar"><X aria-hidden="true" /></button></header><div className="work-detail-modal-body"><div className="form-grid"><p className="work-detail-modal-context full-field"><strong>{100 - othersTotal}% disponíveis</strong>A alteração não modifica a distribuição registrada em aportes anteriores.</p>{error && <p className="form-error-banner full-field" role="alert"><TriangleAlert aria-hidden="true" />{error}</p>}<label className="full-field">Nome do sócio<input name="name" defaultValue={partner?.name ?? ""} placeholder="Pessoa ou empresa participante" required autoFocus /></label><label>Participação nos novos aportes (%)<input name="participationPercent" type="number" min="0.01" max={100 - othersTotal} step="0.01" defaultValue={partner?.participationPercent ?? ""} required onChange={() => setError("")} /></label></div></div><footer className={onRemove ? "partner-form-footer" : undefined}>{onRemove && <button type="button" className="text-button danger partner-form-remove" disabled={saving} onClick={onRemove}><Trash2 aria-hidden="true" />Remover sócio</button>}<button type="button" className="secondary-button" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" disabled={saving} aria-busy={saving} className="primary-button button-with-icon"><Check aria-hidden="true" />Salvar sócio</button></footer></form></div></ModalPortal>;
}

function ContributionForm({ partners, onClose, onSave }: { partners: WorkPartner[]; onClose: () => void; onSave: (data: { amount: number; dateIso: string; description: string }) => Promise<void> }) {
  const {saving, save} = usePartnerSaveLock();
  const [amount, setAmount] = useState(0);
  const shares = amount > 0 ? createContributionShares(partners, amount) : [];
  return <ModalPortal><div className="modal-layer" role="dialog" aria-modal="true" aria-label="Solicitar aporte"><button type="button" className="drawer-backdrop" disabled={saving} onClick={onClose} aria-label="Fechar formulário" /><form className="receipt-modal work-detail-modal contribution-form-modal" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void save(() => onSave({ amount: Number(data.get("amount") ?? 0), dateIso: String(data.get("dateIso") ?? ""), description: String(data.get("description") ?? "").trim() })); }}><header className="modal-header"><div><p className="eyebrow">Sócios da obra</p><h2>Solicitar novo aporte</h2></div><button type="button" disabled={saving} onClick={onClose} aria-label="Fechar"><X aria-hidden="true" /></button></header><div className="work-detail-modal-body"><div className="form-grid"><label className="full-field">Motivo ou descrição<input name="description" placeholder="Ex.: Capital para a próxima etapa da obra" required autoFocus /></label><label>Valor total<input name="amount" type="number" min="0.01" step="0.01" required onChange={(event) => setAmount(Number(event.target.value))} /></label><label>Data da solicitação<input name="dateIso" type="date" defaultValue={DEMO_DATE_ISO} required /></label><section className="contribution-preview full-field"><header><div><strong>Divisão automática</strong><small>Participação vigente preservada neste aporte</small></div><b>{amount > 0 ? brl.format(amount) : "Informe o valor"}</b></header><div>{shares.map((share) => <span key={share.partnerId}><i>{share.participationPercent}%</i><strong>{share.partnerName}</strong><b>{brl.format(share.amountDue)}</b></span>)}</div></section></div></div><footer><button type="button" className="secondary-button" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" disabled={saving} aria-busy={saving} className="primary-button button-with-icon"><Check aria-hidden="true" />Criar aporte</button></footer></form></div></ModalPortal>;
}

function ContributionDetail({ contribution, onClose, onPayment, canReceive }: { contribution: WorkContribution; canReceive: boolean; onClose: () => void; onPayment: (share: WorkContributionShare) => void }) {
  return <ModalPortal><div className="modal-layer partner-detail-layer" role="dialog" aria-modal="true" aria-label={`Detalhes do aporte ${contribution.id}`}><button type="button" className="drawer-backdrop" onClick={onClose} aria-label="Fechar detalhes" /><aside className="contribution-detail-drawer" tabIndex={-1}><header><div><p className="eyebrow">{contribution.id} · {formatDate(contribution.dateIso)}</p><h2>{contribution.description}</h2><ContributionStatusBadge status={contributionStatus(contribution)} /></div><button type="button" onClick={onClose} aria-label="Fechar"><X aria-hidden="true" /></button></header><div className="contribution-detail-body"><section className="contribution-detail-totals"><div><small>Solicitado</small><strong>{brl.format(contribution.amount)}</strong></div><div><small>Recebido</small><strong>{brl.format(contributionPaid(contribution))}</strong></div><div><small>Pendente</small><strong className={contributionRemaining(contribution) > 0 ? "negative" : ""}>{brl.format(contributionRemaining(contribution))}</strong></div></section><section className="contribution-share-list"><header><div><h3>Participação dos sócios</h3><p>Percentuais preservados na criação deste aporte.</p></div><span>{contribution.shares.length} sócios</span></header><div>{contribution.shares.map((share) => <article key={share.partnerId}><span className="partner-avatar">{share.partnerName.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span><div className="contribution-share-identity"><small>{share.participationPercent}% de participação</small><strong>{share.partnerName}</strong><ContributionStatusBadge status={shareStatus(share)} /></div><dl><div><dt>Devido</dt><dd>{brl.format(share.amountDue)}</dd></div><div><dt>Pago</dt><dd>{brl.format(sharePaid(share))}</dd></div><div><dt>Restante</dt><dd className={shareRemaining(share) > 0 ? "negative" : ""}>{brl.format(shareRemaining(share))}</dd></div></dl>{canReceive && shareRemaining(share) > 0 && <button type="button" onClick={() => onPayment(share)}><Plus aria-hidden="true" />Registrar pagamento</button>}{share.payments.length ? <ul>{share.payments.map((payment) => <li key={payment.id}><History aria-hidden="true" /><span><strong>{brl.format(payment.amount)}</strong><small>{formatDate(payment.dateIso)} · {payment.note ?? payment.id}</small></span></li>)}</ul> : <p className="contribution-no-payments">Nenhum pagamento registrado.</p>}</article>)}</div></section></div><footer><button type="button" className="secondary-button" onClick={onClose}>Fechar</button></footer></aside></div></ModalPortal>;
}

function ContributionPaymentForm({ contribution, share, onClose, onSave }: { contribution: WorkContribution; share: WorkContributionShare; onClose: () => void; onSave: (data: { amount: number; dateIso: string; note?: string }) => Promise<void> }) {
  const {saving, save} = usePartnerSaveLock();
  const remaining = shareRemaining(share);
  return <ModalPortal><div className="modal-layer" role="dialog" aria-modal="true" aria-label={`Registrar pagamento de ${share.partnerName}`}><button type="button" className="drawer-backdrop" disabled={saving} onClick={onClose} aria-label="Fechar formulário" /><form className="receipt-modal work-detail-modal partner-form-modal" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void save(() => onSave({ amount: Number(data.get("amount") ?? 0), dateIso: String(data.get("dateIso") ?? ""), note: String(data.get("note") ?? "").trim() || undefined })); }}><header className="modal-header"><div><p className="eyebrow">{contribution.id} · Pagamento de sócio</p><h2>Registrar pagamento</h2></div><button type="button" disabled={saving} onClick={onClose} aria-label="Fechar"><X aria-hidden="true" /></button></header><div className="work-detail-modal-body"><div className="form-grid"><p className="work-detail-modal-context full-field"><strong>{share.partnerName} · {share.participationPercent}%</strong>Valor devido: {brl.format(share.amountDue)} · saldo pendente: {brl.format(remaining)}</p><label>Valor recebido<input name="amount" type="number" min="0.01" max={remaining} step="0.01" required autoFocus /></label><label>Data do pagamento<input name="dateIso" type="date" defaultValue={DEMO_DATE_ISO} required /></label><label className="full-field">Observação<textarea name="note" rows={3} placeholder="Parcela ou referência do pagamento" /></label></div></div><footer><button type="button" className="secondary-button" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" disabled={saving} aria-busy={saving} className="primary-button button-with-icon"><Landmark aria-hidden="true" />Confirmar recebimento</button></footer></form></div></ModalPortal>;
}
