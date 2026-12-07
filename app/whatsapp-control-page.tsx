"use client";

import { AlertTriangle, Check, Clock3, Eye, MessageCircle, Pencil, Power, RotateCcw, Save, Search, Send, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import "./whatsapp-control.css";

type Category = "LOCATARIO" | "DESPESA";
type TemplateKey = "T-2" | "T" | "ATRASO" | "DESPESA_PENDENTE" | "DESPESA_VENCIDA";
type QueueStatus = "AGENDADA" | "ENVIADA" | "ENTREGUE" | "CANCELADO";
type Draft = { id: string; nome: string; categoria: Category; tipo: TemplateKey; texto: string; criadoEm: string; atualizadoEm?: string };

const TYPES: Record<Category, Array<{ key: TemplateKey; label: string }>> = {
  LOCATARIO: [{ key: "T-2", label: "Lembrete T-2" }, { key: "T", label: "Vencimento T" }, { key: "ATRASO", label: "Atraso com Juros" }],
  DESPESA: [{ key: "DESPESA_PENDENTE", label: "Aviso de Despesa Extra" }, { key: "DESPESA_VENCIDA", label: "Despesa em Atraso" }],
};
const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  "T-2": "Olá, {nome}! O vencimento da unidade {unidade}, competência {competencia}, é {vencimento}. Valor previsto: {valor}.",
  T: "Olá, {nome}! Seu aluguel da unidade {unidade} vence em {vencimento}. Valor: {valor}.",
  ATRASO: "Olá, {nome}! Identificamos atraso no valor de {valor} da unidade {unidade}. Entre em contato para regularizar.",
  DESPESA_PENDENTE: "Olá, {nome}! Há uma despesa pendente: {descricao_despesa}, no valor de {valor}, vencimento em {vencimento}.",
  DESPESA_VENCIDA: "Olá, {nome}! A despesa {descricao_despesa} referente à unidade {unidade} venceu em {vencimento}.",
};
const QUEUE: Array<{ id: string; contrato: string; unidade: string; locatario: string; telefone: string; tipo: TemplateKey; data: string; status: QueueStatus }> = [
  { id: "DSP-1048", contrato: "CTR-2024-018", unidade: "Sala 304", locatario: "Mariana Alves", telefone: "(11) 9****-4832", tipo: "T-2", data: "27/11/2026 08:00", status: "AGENDADA" },
  { id: "DSP-1047", contrato: "CTR-2024-007", unidade: "Loja 12", locatario: "Carlos Mendes", telefone: "(11) 9****-2201", tipo: "T", data: "26/11/2026 09:15", status: "ENVIADA" },
  { id: "DSP-1046", contrato: "CTR-2023-141", unidade: "Apto 801", locatario: "Ana Souza", telefone: "(21) 9****-7710", tipo: "ATRASO", data: "25/11/2026 11:42", status: "ENTREGUE" },
  { id: "DSP-1045", contrato: "CTR-2024-033", unidade: "Galpão 4", locatario: "Industrial Norte", telefone: "(31) 9****-1038", tipo: "DESPESA_PENDENTE", data: "25/11/2026 08:30", status: "AGENDADA" },
  { id: "DSP-1044", contrato: "CTR-2022-096", unidade: "Sala 201", locatario: "Roberto Lima", telefone: "(41) 9****-5529", tipo: "T", data: "24/11/2026 10:05", status: "CANCELADO" },
  { id: "DSP-1043", contrato: "CTR-2024-059", unidade: "Loja 05", locatario: "Fernanda Costa", telefone: "(51) 9****-6361", tipo: "DESPESA_VENCIDA", data: "23/11/2026 14:20", status: "ENTREGUE" },
];
const STORAGE_KEY = "cobranca-whatsapp-rascunhos-v1";
const FOOTER = "Caso tenha efetuado o pagamento recentemente, favor desconsiderar.";
const VARIABLES = ["{nome}", "{unidade}", "{competencia}", "{valor}", "{vencimento}", "{descricao_despesa}"];

function readDrafts(): Draft[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Draft => item && typeof item.id === "string" && typeof item.nome === "string" && typeof item.texto === "string" && typeof item.criadoEm === "string" && (item.categoria === "LOCATARIO" || item.categoria === "DESPESA"));
  } catch { return []; }
}

export function WhatsAppControlPage() {
  const [inicio, setInicio] = useState("08:00");
  const [fim, setFim] = useState("17:00");
  const [multa, setMulta] = useState("2.00");
  const [modoJuros, setModoJuros] = useState("diario");
  const [juros, setJuros] = useState("0.033");
  const [origem, setOrigem] = useState("padrao");
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState("");
  const [killAtivo, setKillAtivo] = useState(true);
  const [confirmKill, setConfirmKill] = useState(false);
  const [categoria, setCategoria] = useState<Category>("LOCATARIO");
  const [tipo, setTipo] = useState<TemplateKey>("T-2");
  const [texto, setTexto] = useState(DEFAULT_TEMPLATES["T-2"]);
  const [rascunhos, setRascunhos] = useState<Draft[]>(readDrafts);
  const [modal, setModal] = useState(false);
  const [nomeDraft, setNomeDraft] = useState("");
  const [draftFilter, setDraftFilter] = useState("Todos");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<Draft | null>(null);
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("Todos");
  const [pagina, setPagina] = useState(1);
  const [validando, setValidando] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const persistDrafts = (next: Draft[]) => {
    setRascunhos(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* A POC continua disponível sem persistência. */ }
  };
  const escolherCategoria = (next: Category) => {
    const first = TYPES[next][0].key;
    setCategoria(next); setTipo(first); setTexto(DEFAULT_TEMPLATES[first]);
  };
  const escolherTipo = (key: TemplateKey) => { setTipo(key); setTexto(DEFAULT_TEMPLATES[key]); };
  const inserirVariavel = (variable: string) => {
    const input = textareaRef.current;
    if (!input) return;
    const start = input.selectionStart; const end = input.selectionEnd;
    setTexto(current => current.slice(0, start) + variable + current.slice(end));
    window.requestAnimationFrame(() => { input.focus(); input.setSelectionRange(start + variable.length, start + variable.length); });
  };
  const preview = texto
    .replaceAll("{nome}", "Mariana Alves").replaceAll("{unidade}", "Sala 304").replaceAll("{competencia}", "novembro/2026")
    .replaceAll("{valor}", "R$ 3.850,00").replaceAll("{vencimento}", "30/11/2026").replaceAll("{descricao_despesa}", "Reforma da portaria");
  const detected = VARIABLES.filter(variable => texto.includes(variable));

  const salvarParametros = (event: React.FormEvent) => {
    event.preventDefault(); setSalvando(true); setSalvo("");
    window.setTimeout(() => { setSalvando(false); setSalvo("Parâmetros simulados salvos nesta tela."); }, 700);
  };
  const toggleKill = () => {
    if (killAtivo) { setConfirmKill(true); return; }
    setKillAtivo(true); setConfirmKill(false);
  };
  const pausar = () => { setKillAtivo(false); setConfirmKill(false); };

  const saveDraft = (event: React.FormEvent) => {
    event.preventDefault();
    const nome = nomeDraft.trim();
    if (!nome || !texto.trim()) return;
    const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
    const duplicate = rascunhos.find(item => item.id !== editingId && item.categoria === categoria && item.tipo === tipo && normalize(item.texto) === normalize(texto));
    if (duplicate) { setConfirmText("Já existe um rascunho com este texto para o mesmo tipo."); return; }
    if (nome.length > 60) { setConfirmText("O nome deve ter no máximo 60 caracteres."); return; }
    if (editingId) setConfirmText("Tem certeza que deseja salvar as alterações?");
    else persistDrafts([...rascunhos, { id: crypto.randomUUID(), nome, categoria, tipo, texto: texto.trim(), criadoEm: new Date().toISOString() }]);
  };
  const confirmEdit = () => {
    persistDrafts(rascunhos.map(item => item.id === editingId ? { ...item, nome: nomeDraft.trim(), categoria, tipo, texto: texto.trim(), atualizadoEm: new Date().toISOString() } : item));
    setEditingId(null); setConfirmText(""); setModal(false);
  };
  const restaurar = (draft: Draft) => {
    setCategoria(draft.categoria); setTipo(draft.tipo); setTexto(draft.texto); setModal(false);
  };
  const editar = (draft: Draft) => {
    setEditingId(draft.id); setNomeDraft(draft.nome); setCategoria(draft.categoria); setTipo(draft.tipo); setTexto(draft.texto);
  };

  const filtrados = useMemo(() => {
    const query = busca.trim().toLowerCase();
    return QUEUE.filter(item => (filtroStatus === "Todos" || (filtroStatus === "Cancelado (pago)" ? item.status === "CANCELADO" : item.status === filtroStatus.toUpperCase())) &&
      (!query || [item.id, item.contrato, item.unidade, item.locatario, item.telefone, item.tipo].some(value => value.toLowerCase().includes(query))));
  }, [busca, filtroStatus]);
  const pages = Math.max(1, Math.ceil(filtrados.length / 5));
  const pageItems = filtrados.slice((pagina - 1) * 5, pagina * 5);
  const reenviar = (id: string) => {
    setValidando(id); setAviso("");
    window.setTimeout(() => { setValidando(null); setAviso(`Cobrança do item ${id} simulada como cobrança em aberto. Nenhum envio foi realizado.`); }, 1400);
  };
  const draftRows = rascunhos.filter(item => draftFilter === "Todos" || (draftFilter === "Locatário" ? item.categoria === "LOCATARIO" : item.categoria === "DESPESA"));

  return <section className="whatsapp-control-page">
    <header className="wc-heading"><div><p className="eyebrow">Controle</p><h1>Bot WhatsApp</h1><p>Configure a régua de cobrança, revise mensagens e acompanhe a fila simulada de disparos.</p></div><div className={`wc-status ${killAtivo ? "active" : "paused"}`}><span /><div><small>Automação</small><strong>{killAtivo ? "Ativa" : "Pausada"}</strong></div></div></header>

    <section className="wc-kill" aria-label="Controle de disparos">
      <div><span className="wc-kill-icon"><Power /></span><div><strong>Kill-Switch de disparos</strong><p>{killAtivo ? "A automação está habilitada para demonstração." : "Os disparos estão pausados localmente."}</p></div></div>
      {confirmKill ? <div className="wc-inline-confirm" role="alert"><span>Tem certeza que deseja pausar os disparos?</span><button type="button" className="secondary-button" onClick={() => setConfirmKill(false)}>Cancelar</button><button type="button" className="primary-button" onClick={pausar}>Pausar agora</button></div> : <button type="button" className={killAtivo ? "secondary-button" : "primary-button"} onClick={toggleKill}>{killAtivo ? "Pausar disparos" : "Reativar disparos"}</button>}
    </section>

    <form className="wc-settings" onSubmit={salvarParametros}>
      <header><div><p className="eyebrow">Régua de cobrança</p><h2>Parâmetros globais</h2></div><span><Check /> Meta Cloud API: Conectado</span></header>
      <div className="wc-settings-grid">
        <label>Início da janela<input type="time" value={inicio} onChange={event => setInicio(event.target.value)} /></label>
        <label>Fim da janela<input type="time" value={fim} onChange={event => setFim(event.target.value)} /></label>
        <label>Multa (%)<input type="number" min="0" step="0.01" value={multa} onChange={event => setMulta(event.target.value)} /></label>
        <label>Modalidade de juros<select value={modoJuros} onChange={event => setModoJuros(event.target.value)}><option value="diario">Diária</option><option value="fixa">Fixa</option></select></label>
        <label>Valor dos juros<input type="number" min="0" step="0.001" value={juros} onChange={event => setJuros(event.target.value)} /></label>
        <label>Origem da regra<select value={origem} onChange={event => setOrigem(event.target.value)}><option value="padrao">Padrão</option><option value="clausula">Cláusula contratual</option></select></label>
      </div>
      <footer><p>{inicio}–{fim} · Multa {multa}% · Juros {juros}</p><button className="primary-button" type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Salvar alterações"}</button></footer>
      {salvo && <div className="wc-success" role="status"><Check />{salvo}</div>}
    </form>

    <div className="wc-editor-grid">
      <section className="wc-panel wc-editor">
        <header><div><p className="eyebrow">Mensagens</p><h2>Editar template</h2></div><button type="button" className="secondary-button" onClick={() => setModal(true)}>Modelos salvos</button></header>
        <div className="wc-category-tabs" aria-label="Categoria">{(["LOCATARIO", "DESPESA"] as Category[]).map(value => <button type="button" key={value} aria-pressed={categoria === value} onClick={() => escolherCategoria(value)}>{value === "LOCATARIO" ? "Locatário" : "Despesa"}</button>)}</div>
        <label className="wc-field">Tipo de mensagem<select value={tipo} onChange={event => escolherTipo(event.target.value as TemplateKey)}>{TYPES[categoria].map(option => <option value={option.key} key={option.key}>{option.label}</option>)}</select></label>
        <div className="wc-variables"><span>Variáveis</span><div>{VARIABLES.map(variable => <button type="button" key={variable} onClick={() => inserirVariavel(variable)}>{variable}</button>)}</div></div>
        <label className="wc-field">Texto da mensagem<textarea ref={textareaRef} value={texto} onChange={event => setTexto(event.target.value)} rows={8} /><small>{texto.length} caracteres</small></label>
        <button type="button" className="primary-button" onClick={() => { setEditingId(null); setNomeDraft(""); setModal(true); }}>Salvar rascunho atual</button>
      </section>
      <section className="wc-panel wc-preview">
        <header><div><p className="eyebrow">Prévia</p><h2>Conversa simulada</h2></div><Eye /></header>
        <div className="wc-phone"><div className="wc-phone-bar"><span className="wc-avatar"><MessageCircle /></span><div><strong>Mariana Alves</strong><small>online</small></div></div><div className="wc-chat"><article><p>{preview}</p><p>{FOOTER}</p><time>09:41 ✓✓</time></article></div></div>
        <div className="wc-detected"><strong>Variáveis detectadas</strong>{detected.length ? <div>{detected.map(variable => <span key={variable}>{variable}</span>)}</div> : <p>Nenhuma variável encontrada no texto.</p>}</div>
      </section>
    </div>

    <section className="wc-summary" aria-label="Resumo dos disparos">
      {[{ label: "Agendadas", value: QUEUE.filter(item => item.status === "AGENDADA").length, tone: "blue" }, { label: "Enviadas", value: QUEUE.filter(item => item.status === "ENVIADA").length, tone: "amber" }, { label: "Entregues", value: QUEUE.filter(item => item.status === "ENTREGUE").length, tone: "green" }, { label: "Canceladas (pagas)", value: QUEUE.filter(item => item.status === "CANCELADO").length, tone: "red" }].map(item => <article className={item.tone} key={item.label}><small>{item.label}</small><strong>{item.value}</strong></article>)}
    </section>

    <section className="wc-audit">
      <header><div><p className="eyebrow">Observabilidade</p><h2>Fila de auditoria</h2></div><button type="button" className="secondary-button" onClick={() => { setBusca(""); setFiltroStatus("Todos"); setPagina(1); }}><RotateCcw />Limpar</button></header>
      <div className="wc-filters"><label><Search /><input value={busca} onChange={event => { setBusca(event.target.value); setPagina(1); }} placeholder="Contrato, imóvel, unidade ou locatário" /></label><select value={filtroStatus} onChange={event => { setFiltroStatus(event.target.value); setPagina(1); }}><option>Todos</option><option>Agendada</option><option>Enviada</option><option>Entregue</option><option>Cancelado (pago)</option></select></div>
      {aviso && <div className="wc-notice" role="status"><AlertTriangle />{aviso}</div>}
      <div className="wc-table-wrap"><table><thead><tr><th>ID</th><th>Contrato / unidade</th><th>Locatário</th><th>Tipo</th><th>Agendamento</th><th>Status</th><th /></tr></thead><tbody>{pageItems.map(item => <tr key={item.id}><td data-label="ID"><strong>{item.id}</strong></td><td data-label="Contrato / unidade"><strong>{item.contrato}</strong><small>{item.unidade}</small></td><td data-label="Locatário"><strong>{item.locatario}</strong><small>{item.telefone}</small></td><td data-label="Tipo">{TYPES[item.tipo === "DESPESA_PENDENTE" || item.tipo === "DESPESA_VENCIDA" ? "DESPESA" : "LOCATARIO"].find(option => option.key === item.tipo)?.label ?? item.tipo}</td><td data-label="Agendamento">{item.data}</td><td data-label="Status"><span className={`wc-badge ${item.status.toLowerCase()}`}>{item.status === "CANCELADO" ? "CANCELADO (PAGO)" : item.status}</span></td><td data-label="Ação"><button type="button" className="wc-resend" disabled={validando === item.id || item.status === "AGENDADA" || item.status === "CANCELADO"} onClick={() => reenviar(item.id)}>{validando === item.id ? "Validando…" : "Reenviar"}</button></td></tr>)}{!pageItems.length && <tr><td colSpan={7} className="wc-empty">Nenhum resultado encontrado para os filtros informados.</td></tr>}</tbody></table></div>
      <footer className="wc-pagination"><span>{filtrados.length ? `${(pagina - 1) * 5 + 1}–${Math.min(pagina * 5, filtrados.length)} de ${filtrados.length}` : "0 registros"}</span><div><button type="button" className="secondary-button" disabled={pagina <= 1} onClick={() => setPagina(value => value - 1)}>Anterior</button><button type="button" className="secondary-button" disabled={pagina >= pages} onClick={() => setPagina(value => value + 1)}>Próxima</button></div></footer>
    </section>

    {modal && <div className="wc-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !confirmText && !confirmDelete) setModal(false); }}><div className="wc-modal" role="dialog" aria-modal="true" aria-labelledby="draft-title"><header><div><p className="eyebrow">Rascunhos</p><h2 id="draft-title">Modelos salvos</h2></div><button type="button" className="close-button" aria-label="Fechar" onClick={() => setModal(false)}><X /></button></header>
      <form className="wc-draft-save" onSubmit={saveDraft}><label>Nome do rascunho<input value={nomeDraft} maxLength={60} onChange={event => setNomeDraft(event.target.value)} placeholder="Ex.: Cobrança padrão T-2" /></label><button type="submit" className="primary-button"><Save />Salvar</button></form>
      {confirmText && <div className="wc-confirm-inline" role="alert"><span>{confirmText}</span>{editingId ? <><button type="button" className="secondary-button" onClick={() => setConfirmText("")}>Cancelar</button><button type="button" className="primary-button" onClick={confirmEdit}>Confirmar</button></> : <button type="button" className="secondary-button" onClick={() => setConfirmText("")}>Entendi</button>}</div>}
      <div className="wc-draft-filters"><button type="button" aria-pressed={draftFilter === "Todos"} onClick={() => setDraftFilter("Todos")}>Todos</button><button type="button" aria-pressed={draftFilter === "Locatário"} onClick={() => setDraftFilter("Locatário")}>Locatário</button><button type="button" aria-pressed={draftFilter === "Despesa"} onClick={() => setDraftFilter("Despesa")}>Despesa</button></div>
      <div className="wc-draft-list">{draftRows.map(draft => <article key={draft.id}><div><strong>{draft.nome}</strong><small>{TYPES[draft.categoria].find(option => option.key === draft.tipo)?.label} · {new Intl.DateTimeFormat("pt-BR").format(new Date(draft.criadoEm))}</small><p>{draft.texto}</p></div><div><button type="button" className="secondary-button" onClick={() => restaurar(draft)}><RotateCcw />Restaurar</button><button type="button" className="secondary-button" aria-label={`Editar ${draft.nome}`} onClick={() => editar(draft)}><Pencil /></button><button type="button" className="secondary-button" aria-label={`Excluir ${draft.nome}`} onClick={() => setConfirmDelete(draft)}><Trash2 /></button></div></article>)}{!draftRows.length && <div className="wc-empty">Nenhum rascunho encontrado.</div>}</div>
    </div></div>}
    {confirmDelete && <div className="wc-alert-layer" role="presentation"><div className="wc-alert" role="alertdialog" aria-modal="true" aria-labelledby="delete-title"><TriangleIcon /><h2 id="delete-title">Excluir rascunho</h2><p>tem certeza que deseja deletar este rascunho: {confirmDelete.nome} ?</p><footer><button type="button" className="secondary-button" onClick={() => setConfirmDelete(null)}>Cancelar</button><button type="button" className="primary-button" onClick={() => { persistDrafts(rascunhos.filter(item => item.id !== confirmDelete.id)); setConfirmDelete(null); }}>Deletar</button></footer></div></div>}
  </section>;
}

function TriangleIcon() { return <span className="wc-alert-icon"><AlertTriangle /></span>; }
