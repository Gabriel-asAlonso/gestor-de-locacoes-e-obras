"use client";

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, CircleHelp, LoaderCircle, MessageCircle, Send, ShieldAlert, Upload, X } from 'lucide-react';
import { apiClient } from '../../services/auth.service';
import { downloadPropertyRegistrationTemplate } from './assistant-templates';
import './assistant-widget.css';

type Destination = { page: string; module: string };
type OperationProposal = { token: string; title: string; fields: Array<{ label: string; value: string }> };
type RegistrationTemplate = { resource: string; title: string };
type SpreadsheetUpdate = { resource: string };
type PropertyImageProposal = {
  token: string; fileName: string; mimeType: string; size: number;
  propertyId: string; propertyName: string; propertyAddress: string;
};
type StagedPropertyImage = {
  token: string; fileName: string; mimeType: string; size: number; previewUrl: string;
};
type SpreadsheetUpload = 'auto' | 'properties' | { resource: string; mode: 'create' | 'update'; context?: string };
type ExpenseExtraction = {
  tipoDocumento: string; fornecedorNome: string | null; valor: string | null; vencimento: string | null;
  competencia: string | null; descricao: string | null; numeroDocumento: string | null;
  confianca: 'alta' | 'media' | 'baixa'; observacoes: string | null;
};
type ExpenseSuggestion = {
  fornecedorId: string | null; categoriaId: string | null; descricao: string;
  valor: string; vencimento: string; competencia: string; numeroDocumento: string;
};
type ExpenseReviewData = {
  fileName: string; confianca: 'alta' | 'media' | 'baixa';
  fornecedor: { id: string; nome: string } | null;
  fornecedores: Array<{ id: string; nome: string }>;
  categorias: Array<{ id: string; nome: string }>;
  suggestion: ExpenseSuggestion;
};
type ExtractResponse = {
  ok: boolean; message?: string; extraction?: ExpenseExtraction;
  fornecedor?: { id: string; nome: string } | null;
  fornecedores?: Array<{ id: string; nome: string }>;
  categorias?: Array<{ id: string; nome: string }>;
  suggestion?: ExpenseSuggestion;
};
type ExpensePrepareInput = {
  fornecedorId: string; categoriaId: string; descricao: string; valor: string;
  vencimento: string; competencia?: string; numeroDocumento?: string;
};
type RegistrationForm = {
  token: string;
  title: string;
  fields: Array<{ key: string; label: string; required: boolean; kind: 'string' | 'number' | 'boolean' }>;
};
type RegistrationError = { line: number; message: string };
type RegistrationProgress = {
  done: boolean; processed: number; total: number; created: number; updated: number; failed: number; errors: RegistrationError[];
};
type RegistrationPreview = {
  resource: string;
  mode: 'create' | 'update';
  unchanged: number;
  title: string;
  token: string | null;
  fileName: string;
  columns: string[];
  rows: Array<{ line: number; values: string[] }>;
  rowCount: number;
  validCount: number;
  errors: RegistrationError[];
  ignoredColumns: string[];
  result?: RegistrationProgress;
};
type AssistantMessage = {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  imagePreviewUrl?: string;
  imageFileName?: string;
  question?: string;
  steps?: string[];
  destination?: Destination | null;
  sourceTitle?: string | null;
  offerHumanHelp?: boolean;
  escalationSent?: boolean;
  teamReply?: boolean;
  actionDraft?: PropertyActionDraft | null;
  actionProposal?: PropertyCreateProposal | null;
  operationProposal?: OperationProposal | null;
  portfolioActionDraft?: PortfolioActionDraft | null;
  portfolioActionProposal?: PortfolioCreateProposal | null;
  propertyTemplateRequested?: boolean;
  registrationTemplate?: RegistrationTemplate;
  spreadsheetUpdate?: SpreadsheetUpdate;
  propertyImageProposal?: PropertyImageProposal;
  propertyImageStatus?: 'completed' | 'cancelled' | 'replaced' | 'reviewing';
  registrationForm?: RegistrationForm;
  registrationPreview?: RegistrationPreview;
  incomeReport?: RentalIncomeReport | null;
  financialReport?: FinancialReport | null;
  cashflowReport?: CashflowReport | null;
  portfolioPositionReport?: PortfolioPositionReport | null;
  workCostReport?: WorkCostReport | null;
  expenseReview?: ExpenseReviewData | null;
  spreadsheetPreview?: SpreadsheetImportPreview | null;
  propertyImportPreview?: PropertyBatchImportPreview | null;
  propertyImportStatus?: 'completed';
  spreadsheetStatus?: 'completed';
  actionStatus?: 'completed' | 'cancelled' | 'editing';
};
type PropertyActionDraft = {
  kind: 'property.create';
  step: 'nome' | 'endereco' | 'carteira' | 'correcao';
  fields: { nome: string | null; endereco: string | null; carteiraNome: string | null };
};
type PropertyCreateProposal = {
  operation: 'property.create';
  payload: { carteiraId: string; nome: string; endereco: string; tipo: string };
  confirmationToken: string;
  summary: string;
  draft: PropertyActionDraft;
};
type PortfolioActionDraft = {
  kind:'portfolio.create'; step:'nome'|'titularNome'|'titularDocumento'|'correcao';
  fields:{nome:string|null;titularNome:string|null;titularDocumento:string|null};
};
type PortfolioCreateProposal = {
  operation:'portfolio.create'; payload:{nome:string;titularNome:string;titularDocumento:string;gestorDescricao:string|null;descricao:string|null;observacoes:string|null};
  confirmationToken:string; summary:string; draft:PortfolioActionDraft;
};
type RentalIncomeDraft = { kind: 'report.rental-income'; propertyName: string | null; startMonth: string | null; endMonth: string | null };
type RentalIncomeReport = {
  propertyName: string; startMonth: string; endMonth: string; rentBilled: string;
  receiptsOnPropertyCharges: string; rentDirectlyAllocated: string; chargeCount: number; receiptCount: number;
  monthly: Array<{ month: string; rentBilled: string; receipts: string; rentDirectlyAllocated: string }>;
};
type FinancialReport = {
  kind: 'recebiveis' | 'pagaveis'; title: string; reference: string;
  total: string; overdue: string; dueSoon: string; count: number; overdueCount: number;
  top: Array<{ codigo: string; descricao: string; parte: string; vencimento: string; saldo: string; status: string }>;
};
type CashflowReport = {
  startMonth: string; endMonth: string; inflow: string; outflow: string; net: string;
  receiptCount: number; paymentCount: number;
  monthly: Array<{ month: string; inflow: string; outflow: string; net: string }>;
};
type PortfolioPositionReport = {
  reference: string; total: string; overdue: string; count: number;
  portfolios: Array<{ carteira: string; total: string; overdue: string; dueSoon: string; count: number }>;
};
type WorkCostReport = {
  workTitle: string; equipeCusto: string; contratado: string; pago: string; pendente: string;
  aportesRecebidos: string; ajustesLiquidos: string; caixaDisponivel: string;
};
type SpreadsheetImportPreview = {
  previewHash: string; fileName: string; fileSize: number; selectedWorkTitle: string; detectedWorkTitle: string;
  eligible: boolean; alreadyApplied: boolean; blockedReason: string | null; paymentCount: number; supplierCount: number;
  totalPaid: string; dateRange: { from: string; to: string };
  sheets: Array<{ name: string; payments: number; totalPaid: string; inferredSupplierRows: number[]; blockingRows: number[] }>;
  excludedSheets: Array<{ name: string; amountRows: number; reason: string }>;
  suppliers: Array<{ name: string; payments: number; totalPaid: string; firstPayment: string; lastPayment: string }>;
  workOptions: Array<{ id: string; title: string }>;
  reviewNotes: string[];
};
type PropertyBatchImportPreview = {
  previewHash:string; fileName:string; fileSize:number; eligible:boolean; rowCount:number; validCount:number;
  blockedReason:string|null; errors:Array<{row:number;message:string}>;
  properties:Array<{row:number;nome:string;endereco:string;carteira:string;tipo:string}>;
};
type UploadedSpreadsheetPreview =
  | { kind: 'registration'; preview: RegistrationPreview }
  | { kind: 'properties'; preview: PropertyBatchImportPreview }
  | { kind: 'payments'; preview: SpreadsheetImportPreview };
type ChatResult = {
  answer: string;
  destination: Destination | null;
  sourceTitle: string | null;
  offerHumanHelp: boolean;
  actionDraft?: PropertyActionDraft | null;
  actionProposal?: PropertyCreateProposal | null;
  operationProposal?: OperationProposal | null;
  keepPendingProposal?: boolean;
  portfolioActionDraft?: PortfolioActionDraft | null;
  portfolioActionProposal?: PortfolioCreateProposal | null;
  propertyTemplateRequested?: boolean;
  registrationTemplate?: RegistrationTemplate;
  spreadsheetUpdate?: SpreadsheetUpdate;
  registrationForm?: RegistrationForm;
  reportDraft?: RentalIncomeDraft | null;
  incomeReport?: RentalIncomeReport | null;
  financialReport?: FinancialReport | null;
  cashflowReport?: CashflowReport | null;
  portfolioPositionReport?: PortfolioPositionReport | null;
  workCostReport?: WorkCostReport | null;
  propertyImageProposal?: PropertyImageProposal;
};
type Props = { screen: string; module: string; permissions: readonly string[]; userId: string; onNavigate: (destination: Destination) => void };

const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

const WELCOME_CONTENT = 'Olá! Sou o assistente do sistema. Posso consultar seus dados, preparar cadastros e alterações para você revisar, gerar relatórios e analisar planilhas. A conversa e os dados necessários para responder podem ser processados por um serviço de IA externo.';
const makeWelcome = (): AssistantMessage => ({ id: 'welcome', role: 'assistant', content: WELCOME_CONTENT });
const CONVERSATION_LIMIT = 50;
const conversationKey = (userId: string) => `assistente:conversa:${userId}`;
const repliesSeenKey = (userId: string) => `assistente:respostas-vistas:${userId}`;

type MyEscalation = { id: string; question: string; answer: string | null; status: string };

function loadSeenReplies(userId: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(repliesSeenKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}

/** Keeps only the final, serializable parts of a message. Pending proposals, uploads and blob previews
 * carry tokens/object URLs that do not survive a reload, so they are dropped from what we persist. */
function toStoredMessage(message: AssistantMessage): AssistantMessage {
  const {
    imagePreviewUrl, operationProposal, actionDraft, actionProposal, portfolioActionDraft, portfolioActionProposal,
    propertyTemplateRequested, registrationTemplate, spreadsheetUpdate, propertyImageProposal, registrationForm,
    registrationPreview, spreadsheetPreview, propertyImportPreview, expenseReview, ...rest
  } = message;
  return rest;
}

/** Restores a saved conversation for this tab session, validating the untrusted stored shape. */
function loadConversation(userId: string): AssistantMessage[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(conversationKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const messages = parsed.filter((message): message is AssistantMessage =>
      Boolean(message) && typeof message === 'object'
      && typeof (message as AssistantMessage).id === 'string'
      && ((message as AssistantMessage).role === 'user' || (message as AssistantMessage).role === 'assistant')
      && typeof (message as AssistantMessage).content === 'string');
    return messages.length ? messages : null;
  } catch { return null; }
}

/** Reads a Server-Sent Events body frame by frame, calling back with each event name and parsed data. */
async function readEventStream(response: Response, onEvent: (event: string, data: unknown) => void) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('O assistente não retornou conteúdo.');
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary: number;
    while ((boundary = buffer.indexOf('\n\n')) >= 0) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      let event = 'message';
      const data: string[] = [];
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (!data.length) continue;
      const text = data.join('\n');
      let parsed: unknown = text;
      try { parsed = JSON.parse(text); } catch { /* keep raw text */ }
      onEvent(event, parsed);
    }
  }
}

function RegistrationFields({ form, disabled, onReview }: {
  form: RegistrationForm;
  disabled: boolean;
  onReview: (data: Record<string, string | number | boolean>) => void;
}) {
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filled = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.fields.flatMap<[string, string | number | boolean]>(field => {
      const value = String(filled.get(field.key) ?? '').trim();
      if (!value) return [];
      if (field.kind === 'boolean') return [[field.key, value === 'true']];
      if (field.kind === 'number') return [[field.key, Number(value)]];
      return [[field.key, value]];
    }));
    onReview(data);
  }
  return <form className="assistant-action-proposal assistant-registration-form" aria-label={form.title} onSubmit={review}>
    <strong>{form.title}</strong>
    {form.fields.map(field => <label key={field.key}>
      <span>{field.label}{field.required ? '' : ' (opcional)'}</span>
      {field.kind === 'boolean'
        ? <select name={field.key} required={field.required} defaultValue="" disabled={disabled}><option value="">Selecione</option><option value="true">Sim</option><option value="false">Não</option></select>
        : <input name={field.key} type={field.kind === 'number' ? 'number' : 'text'} step={field.kind === 'number' ? 'any' : undefined} maxLength={1500} required={field.required} disabled={disabled} />}
    </label>)}
    <div><button type="submit" className="assistant-confirm-button" disabled={disabled}>Revisar cadastro</button></div>
  </form>;
}

function ExpenseReviewForm({ review, disabled, onPrepare }: {
  review: ExpenseReviewData;
  disabled: boolean;
  onPrepare: (data: ExpensePrepareInput) => void;
}) {
  const suggestion = review.suggestion;
  const canSubmit = review.fornecedores.length > 0 && review.categorias.length > 0;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filled = new FormData(event.currentTarget);
    const value = (key: string) => String(filled.get(key) ?? '').trim();
    onPrepare({
      fornecedorId: value('fornecedorId'), categoriaId: value('categoriaId'), descricao: value('descricao'),
      valor: value('valor'), vencimento: value('vencimento'),
      competencia: value('competencia') || undefined, numeroDocumento: value('numeroDocumento') || undefined,
    });
  }
  return <form className="assistant-action-proposal assistant-registration-form assistant-expense-review" aria-label="Revisar despesa extraída da nota" onSubmit={submit}>
    <strong>Dados extraídos de {review.fileName}</strong>
    <span className={`assistant-confianca assistant-confianca-${review.confianca}`}>Confiança da leitura: {review.confianca}</span>
    <p className="assistant-expense-note">Revise e ajuste os campos. Nada será lançado até você confirmar.</p>
    <label><span>Fornecedor</span>
      <select name="fornecedorId" required defaultValue={suggestion.fornecedorId ?? ''} disabled={disabled}>
        <option value="">Selecione</option>
        {review.fornecedores.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.nome}</option>)}
      </select>
    </label>
    {review.fornecedores.length > 0 && !review.fornecedor && <small>Não encontrei um fornecedor com esse nome{review.suggestion ? '' : ''}. Escolha o correto na lista.</small>}
    <label><span>Categoria</span>
      <select name="categoriaId" required defaultValue={suggestion.categoriaId ?? ''} disabled={disabled}>
        <option value="">Selecione</option>
        {review.categorias.map(category => <option key={category.id} value={category.id}>{category.nome}</option>)}
      </select>
    </label>
    <label><span>Descrição</span><input name="descricao" maxLength={500} required defaultValue={suggestion.descricao} disabled={disabled} /></label>
    <label><span>Valor (R$)</span><input name="valor" required inputMode="decimal" placeholder="0.00" pattern="\d+([.]\d{1,2})?" defaultValue={suggestion.valor} disabled={disabled} /></label>
    <label><span>Vencimento</span><input name="vencimento" type="date" required defaultValue={suggestion.vencimento} disabled={disabled} /></label>
    <label><span>Competência (opcional)</span><input name="competencia" placeholder="AAAA-MM" pattern="\d{4}-\d{2}" defaultValue={suggestion.competencia} disabled={disabled} /></label>
    <input type="hidden" name="numeroDocumento" defaultValue={suggestion.numeroDocumento} />
    {!canSubmit && <p className="assistant-import-blocked">Para lançar pela nota, é preciso ter fornecedores e categorias cadastrados e permissão para consultá-los. Cadastre-os e tente novamente.</p>}
    <div><button type="submit" className="assistant-confirm-button" disabled={disabled || !canSubmit}>{disabled ? <LoaderCircle className="assistant-spin" aria-hidden="true" /> : 'Preparar lançamento'}</button></div>
  </form>;
}

function downloadImportCsv(rows: string[][], fileName: string) {
  const quote = (value: string) => {
    const safe = /^[=+\-@]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = '\uFEFF' + rows.map(row => row.map(quote).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ImportIssues({ errors }: { errors: RegistrationError[] }) {
  if (!errors.length) return null;
  return <details className="assistant-import-warning">
    <summary>{errors.length.toLocaleString('pt-BR')} linhas com problemas</summary>
    {errors.slice(0, 30).map(issue=><p key={issue.line}>Linha {issue.line}: {issue.message}</p>)}
    {errors.length > 30 && <button type="button" className="assistant-download-review" onClick={() =>
      downloadImportCsv([['Linha','Problema'], ...errors.map(item => [String(item.line), item.message])], 'erros-da-planilha.csv')
    }>Baixar todos os erros (CSV)</button>}
  </details>;
}

export function AssistantWidget({ screen, module, permissions, userId, onNavigate }: Props) {
  const [open,setOpen]=useState(false);
  const [messages,setMessages]=useState<AssistantMessage[]>(()=>loadConversation(userId)??[makeWelcome()]);
  const [draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [confirming,setConfirming]=useState<AssistantMessage|null>(null);
  const [confirmationSummary,setConfirmationSummary]=useState('');
  const [confirmationScreen,setConfirmationScreen]=useState('');
  const [sendingEscalation,setSendingEscalation]=useState(false);
  const [actionDraft,setActionDraft]=useState<PropertyActionDraft|null>(null);
  const [portfolioActionDraft,setPortfolioActionDraft]=useState<PortfolioActionDraft|null>(null);
  const [reportDraft,setReportDraft]=useState<RentalIncomeDraft|null>(null);
  const [selectedSpreadsheet,setSelectedSpreadsheet]=useState<File|null>(null);
  const [stagedImage,setStagedImage]=useState<StagedPropertyImage|null>(null);
  const [stagingImage,setStagingImage]=useState(false);
  const [importingMessageId,setImportingMessageId]=useState<string|null>(null);
  const [executingActionId,setExecutingActionId]=useState<string|null>(null);
  const canAttachPropertyImage=permissions.includes('imoveis:ler')&&permissions.includes('imoveis:editar');
  const canAnalyzeDocuments=permissions.includes('despesas:criar');
  const messagesRef=useRef<HTMLDivElement>(null);
  const inputRef=useRef<HTMLTextAreaElement>(null);
  const launcherRef=useRef<HTMLButtonElement>(null);
  const spreadsheetInputRef=useRef<HTMLInputElement>(null);
  const imageInputRef=useRef<HTMLInputElement>(null);
  const documentInputRef=useRef<HTMLInputElement>(null);
  const imagePreviewsRef=useRef(new Set<string>());
  const abortRef=useRef<AbortController|null>(null);
  const uploadModeRef=useRef<SpreadsheetUpload>('auto');
  const wasOpen=useRef(false);
  const seenRepliesRef=useRef<Set<string>>(loadSeenReplies(userId));

  useEffect(()=>()=>{for(const url of imagePreviewsRef.current)URL.revokeObjectURL(url);imagePreviewsRef.current.clear();},[]);

  useEffect(()=>{
    if(typeof window==='undefined')return;
    try{
      const onlyWelcome=messages.length===1&&messages[0]?.id==='welcome';
      if(onlyWelcome)window.sessionStorage.removeItem(conversationKey(userId));
      else window.sessionStorage.setItem(conversationKey(userId),JSON.stringify(messages.slice(-CONVERSATION_LIMIT).map(toStoredMessage)));
    }catch{/* armazenamento cheio ou desativado: a conversa segue só em memória */}
  },[messages,userId]);

  useEffect(()=>{ if(open) messagesRef.current?.scrollTo({top:messagesRef.current.scrollHeight,behavior:'smooth'}); },[messages,open,busy,confirming]);
  useEffect(()=>{
    if(!open){if(wasOpen.current)launcherRef.current?.focus();wasOpen.current=false;return;}
    wasOpen.current=true;
    const frame=window.requestAnimationFrame(()=>inputRef.current?.focus());
    return()=>window.cancelAnimationFrame(frame);
  },[open]);
  useEffect(()=>{
    if(!open)return;
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);setConfirming(null);}};
    document.addEventListener('keydown',onKey);
    return()=>document.removeEventListener('keydown',onKey);
  },[open]);
  useEffect(()=>{
    if(!open)return;
    let active=true;
    async function syncReplies(){
      try{
        const mine=await apiClient.request<{data:MyEscalation[]}>('/assistant/escalations/mine');
        if(!active)return;
        const seen=seenRepliesRef.current;
        const fresh=mine.data.filter(item=>item.status==='resolvida'&&item.answer&&!seen.has(item.id));
        if(!fresh.length)return;
        for(const item of fresh)seen.add(item.id);
        try{window.sessionStorage.setItem(repliesSeenKey(userId),JSON.stringify([...seen]));}catch{/* armazenamento indisponível */}
        setMessages(current=>{
          const existing=new Set(current.map(message=>message.id));
          const additions=fresh.filter(item=>!existing.has(`resposta:${item.id}`))
            .map(item=>({id:`resposta:${item.id}`,role:'assistant' as const,content:item.answer as string,question:item.question,teamReply:true}));
          return additions.length?[...current,...additions]:current;
        });
      }catch{/* consulta de respostas falhou: tenta de novo no próximo ciclo */}
    }
    void syncReplies();
    const timer=window.setInterval(()=>void syncReplies(),30_000);
    return()=>{active=false;window.clearInterval(timer);};
  },[open,userId]);

  async function sendQuestion(value: string) {
    const question=value.trim()||(stagedImage?'Quero anexar esta imagem a um imóvel.':'');
    if(!question||busy||stagingImage||executingActionId||question.length>1200) return;
    const pending = messages.findLast(message => message.operationProposal);
    const pendingImage = messages.findLast(message => message.propertyImageProposal && !['completed','cancelled','replaced'].includes(message.propertyImageStatus??''));
    const imageToken = stagedImage?.token ?? pendingImage?.propertyImageProposal?.token;
    const imagePreviewUrl = stagedImage?.previewUrl ?? pendingImage?.imagePreviewUrl;
    const history=messages.filter(message=>message.id!=='welcome').slice(-6).map(message=>({role:message.role,content:message.content.slice(0,900)}));
    const userMessage: AssistantMessage={id:newId(),role:'user',content:question,question,imagePreviewUrl:imageToken?imagePreviewUrl:undefined,imageFileName:stagedImage?.fileName??pendingImage?.propertyImageProposal?.fileName};
    setMessages(current=>[...current,userMessage]);
    if(pendingImage&&!stagedImage)setMessages(current=>current.map(message=>message.id===pendingImage.id?{...message,propertyImageStatus:'reviewing'}:message));
    setDraft('');setError('');setBusy(true);
    try {
      const latestImport = messages.findLast(message => message.registrationPreview);
      const preview = latestImport?.registrationPreview;
      const spreadsheetContext = preview ? {
        title: preview.title, fileName: preview.fileName, mode: preview.mode,
        rowCount: preview.rowCount, validCount: preview.validCount, unchanged: preview.unchanged,
        columns: preview.columns.filter(column => !/cpf|cnpj|documento|e-?mail/i.test(column)),
        rows: preview.rows.map(row => ({
          line: row.line,
          values: preview.columns.flatMap((column, index) =>
            /cpf|cnpj|documento|e-?mail/i.test(column) ? [] : [row.values[index] ?? '']),
        })),
        ...(preview.result?.done ? { result: { created: preview.result.created, updated: preview.result.updated, failed: preview.result.failed } } : {}),
      } : undefined;
      const controller=new AbortController();
      abortRef.current=controller;
      setProgress('Conectando ao assistente…');
      const stream=await apiClient.requestStream('/assistant/chat/stream',{method:'POST',signal:controller.signal,body:JSON.stringify({question,screen,history,actionDraft,portfolioActionDraft,reportDraft,pendingOperationToken:pending?.operationProposal?.token,imageAttachmentToken:imageToken,spreadsheetContext})});
      let received: ChatResult|null=null;
      const steps: string[]=[];
      await readEventStream(stream,(event,data)=>{
        if(event==='progress'){
          if(data&&typeof data==='object'){
            const step=data as {label?:unknown;detail?:unknown};
            if(typeof step.label==='string') setProgress(step.label);
            if(typeof step.detail==='string'&&!steps.includes(step.detail)) steps.push(step.detail);
          }
        }
        else if(event==='result') received=data as ChatResult;
        else if(event==='error') throw new Error(data&&typeof data==='object'&&'message' in data?String((data as {message:unknown}).message):'Falha no atendimento.');
      });
      if(!received) throw new Error('O assistente não retornou uma resposta.');
      const response=received as ChatResult;
      setActionDraft(response.actionDraft??null);
      setPortfolioActionDraft(response.portfolioActionDraft??null);
      setReportDraft(response.reportDraft??null);
      setMessages(current=>[
        ...current.map(message => message.id === pending?.id && (!response.keepPendingProposal || response.operationProposal)
          ? { ...message, operationProposal: null }
          : message.propertyImageProposal && !['completed','cancelled','replaced'].includes(message.propertyImageStatus??'') && response.propertyImageProposal
            ? { ...message, propertyImageStatus: 'replaced' as const }
            : message),
        {id:newId(),role:'assistant',content:response.answer,question,steps:steps.length?steps:undefined,imagePreviewUrl:response.propertyImageProposal?imagePreviewUrl:undefined,imageFileName:response.propertyImageProposal?.fileName,destination:response.destination,sourceTitle:response.sourceTitle,offerHumanHelp:response.offerHumanHelp,actionDraft:response.actionDraft??null,actionProposal:response.actionProposal??null,portfolioActionDraft:response.portfolioActionDraft??null,portfolioActionProposal:response.portfolioActionProposal??null,propertyTemplateRequested:response.propertyTemplateRequested??false,registrationTemplate:response.registrationTemplate,spreadsheetUpdate:response.spreadsheetUpdate,propertyImageProposal:response.propertyImageProposal,registrationForm:response.registrationForm,incomeReport:response.incomeReport??null,financialReport:response.financialReport??null,cashflowReport:response.cashflowReport??null,portfolioPositionReport:response.portfolioPositionReport??null,workCostReport:response.workCostReport??null,operationProposal:response.operationProposal??null},
      ]);
      if(response.propertyImageProposal)setStagedImage(null);
    } catch (cause) {
      if (abortRef.current?.signal.aborted) {
        setMessages(current=>[...current,{id:newId(),role:'assistant',content:'Consulta interrompida. Você pode perguntar de novo quando quiser.',question}]);
      } else {
        setMessages(current=>[...current,{id:newId(),role:'assistant',content:'Não consegui consultar a ajuda agora. Você pode tentar novamente ou pedir ajuda à equipe.',question,offerHumanHelp:true}]);
        setError(cause instanceof Error?cause.message:'Não foi possível conectar ao assistente.');
      }
    } finally { setBusy(false); setProgress(null); abortRef.current=null; }
  }

  async function stagePropertyImage(file: File) {
    setStagingImage(true);setError('');
    try {
      if(stagedImage) await apiClient.request('/assistant/property-images/cancel',{method:'POST',body:JSON.stringify({token:stagedImage.token})}).catch(()=>undefined);
      const pendingImage=messages.findLast(message=>message.propertyImageProposal&&!['completed','cancelled','replaced'].includes(message.propertyImageStatus??''));
      if(pendingImage?.propertyImageProposal){await apiClient.request('/assistant/property-images/cancel',{method:'POST',body:JSON.stringify({token:pendingImage.propertyImageProposal.token})}).catch(()=>undefined);setMessages(current=>current.map(message=>message.id===pendingImage.id?{...message,propertyImageStatus:'cancelled'}:message));}
      const form=new FormData();form.set('arquivo',file);
      const uploaded=await apiClient.request<Omit<StagedPropertyImage,'previewUrl'> & {expiresInSeconds:number}>('/assistant/property-images/stage',{method:'POST',timeoutMs:30_000,body:form});
      const previewUrl=URL.createObjectURL(file);imagePreviewsRef.current.add(previewUrl);
      setStagedImage({...uploaded,previewUrl});
    } catch(cause) { setError(cause instanceof Error?cause.message:'Não foi possível anexar a imagem.'); }
    finally { setStagingImage(false); }
  }

  async function discardStagedImage() {
    if(!stagedImage)return;
    const token=stagedImage.token;
    setStagedImage(null);
    try { await apiClient.request('/assistant/property-images/cancel',{method:'POST',body:JSON.stringify({token})}); }
    catch(cause) { setError(cause instanceof Error?cause.message:'A imagem temporária expirará automaticamente em alguns minutos.'); }
  }

  async function resolvePropertyImage(message: AssistantMessage, decision: 'confirm'|'cancel') {
    const proposal=message.propertyImageProposal;
    if(!proposal||executingActionId)return;
    setExecutingActionId(message.id);setError('');
    try {
      const result=await apiClient.request<{answer:string}>(`/assistant/property-images/${decision}`,{method:'POST',body:JSON.stringify({token:proposal.token})});
      setMessages(current=>current.map(item=>item.id===message.id?{...item,propertyImageStatus:decision==='confirm'?'completed':'cancelled',content:result.answer}:item));
    } catch(cause) { setError(cause instanceof Error?cause.message:'Não consegui concluir o anexo da imagem.'); }
    finally { setExecutingActionId(null); }
  }

  async function resolveOperation(message: AssistantMessage, decision: 'confirm' | 'cancel') {
    if (!message.operationProposal || busy || executingActionId) return;
    setExecutingActionId(message.id);
    setError('');
    try {
      const response = await apiClient.request<{ answer?: string }>('/assistant/operations/' + decision, {
        method: 'POST',
        body: JSON.stringify({ token: message.operationProposal.token }),
      });
      setMessages(current => current.map(item => item.id === message.id
        ? { ...item, operationProposal: null, content: response.answer ?? 'Solicitação cancelada.' }
        : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não consegui concluir a solicitação.');
    } finally {
      setExecutingActionId(null);
    }
  }

  async function prepareRegistration(message: AssistantMessage, data: Record<string, string | number | boolean>) {
    if (!message.registrationForm || busy || executingActionId) return;
    setExecutingActionId(message.id);
    setError('');
    try {
      const result = await apiClient.request<{ answer: string; operationProposal: OperationProposal }>('/assistant/registrations/prepare', {
        method: 'POST', body: JSON.stringify({ token: message.registrationForm.token, data }),
      });
      setMessages(current => current.map(item => item.id === message.id ? {
        ...item, content: result.answer, registrationForm: undefined, operationProposal: result.operationProposal,
      } : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não consegui preparar o cadastro.');
    } finally {
      setExecutingActionId(null);
    }
  }

  async function analyzeDocument(file: File) {
    if(busy||importingMessageId)return;
    setError('');setBusy(true);setProgress('Enviando o documento…');
    try {
      const form=new FormData();form.append('arquivo',file);
      const staged=await apiClient.request<{token:string;fileName:string}>('/assistant/documents/stage',{method:'POST',timeoutMs:30_000,body:form});
      setProgress('Lendo a nota com IA…');
      const result=await apiClient.request<ExtractResponse>('/assistant/documents/extract',{method:'POST',timeoutMs:60_000,body:JSON.stringify({token:staged.token})});
      const userMessage:AssistantMessage={id:newId(),role:'user',content:`Enviei a nota ${file.name}.`};
      if(!result.ok||!result.extraction||!result.suggestion){
        setMessages(current=>[...current,userMessage,{id:newId(),role:'assistant',content:result.message??'Não consegui ler os dados deste documento. Tente uma imagem mais nítida ou lance a despesa manualmente.'}]);
        return;
      }
      const review:ExpenseReviewData={fileName:staged.fileName??file.name,confianca:result.extraction.confianca,fornecedor:result.fornecedor??null,fornecedores:result.fornecedores??[],categorias:result.categorias??[],suggestion:result.suggestion};
      setMessages(current=>[...current,userMessage,{id:newId(),role:'assistant',content:'Li os dados da nota. Confira e ajuste antes de lançar — nada foi salvo ainda.',expenseReview:review}]);
    } catch(cause) {
      setError(cause instanceof Error?cause.message:'Não consegui analisar o documento.');
    } finally { setBusy(false);setProgress(null); }
  }

  async function prepareExpenseFromReview(message: AssistantMessage, data: ExpensePrepareInput) {
    if(!message.expenseReview||busy||executingActionId)return;
    setExecutingActionId(message.id);setError('');
    try {
      const result=await apiClient.request<{operationProposal:OperationProposal;answer:string}>('/assistant/documents/prepare',{method:'POST',body:JSON.stringify(data)});
      setMessages(current=>current.map(item=>item.id===message.id?{...item,content:result.answer,expenseReview:null,operationProposal:result.operationProposal}:item));
    } catch(cause) { setError(cause instanceof Error?cause.message:'Não consegui preparar a despesa. Confira os campos.'); }
    finally { setExecutingActionId(null); }
  }

  async function confirmPropertyAction(message: AssistantMessage) {
    const proposal=message.actionProposal;
    if(!proposal||executingActionId) return;
    setExecutingActionId(message.id);setError('');
    try {
      const created=await apiClient.request<{id:string;codigo:string;nome:string}>('/assistant/actions/property/create',{
        method:'POST',body:JSON.stringify({confirmationToken:proposal.confirmationToken}),
      });
      setMessages(current=>current.map(item=>item.id===message.id?{
        ...item,actionStatus:'completed',actionProposal:null,
        content:`Imóvel cadastrado com sucesso: ${created.nome} (código ${created.codigo}).`,
      }:item));
    } catch (cause) {
      setError(cause instanceof Error?cause.message:'Não foi possível cadastrar o imóvel. Confira os dados e as permissões da sua conta.');
    } finally { setExecutingActionId(null); }
  }

  async function confirmPortfolioAction(message: AssistantMessage) {
    const proposal=message.portfolioActionProposal;
    if(!proposal||executingActionId) return;
    setExecutingActionId(message.id);setError('');
    try {
      const created=await apiClient.request<{id:string;codigo:string;nome:string}>('/assistant/actions/portfolio/create',{
        method:'POST',body:JSON.stringify({confirmationToken:proposal.confirmationToken}),
      });
      setMessages(current=>current.map(item=>item.id===message.id?{
        ...item,actionStatus:'completed',portfolioActionProposal:null,
        content:`Carteira criada com sucesso: ${created.nome} (código ${created.codigo}).`,
      }:item));
      setPortfolioActionDraft(null);
    } catch(cause) {setError(cause instanceof Error?cause.message:'Não foi possível criar a carteira. Nenhum dado foi alterado.');}
    finally {setExecutingActionId(null);}
  }

  function revisePortfolioAction(message: AssistantMessage) {
    if(!message.portfolioActionProposal) return;
    setPortfolioActionDraft({...message.portfolioActionProposal.draft,step:'correcao'});
    setMessages(current=>current.map(item=>item.id===message.id?{
      ...item,actionStatus:'editing',portfolioActionProposal:null,portfolioActionDraft:{...message.portfolioActionProposal!.draft,step:'correcao'},
      content:'O que deseja corrigir? Diga o campo e o novo valor. Ainda não salvei a carteira.',
    }:item));
    inputRef.current?.focus();
  }

  function cancelPortfolioAction(message?: AssistantMessage) {
    setPortfolioActionDraft(null);
    if(message) setMessages(current=>current.map(item=>item.id===message.id?{
      ...item,actionStatus:'cancelled',portfolioActionProposal:null,portfolioActionDraft:null,
      content:'Solicitação cancelada. Nenhuma carteira foi criada.',
    }:item));
  }

  async function previewSpreadsheet(file: File, targetWorkTitle?: string, messageId?: string) {
    if (busy) return;
    const form=new FormData();form.append('arquivo',file);if(targetWorkTitle)form.append('targetWorkTitle',targetWorkTitle);
    setSelectedSpreadsheet(file);setError('');setBusy(true);
    try {
      const preview=await apiClient.request<SpreadsheetImportPreview>('/assistant/imports/preview',{method:'POST',body:form});
      if(messageId) setMessages(current=>current.map(item=>item.id===messageId?{...item,spreadsheetPreview:preview}:item));
      else setMessages(current=>[
        ...current,{id:newId(),role:'user',content:`Enviei a planilha ${file.name}.`},
        {id:newId(),role:'assistant',content:preview.eligible?'Encontrei os pagamentos e preparei uma prévia. Revise os dados antes de confirmar.':'Analisei a planilha e encontrei pontos que precisam ser resolvidos antes de qualquer gravação.',spreadsheetPreview:preview},
      ]);
    } catch(cause) {
      setError(cause instanceof Error?cause.message:'Não foi possível analisar a planilha.');
      if(!messageId)setMessages(current=>[...current,{id:newId(),role:'assistant',content:'Não consegui analisar esse arquivo. Nenhum dado foi alterado.'}]);
    } finally {setBusy(false);if(spreadsheetInputRef.current)spreadsheetInputRef.current.value='';}
  }

  async function downloadPropertyTemplate() {
    setError('');
    try{await downloadPropertyRegistrationTemplate();}
    catch{setError('Não consegui gerar o modelo. Tente novamente.');}
  }

  function templatePath(resource: string) {
    return '/assistant/templates/' + encodeURIComponent(resource);
  }

  async function downloadRegistrationTemplate(template: RegistrationTemplate) {
    setError('');
    try {
      const file = await apiClient.requestBlob(templatePath(template.resource));
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'modelo-' + template.resource + '.xlsx';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não consegui baixar a planilha.');
    }
  }

  function openSpreadsheetPicker(mode: SpreadsheetUpload) {
    uploadModeRef.current = mode;
    spreadsheetInputRef.current?.click();
  }

  async function previewUploadedSpreadsheet(file: File, mode: SpreadsheetUpload) {
    if (busy || importingMessageId) return;
    const body = new FormData();
    body.append('arquivo', file);
    if (mode !== 'auto') body.append('destino', mode === 'properties' ? 'imoveis' : mode.resource);
    const updating = typeof mode === 'object' && mode.mode === 'update';
    if (updating) body.append('acao', 'update');
    const recentRequests = messages.filter(message => message.role === 'user' && message.question).slice(-3);
    const context = updating && mode.context ? mode.context :
      [...recentRequests.map(message => message.question), draft.trim()].filter(Boolean).join('\n').slice(-1200);
    if (context && (mode === 'auto' || updating)) body.append('contexto', context);
    setError('');
    setBusy(true);
    try {
      const result = await apiClient.request<UploadedSpreadsheetPreview>('/assistant/imports/auto-preview', { method: 'POST', body, timeoutMs: 45_000 });
      const reply: AssistantMessage = { id: newId(), role: 'assistant', content: 'Terminei a análise. Confirme se quer salvar.' };
      if (result.kind === 'registration') {
        reply.registrationPreview = result.preview;
        if (result.preview.token) {
          const count = result.preview.validCount;
          const title = result.preview.title.toLocaleLowerCase('pt-BR');
          reply.content = result.preview.mode === 'update'
            ? `Comparei a planilha com ${title}: ${count.toLocaleString('pt-BR')} ${count===1?'registro preparado':'registros preparados'} para atualização.`
            : `Validei a planilha de ${title}: ${count.toLocaleString('pt-BR')} ${count===1?'registro pronto':'registros prontos'} para cadastro.`;
          if (result.preview.mode === 'update' && result.preview.unchanged) reply.content += ` ${result.preview.unchanged.toLocaleString('pt-BR')} já estavam iguais.`;
          reply.content += ' Confira a prévia e confirme para salvar.';
          if (result.preview.errors.length) reply.content += ' As linhas com pendências não serão alteradas.';
        }
        if (!result.preview.token) {
          reply.content = result.preview.errors.length ? 'Analisei todas as linhas preenchidas. Encontrei dados que precisam de correção antes de salvar.' :
            result.preview.unchanged ? 'Os cadastros encontrados já estão com os valores da planilha.' : 'A planilha está vazia.';
        }
      } else {
        setSelectedSpreadsheet(file);
        if (result.kind === 'properties') reply.propertyImportPreview = result.preview;
        else reply.spreadsheetPreview = result.preview;
        if (!result.preview.eligible) reply.content = 'Revise os pontos indicados antes de importar.';
      }
      setMessages(current => [...current, { id: newId(), role: 'user', content: 'Enviei a planilha ' + file.name + '.' }, reply]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não consegui revisar a planilha.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmRegistration(message: AssistantMessage) {
    const preview = message.registrationPreview;
    const token = preview?.token;
    if (!preview || !token || busy || importingMessageId) return;
    setError('');
    setImportingMessageId(message.id);
    try {
      let result: RegistrationProgress;
      do {
        result = await apiClient.request<RegistrationProgress>(templatePath(preview.resource) + '/confirm', {
          method: 'POST', body: JSON.stringify({ token }), timeoutMs: 25_000,
        });
        const snapshot = result;
        const updating = preview.mode === 'update';
        const count = updating ? snapshot.updated : snapshot.created;
        const saved = count.toLocaleString('pt-BR') + (count === 1 ? ' registro ' : ' registros ') +
          (updating ? (count === 1 ? 'atualizado.' : 'atualizados.') : (count === 1 ? 'cadastrado.' : 'cadastrados.'));
        setMessages(current => current.map(item => item.id === message.id ? {
          ...item, content: snapshot.done ? saved : 'Salvando os registros…',
          registrationPreview: { ...preview, token: snapshot.done ? null : token, result: snapshot },
        } : item));
      } while (!result.done);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não consegui confirmar a planilha.');
    } finally {
      setImportingMessageId(null);
    }
  }

  async function confirmPropertyBatchImport(message:AssistantMessage) {
    const preview=message.propertyImportPreview,file=selectedSpreadsheet;
    if(!preview?.eligible||!file||importingMessageId)return;
    const form=new FormData();form.append('arquivo',file);form.append('previewHash',preview.previewHash);form.append('confirmar','sim');
    setImportingMessageId(message.id);setError('');
    try{
      const result=await apiClient.request<{criados:number}>('/assistant/imports/properties/apply',{method:'POST',body:form,timeoutMs:50_000});
      setMessages(current=>current.map(item=>item.id===message.id?{...item,propertyImportStatus:'completed',propertyImportPreview:null,content:`Pronto. Cadastrei ${result.criados} ${result.criados===1?'imóvel':'imóveis'} da planilha. Cada registro foi registrado na auditoria.`}:item));
      setSelectedSpreadsheet(null);
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível cadastrar os imóveis. A operação foi cancelada.');}
    finally{setImportingMessageId(null);}
  }

  async function confirmSpreadsheetImport(message: AssistantMessage) {
    const preview=message.spreadsheetPreview;
    const file=selectedSpreadsheet;
    if(!preview?.eligible||!file||importingMessageId)return;
    const form=new FormData();form.append('arquivo',file);form.append('targetWorkTitle',preview.selectedWorkTitle);form.append('previewHash',preview.previewHash);form.append('confirmar','sim');
    setImportingMessageId(message.id);setError('');
    try {
      const result=await apiClient.request<{aplicado:boolean;jaAplicado:boolean;obras:Array<{titulo:string;contratacoes:number;pagamentos:number;pago:string}>}>('/assistant/imports/apply',{method:'POST',body:form,timeoutMs:50_000});
      const work=result.obras[0];
      setMessages(current=>current.map(item=>item.id===message.id?{
        ...item,spreadsheetStatus:'completed',content:`Importação concluída para ${work?.titulo??preview.selectedWorkTitle}: ${work?.contratacoes??preview.supplierCount} contratos históricos e ${work?.pagamentos??preview.paymentCount} pagamentos. ${result.jaAplicado?'Este arquivo já havia sido importado; não foram criadas cópias.':'A importação foi registrada no histórico de auditoria.'}`,
      }:item));
      setSelectedSpreadsheet(null);
    } catch(cause) {setError(cause instanceof Error?cause.message:'Não foi possível importar a planilha. A operação foi cancelada.');}
    finally {setImportingMessageId(null);}
  }

  function downloadSpreadsheetReview(preview: SpreadsheetImportPreview) {
    const quote=(value:string)=>{const safe=/^[=+\-@]/.test(value)?`'${value}`:value;return `"${safe.replaceAll('"','""')}"`;};
    const rows=[['Fornecedor','Pagamentos','Total pago','Primeiro pagamento','Último pagamento'],...preview.suppliers.map(item=>[item.name,String(item.payments),item.totalPaid,item.firstPayment,item.lastPayment])];
    const csv='\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download='pre-visualizacao-importacao.csv';anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function revisePropertyAction(message: AssistantMessage) {
    if(!message.actionProposal) return;
    setActionDraft({...message.actionProposal.draft,step:'correcao'});
    setMessages(current=>current.map(item=>item.id===message.id?{
      ...item,actionStatus:'editing',actionProposal:null,actionDraft:{...message.actionProposal!.draft,step:'correcao'},
      content:'O que deseja corrigir? Informe o campo e o novo valor. Não vou salvar nada até você confirmar novamente.',
    }:item));
    inputRef.current?.focus();
  }

  function cancelPropertyAction(message?: AssistantMessage) {
    setActionDraft(null);
    if(message) setMessages(current=>current.map(item=>item.id===message.id?{
      ...item,actionStatus:'cancelled',actionProposal:null,actionDraft:null,
      content:'Solicitação cancelada. Nenhum dado foi alterado.',
    }:item));
  }

  async function sendToMaster(message: AssistantMessage) {
    if(!message.question||sendingEscalation) return;
    setSendingEscalation(true);setError('');
    try {
      await apiClient.request('/assistant/escalations',{method:'POST',body:JSON.stringify({screen:confirmationScreen||screen,question:message.question,summary:confirmationSummary})});
      setMessages(current=>current.map(item=>item.id===message.id?{...item,escalationSent:true}:item));
      setConfirming(null);setConfirmationSummary('');setConfirmationScreen('');
    } catch (cause) { setError(cause instanceof Error?cause.message:'Não foi possível enviar o pedido. Tente novamente.'); }
    finally { setSendingEscalation(false); }
  }

  function prepareHumanConfirmation(message: AssistantMessage) {
    const summary=messages.filter(item=>item.id!=='welcome').slice(-6)
      .map(item=>`${item.role==='user'?'Usuário':'Assistente'}: ${item.content.slice(0,220)}`).join('\n').slice(0,1200);
    setConfirmationScreen(screen);setConfirmationSummary(summary);setConfirming(message);
  }

  function clearConversation() {
    if(busy||executingActionId||importingMessageId)return;
    abortRef.current?.abort();
    setMessages([makeWelcome()]);
    setActionDraft(null);setPortfolioActionDraft(null);setReportDraft(null);
    setConfirming(null);setConfirmationSummary('');setConfirmationScreen('');setError('');
    inputRef.current?.focus();
  }

  const submit=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();void sendQuestion(draft);};
  const quickQuestions=['Quantos imóveis e locatários tenho?','Prepare o cadastro de um locatário','Gere o relatório de aluguel de um imóvel'];

  return <div className="assistant-widget">
    {open&&<section id="assistant-panel" className="assistant-panel" role="region" aria-label="Assistente do sistema">
      <header className="assistant-panel-heading">
        <span className="assistant-heading-icon"><CircleHelp aria-hidden="true" /></span>
        <div><strong>Assistente do sistema</strong><small>Estou na tela: {screen}</small></div>
        {!(messages.length===1&&messages[0]?.id==='welcome')&&<button type="button" className="assistant-clear" disabled={busy||Boolean(executingActionId)||Boolean(importingMessageId)} onClick={clearConversation} aria-label="Limpar conversa">Limpar</button>}
        <button type="button" className="assistant-close" onClick={()=>setOpen(false)} aria-label="Fechar assistente"><X aria-hidden="true" /></button>
      </header>
      <div className="assistant-context-note"><span className="assistant-context-dot" />Contexto atual: {module} · {screen}</div>
      <div className="assistant-messages" ref={messagesRef} aria-live="polite" aria-relevant="additions text">
        {messages.length===1&&<div className="assistant-quick-questions" aria-label="Perguntas frequentes">{quickQuestions.map(question=><button key={question} type="button" disabled={busy||Boolean(confirming)} onClick={()=>void sendQuestion(question)}>{question}<ArrowUpRight aria-hidden="true" /></button>)}</div>}
        {messages.map(message=><article key={message.id} className={`assistant-message assistant-message-${message.role}${message.teamReply?' assistant-message-team-reply':''}`}>
          {message.teamReply&&<small className="assistant-team-reply-label"><Check aria-hidden="true" />A equipe respondeu{message.question?` · "${message.question.length>80?`${message.question.slice(0,80)}…`:message.question}"`:''}</small>}
          <p>{message.content}</p>
          {message.imagePreviewUrl&&<img className="assistant-image-preview" src={message.imagePreviewUrl} alt={message.imageFileName?`Prévia de ${message.imageFileName}`:'Prévia da imagem anexada'} />}
          {message.role==='assistant'&&message.sourceTitle&&<small className="assistant-source">Orientação: {message.sourceTitle}</small>}
          {message.role==='assistant'&&message.steps&&message.steps.length>0&&<details className="assistant-steps"><summary>O que eu fiz · {message.steps.length} {message.steps.length===1?'etapa':'etapas'}</summary><ul>{message.steps.map((step,index)=><li key={index}>{step}</li>)}</ul></details>}
          {message.registrationForm&&<RegistrationFields form={message.registrationForm} disabled={busy||Boolean(executingActionId)} onReview={data=>void prepareRegistration(message,data)} />}
          {message.expenseReview&&!message.operationProposal&&<ExpenseReviewForm review={message.expenseReview} disabled={busy||Boolean(executingActionId)} onPrepare={data=>void prepareExpenseFromReview(message,data)} />}
          {message.propertyImageProposal&&message.propertyImageStatus!=='replaced'&&<div className="assistant-action-proposal assistant-image-proposal" role="group" aria-label="Confirmar imagem do imóvel">
            <strong>Confira o destino da imagem</strong>
            <p>Vou anexar <b>{message.propertyImageProposal.fileName}</b> ao imóvel <b>{message.propertyImageProposal.propertyName}</b>, em {message.propertyImageProposal.propertyAddress}.</p>
            {message.propertyImageStatus==='completed'?<span className="assistant-action-status"><Check aria-hidden="true"/>Imagem anexada ao imóvel</span>:message.propertyImageStatus==='cancelled'?<span className="assistant-action-status">Cancelado · nenhum arquivo foi anexado</span>:message.propertyImageStatus==='reviewing'?<div><span className="assistant-action-status">Vou revisar sua orientação antes de liberar a confirmação.</span><button type="button" className="assistant-secondary-button" disabled={busy||Boolean(executingActionId)} onClick={()=>void resolvePropertyImage(message,'cancel')}>Cancelar anexo</button></div>:<div>
              <button type="button" className="assistant-confirm-button" disabled={busy||Boolean(executingActionId)} onClick={()=>void resolvePropertyImage(message,'confirm')}>{executingActionId===message.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:'Confirmar e anexar'}</button>
              <button type="button" className="assistant-secondary-button" disabled={busy||Boolean(executingActionId)} onClick={()=>void resolvePropertyImage(message,'cancel')}>Cancelar</button>
            </div>}
          </div>}
          {message.operationProposal&&<div className="assistant-action-proposal" role="group" aria-label="Revisar alteração">
            <strong>{message.operationProposal.title}</strong>
            <ul>{message.operationProposal.fields.map(({ label, value }, index) => <li key={index}><b>{label}</b>: {value}</li>)}</ul>
            <div>
              <button type="button" className="assistant-confirm-button" disabled={busy||Boolean(executingActionId)} onClick={()=>void resolveOperation(message,'confirm')}>Confirmar e salvar</button>
              <button type="button" className="assistant-secondary-button" disabled={busy||Boolean(executingActionId)} onClick={()=>{setDraft('Quero corrigir ');inputRef.current?.focus();}}>Corrigir</button>
              <button type="button" className="assistant-secondary-button" disabled={busy||Boolean(executingActionId)} onClick={()=>void resolveOperation(message,'cancel')}>Cancelar</button>
            </div>
          </div>}
          {message.role==='assistant'&&message.propertyTemplateRequested&&<div className="assistant-action-proposal" role="group" aria-label="Modelo para cadastro de imóveis">
            <strong>Cadastro de vários imóveis</strong><p>O modelo tem uma linha por imóvel e uma aba com instruções. A planilha é validada antes de qualquer gravação.</p>
            <div><button type="button" className="assistant-confirm-button" onClick={()=>void downloadPropertyTemplate()}>Baixar modelo Excel</button><button type="button" className="assistant-secondary-button" onClick={()=>{uploadModeRef.current='properties';spreadsheetInputRef.current?.click();}}>Já preenchi a planilha</button></div>
          </div>}
          {message.registrationTemplate&&<div className="assistant-action-proposal" role="group" aria-label="Modelo em Excel">
            <strong>{message.registrationTemplate.title}</strong>
            <div>
              <button type="button" className="assistant-confirm-button" onClick={()=>void downloadRegistrationTemplate(message.registrationTemplate!)}>Baixar modelo Excel</button>
              <button type="button" className="assistant-secondary-button" disabled={busy||Boolean(importingMessageId)} onClick={()=>
                openSpreadsheetPicker({ resource: message.registrationTemplate!.resource, mode: 'create' })}>Enviar planilha preenchida</button>
            </div>
          </div>}
          {message.spreadsheetUpdate&&<button type="button" className="assistant-attach-button" disabled={busy||Boolean(importingMessageId)} onClick={()=>
            openSpreadsheetPicker({ resource: message.spreadsheetUpdate!.resource, mode: 'update', context: message.question })}>
            <Upload aria-hidden="true"/>Anexar planilha para atualizar
          </button>}
          {message.registrationPreview&&<section className="assistant-import-preview" aria-label="Resultado da análise da planilha">
            <h3>{message.registrationPreview.title}</h3>
            <p>{message.registrationPreview.fileName}</p>
            <p>{message.registrationPreview.rowCount.toLocaleString('pt-BR')} linhas analisadas · {message.registrationPreview.validCount.toLocaleString('pt-BR')} {message.registrationPreview.mode==='update'?'com alterações':'válidas'}</p>
            {message.registrationPreview.unchanged>0&&<p>{message.registrationPreview.unchanged.toLocaleString('pt-BR')} já com os valores da planilha</p>}
            {message.registrationPreview.ignoredColumns.length>0&&<p>Colunas sem campo correspondente: {message.registrationPreview.ignoredColumns.join(', ')}.</p>}
            {!message.registrationPreview.result&&message.registrationPreview.rows.length>0&&<details className="assistant-import-review">
              <summary>Ver amostra dos registros</summary>
              <div className="assistant-import-table-wrap">
              <table>
                <thead><tr><th scope="col">Linha</th>{message.registrationPreview.columns.map(column=><th key={column} scope="col">{column}</th>)}</tr></thead>
                <tbody>{message.registrationPreview.rows.map(row=><tr key={row.line}>
                  <th scope="row">{row.line}</th>{row.values.map((value,index)=><td key={index}>{value}</td>)}
                </tr>)}</tbody>
              </table>
              </div>
            </details>}
            {message.registrationPreview.result&&!message.registrationPreview.result.done&&<div role="status">
              <progress max={message.registrationPreview.result.total} value={message.registrationPreview.result.processed} aria-label="Progresso do lote" />
              <p>{message.registrationPreview.result.processed.toLocaleString('pt-BR')} de {message.registrationPreview.result.total.toLocaleString('pt-BR')} processadas</p>
            </div>}
            <ImportIssues errors={message.registrationPreview.result&&!message.registrationPreview.result.done
              ?message.registrationPreview.errors:message.registrationPreview.result?.errors??message.registrationPreview.errors} />
            {message.registrationPreview.token&&<button type="button" className="assistant-confirm-button" disabled={busy||Boolean(importingMessageId)} onClick={()=>void confirmRegistration(message)}>
              {importingMessageId===message.id?'Salvando…':message.registrationPreview.result?'Continuar salvando':
                message.registrationPreview.mode==='update'?'Confirmar atualização':'Confirmar cadastro'}
            </button>}
          </section>}
          {message.role==='assistant'&&message.incomeReport&&<section className="assistant-report" aria-label="Resumo do relatório do imóvel">
            <h3>{message.incomeReport.propertyName} · {message.incomeReport.startMonth} a {message.incomeReport.endMonth}</h3>
            <dl><div><dt>Aluguel cobrado</dt><dd>R$ {Number(message.incomeReport.rentBilled).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Recebido nas cobranças</dt><dd>R$ {Number(message.incomeReport.receiptsOnPropertyCharges).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Recebido diretamente alocado a aluguel</dt><dd>R$ {Number(message.incomeReport.rentDirectlyAllocated).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div></dl>
            {message.incomeReport.monthly.length>0&&<details className="assistant-report-monthly"><summary>Ver detalhamento mês a mês</summary><div><table><thead><tr><th>Mês</th><th>Aluguel cobrado</th><th>Recebido</th><th>Aluguel identificado</th></tr></thead><tbody>{message.incomeReport.monthly.map(row=><tr key={row.month}><th scope="row">{row.month.slice(5)}/{row.month.slice(0,4)}</th><td>R$ {Number(row.rentBilled).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td>R$ {Number(row.receipts).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td>R$ {Number(row.rentDirectlyAllocated).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td></tr>)}</tbody></table></div></details>}
            <small>{message.incomeReport.chargeCount} cobranças por competência · {message.incomeReport.receiptCount} recebimentos por data. Valores estornados são descontados.</small>
          </section>}
          {message.role==='assistant'&&message.financialReport&&<section className="assistant-report" aria-label="Resumo de valores em aberto">
            <h3>{message.financialReport.title}</h3>
            <dl><div><dt>Total em aberto</dt><dd>R$ {Number(message.financialReport.total).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Vencido</dt><dd>R$ {Number(message.financialReport.overdue).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>A vencer</dt><dd>R$ {Number(message.financialReport.dueSoon).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div></dl>
            {message.financialReport.top.length>0&&<details className="assistant-report-monthly"><summary>Ver maiores saldos ({message.financialReport.count.toLocaleString('pt-BR')} em aberto)</summary><div><table><thead><tr><th>{message.financialReport.kind==='recebiveis'?'Locatário / imóvel':'Fornecedor / descrição'}</th><th>Vencimento</th><th>Saldo</th><th>Situação</th></tr></thead><tbody>{message.financialReport.top.map(row=><tr key={row.codigo}><th scope="row">{message.financialReport!.kind==='recebiveis'?row.descricao:`${row.parte} · ${row.descricao}`}</th><td>{new Date(`${row.vencimento}T12:00:00Z`).toLocaleDateString('pt-BR',{timeZone:'UTC'})}</td><td>R$ {Number(row.saldo).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td>{row.status}</td></tr>)}</tbody></table></div></details>}
            <small>{message.financialReport.overdueCount.toLocaleString('pt-BR')} {message.financialReport.kind==='recebiveis'?'com parcela vencida':'vencidas'} · referência {new Date(`${message.financialReport.reference}T12:00:00Z`).toLocaleDateString('pt-BR',{timeZone:'UTC'})}. Saldos estornados/recebidos já descontados.</small>
          </section>}
          {message.role==='assistant'&&message.portfolioPositionReport&&<section className="assistant-report" aria-label="Recebíveis em aberto por carteira">
            <h3>Recebíveis em aberto por carteira</h3>
            <dl><div><dt>Total em aberto</dt><dd>R$ {Number(message.portfolioPositionReport.total).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Vencido</dt><dd>R$ {Number(message.portfolioPositionReport.overdue).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Cobranças em aberto</dt><dd>{message.portfolioPositionReport.count.toLocaleString('pt-BR')}</dd></div></dl>
            {message.portfolioPositionReport.portfolios.length>0&&<details className="assistant-report-monthly"><summary>Ver {message.portfolioPositionReport.portfolios.length.toLocaleString('pt-BR')} carteiras</summary><div><table><thead><tr><th>Carteira</th><th>Total</th><th>Vencido</th><th>A vencer</th></tr></thead><tbody>{message.portfolioPositionReport.portfolios.map(row=><tr key={row.carteira}><th scope="row">{row.carteira}</th><td>R$ {Number(row.total).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td>R$ {Number(row.overdue).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td>R$ {Number(row.dueSoon).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td></tr>)}</tbody></table></div></details>}
          </section>}
          {message.role==='assistant'&&message.cashflowReport&&<section className="assistant-report" aria-label="Fluxo de caixa realizado">
            <h3>Fluxo de caixa · {message.cashflowReport.startMonth} a {message.cashflowReport.endMonth}</h3>
            <dl><div><dt>Entradas</dt><dd>R$ {Number(message.cashflowReport.inflow).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Saídas</dt><dd>R$ {Number(message.cashflowReport.outflow).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Resultado</dt><dd>R$ {Number(message.cashflowReport.net).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div></dl>
            {message.cashflowReport.monthly.length>0&&<details className="assistant-report-monthly"><summary>Ver mês a mês</summary><div><table><thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Resultado</th></tr></thead><tbody>{message.cashflowReport.monthly.map(row=><tr key={row.month}><th scope="row">{row.month.slice(5)}/{row.month.slice(0,4)}</th><td>R$ {Number(row.inflow).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td>R$ {Number(row.outflow).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td>R$ {Number(row.net).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td></tr>)}</tbody></table></div></details>}
            <small>{message.cashflowReport.receiptCount.toLocaleString('pt-BR')} recebimentos · {message.cashflowReport.paymentCount.toLocaleString('pt-BR')} pagamentos. Movimentos realizados; estornos descontados.</small>
          </section>}
          {message.role==='assistant'&&message.workCostReport&&<section className="assistant-report" aria-label="Custo e caixa da obra">
            <h3>{message.workCostReport.workTitle}</h3>
            <dl><div><dt>Fornecedores contratado</dt><dd>R$ {Number(message.workCostReport.contratado).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Pago</dt><dd>R$ {Number(message.workCostReport.pago).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Pendente</dt><dd>R$ {Number(message.workCostReport.pendente).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Custo de equipe</dt><dd>R$ {Number(message.workCostReport.equipeCusto).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Aportes recebidos</dt><dd>R$ {Number(message.workCostReport.aportesRecebidos).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Caixa disponível</dt><dd>R$ {Number(message.workCostReport.caixaDisponivel).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div></dl>
            <small>Pendente = contratado − pago. Caixa = aportes + ajustes − pago a fornecedores.</small>
          </section>}
          {message.role==='assistant'&&message.spreadsheetPreview&&<section className="assistant-import-preview" aria-label="Prévia de importação da planilha">
            <h3>Prévia da planilha</h3>
            <p className="assistant-import-filename">{message.spreadsheetPreview.fileName} · {(message.spreadsheetPreview.fileSize/1024/1024).toFixed(1)} MB</p>
            <dl><div><dt>Pagamentos reconhecidos</dt><dd>{message.spreadsheetPreview.paymentCount.toLocaleString('pt-BR')}</dd></div><div><dt>Fornecedores / contratos</dt><dd>{message.spreadsheetPreview.supplierCount.toLocaleString('pt-BR')}</dd></div><div><dt>Total dos pagamentos</dt><dd>R$ {Number(message.spreadsheetPreview.totalPaid).toLocaleString('pt-BR',{minimumFractionDigits:2})}</dd></div><div><dt>Período</dt><dd>{message.spreadsheetPreview.dateRange.from} a {message.spreadsheetPreview.dateRange.to}</dd></div></dl>
            <div className="assistant-import-sheets"><strong>Abas com pagamentos</strong>{message.spreadsheetPreview.sheets.map(sheet=><span key={sheet.name}>{sheet.name}: {sheet.payments.toLocaleString('pt-BR')} pagamentos · R$ {Number(sheet.totalPaid).toLocaleString('pt-BR',{minimumFractionDigits:2})}{sheet.inferredSupplierRows.length?` · ${sheet.inferredSupplierRows.length} fornecedor(es) repetido(s) da linha anterior`:''}{sheet.blockingRows.length?` · linhas inválidas ${sheet.blockingRows.join(', ')}`:''}</span>)}</div>
            {message.spreadsheetPreview.excludedSheets.length>0&&<div className="assistant-import-warning"><strong>Abas que ficarão fora desta importação</strong>{message.spreadsheetPreview.excludedSheets.map(sheet=><span key={sheet.name}>{sheet.name}: {sheet.amountRows} linha(s) com valores. {sheet.reason}</span>)}</div>}
            {message.spreadsheetPreview.workOptions.length>0&&<label className="assistant-import-work">Vincular pagamentos à obra<select value={message.spreadsheetPreview.selectedWorkTitle} disabled={busy||message.spreadsheetStatus==='completed'} onChange={event=>{if(selectedSpreadsheet)void previewSpreadsheet(selectedSpreadsheet,event.target.value,message.id);}}>{!message.spreadsheetPreview.workOptions.some(work=>work.title===message.spreadsheetPreview!.selectedWorkTitle)&&<option value={message.spreadsheetPreview.selectedWorkTitle}>{message.spreadsheetPreview.selectedWorkTitle} · não encontrada</option>}{message.spreadsheetPreview.workOptions.map(work=><option key={work.id} value={work.title}>{work.title}</option>)}</select></label>}
            <details className="assistant-import-review"><summary>Revisar {message.spreadsheetPreview.suppliers.length.toLocaleString('pt-BR')} fornecedores/contratos</summary><button type="button" className="assistant-download-review" onClick={()=>downloadSpreadsheetReview(message.spreadsheetPreview!)}>Baixar lista completa (CSV)</button><div className="assistant-import-table-wrap"><table><thead><tr><th>Fornecedor</th><th>Pagamentos</th><th>Total pago</th></tr></thead><tbody>{message.spreadsheetPreview.suppliers.slice(0,30).map(supplier=><tr key={supplier.name}><td>{supplier.name}</td><td>{supplier.payments}</td><td>R$ {Number(supplier.totalPaid).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td></tr>)}</tbody></table></div></details>
            <ul>{message.spreadsheetPreview.reviewNotes.map(note=><li key={note}>{note}</li>)}</ul>
            {message.spreadsheetPreview.blockedReason&&<p className="assistant-import-blocked" role="alert">{message.spreadsheetPreview.blockedReason}</p>}
            {message.spreadsheetStatus==='completed'?<span className="assistant-action-status"><Check aria-hidden="true"/>Importação confirmada</span>:<button type="button" className="assistant-confirm-button assistant-import-confirm" disabled={!message.spreadsheetPreview.eligible||!selectedSpreadsheet||busy||Boolean(importingMessageId)} onClick={()=>void confirmSpreadsheetImport(message)}>{importingMessageId===message.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:'Confirmar e importar pagamentos'}</button>}
          </section>}
          {message.role==='assistant'&&message.propertyImportPreview&&<section className="assistant-import-preview" aria-label="Prévia de cadastro em lote de imóveis">
            <h3>Revisão dos imóveis</h3>
            <p className="assistant-import-filename">{message.propertyImportPreview.fileName} · {(message.propertyImportPreview.fileSize/1024/1024).toFixed(1)} MB</p>
            <dl><div><dt>Linhas preenchidas</dt><dd>{message.propertyImportPreview.rowCount.toLocaleString('pt-BR')}</dd></div><div><dt>Prontas para cadastro</dt><dd>{message.propertyImportPreview.validCount.toLocaleString('pt-BR')}</dd></div></dl>
            {message.propertyImportPreview.properties.length>0&&<details className="assistant-import-review"><summary>Ver amostra dos imóveis</summary><div className="assistant-import-table-wrap"><table><thead><tr><th>Linha</th><th>Imóvel e endereço</th><th>Carteira</th><th>Tipo</th></tr></thead><tbody>{message.propertyImportPreview.properties.slice(0,30).map(row=><tr key={row.row}><td>{row.row}</td><td>{row.nome}<br/><small>{row.endereco}</small></td><td>{row.carteira}</td><td>{row.tipo}</td></tr>)}</tbody></table></div></details>}
            <ImportIssues errors={message.propertyImportPreview.errors.map(error=>({line:error.row,message:error.message}))} />
            {message.propertyImportPreview.blockedReason&&<p className="assistant-import-blocked" role="alert">{message.propertyImportPreview.blockedReason}</p>}
            {message.propertyImportStatus==='completed'?<span className="assistant-action-status"><Check aria-hidden="true"/>Cadastros confirmados</span>:<button type="button" className="assistant-confirm-button assistant-import-confirm" disabled={!message.propertyImportPreview.eligible||!selectedSpreadsheet||busy||Boolean(importingMessageId)} onClick={()=>void confirmPropertyBatchImport(message)}>{importingMessageId===message.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:`Confirmar cadastro de ${message.propertyImportPreview.validCount} imóveis`}</button>}
          </section>}
          {message.role==='assistant'&&message.destination&&<button type="button" className="assistant-destination" disabled={Boolean(confirming)} onClick={()=>{onNavigate(message.destination!);setOpen(false);}}><ArrowUpRight aria-hidden="true" />Abrir {message.destination.page}</button>}
          {message.role==='assistant'&&message.actionDraft&&!message.actionProposal&&message.actionStatus!=='cancelled'&&<button type="button" className="assistant-escalate-link" disabled={busy||Boolean(executingActionId)} onClick={()=>cancelPropertyAction(message)}>Cancelar cadastro</button>}
          {message.role==='assistant'&&message.actionProposal&&message.actionStatus!=='completed'&&message.actionStatus!=='cancelled'&&<div className="assistant-action-proposal" role="group" aria-label="Confirmar cadastro do imóvel">
            <strong>Confira antes de salvar</strong><p>{message.actionProposal.summary}</p>
            <div><button type="button" className="assistant-confirm-button" disabled={Boolean(executingActionId)} onClick={()=>void confirmPropertyAction(message)}>{executingActionId===message.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:'Confirmar cadastro'}</button><button type="button" className="assistant-secondary-button" disabled={Boolean(executingActionId)} onClick={()=>revisePropertyAction(message)}>Corrigir</button><button type="button" className="assistant-secondary-button" disabled={Boolean(executingActionId)} onClick={()=>cancelPropertyAction(message)}>Cancelar</button></div>
          </div>}
          {message.role==='assistant'&&message.portfolioActionDraft&&message.actionStatus!=='cancelled'&&<button type="button" className="assistant-escalate-link" disabled={busy||Boolean(executingActionId)} onClick={()=>cancelPortfolioAction(message)}>Cancelar criação de carteira</button>}
          {message.role==='assistant'&&message.portfolioActionProposal&&message.actionStatus!=='completed'&&message.actionStatus!=='cancelled'&&<div className="assistant-action-proposal" role="group" aria-label="Confirmar criação da carteira">
            <strong>Confira os dados da carteira</strong><p>{message.portfolioActionProposal.summary}</p>
            <div><button type="button" className="assistant-confirm-button" disabled={Boolean(executingActionId)} onClick={()=>void confirmPortfolioAction(message)}>{executingActionId===message.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:'Confirmar criação'}</button><button type="button" className="assistant-secondary-button" disabled={Boolean(executingActionId)} onClick={()=>revisePortfolioAction(message)}>Corrigir</button><button type="button" className="assistant-secondary-button" disabled={Boolean(executingActionId)} onClick={()=>cancelPortfolioAction(message)}>Cancelar</button></div>
          </div>}
          {message.role==='assistant'&&message.actionStatus==='completed'&&<span className="assistant-action-status"><Check aria-hidden="true"/>Cadastro confirmado e salvo</span>}
          {message.role==='assistant'&&message.actionStatus==='cancelled'&&<span className="assistant-action-status">Cancelado · nenhum dado alterado</span>}
          {message.role==='assistant'&&message.question&&message.offerHumanHelp&&!message.escalationSent&&<button type="button" className="assistant-escalate-link" disabled={busy||sendingEscalation||Boolean(confirming&&confirming.id!==message.id)} onClick={()=>prepareHumanConfirmation(message)}>Ainda preciso de ajuda · pedir à equipe</button>}
          {message.role==='assistant'&&message.escalationSent&&<span className="assistant-sent-status"><Check aria-hidden="true" />Pedido enviado para a conta Master</span>}
          {confirming?.id===message.id&&<div className="assistant-escalation-confirmation">
            <p>Confira exatamente o que será enviado à conta Master. O pedido ficará salvo no sistema para a equipe acompanhar.</p>
            <div className="assistant-escalation-preview"><strong>Tela</strong><span>{confirmationScreen}</span><strong>Pergunta</strong><span>{message.question}</span></div>
            <details><summary>Ver resumo enviado</summary><pre>{confirmationSummary||'Sem resumo adicional.'}</pre></details>
            <div><button type="button" className="assistant-secondary-button" disabled={sendingEscalation} onClick={()=>{setConfirming(null);setConfirmationSummary('');setConfirmationScreen('');}}>Cancelar</button><button type="button" className="assistant-confirm-button" disabled={sendingEscalation} onClick={()=>void sendToMaster(message)}>{sendingEscalation?<LoaderCircle className="assistant-spin" aria-hidden="true" />:'Enviar pedido'}</button></div>
          </div>}
        </article>)}
        {busy&&<div className="assistant-thinking" role="status"><LoaderCircle className="assistant-spin" aria-hidden="true" /><span>{progress??'Preparando uma orientação…'}</span><button type="button" className="assistant-stop-button" onClick={()=>abortRef.current?.abort()} aria-label="Parar o assistente">Parar</button></div>}
      </div>
      {error&&<p className="assistant-error" role="alert"><ShieldAlert aria-hidden="true" />{error}</p>}
      <form className="assistant-composer" onSubmit={submit}>
        <label htmlFor="assistant-question">Sua dúvida</label>
        <div><textarea id="assistant-question" ref={inputRef} value={draft} maxLength={1200} rows={2} disabled={busy||stagingImage||sendingEscalation||Boolean(confirming)} placeholder="Escreva sua dúvida em poucas palavras" onChange={event=>setDraft(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void sendQuestion(draft);}}} /><button type="submit" disabled={busy||stagingImage||sendingEscalation||Boolean(confirming)||(!draft.trim()&&!stagedImage)} aria-label="Enviar pergunta"><Send aria-hidden="true" /></button></div>
        {stagedImage&&<div className="assistant-image-selection"><img src={stagedImage.previewUrl} alt={`Prévia de ${stagedImage.fileName}`} /><div><strong>Imagem pronta para enviar</strong><small>{stagedImage.fileName} · ainda não foi salva</small></div><button type="button" aria-label="Remover imagem selecionada" disabled={busy||stagingImage} onClick={()=>void discardStagedImage()}><X aria-hidden="true"/></button></div>}
        <div className="assistant-composer-footer"><small>{stagedImage?'A imagem só será anexada depois que você revisar e confirmar o imóvel.':canAttachPropertyImage?'Você pode anexar uma foto JPG ou PNG e pedir ajuda sobre um imóvel.':'O assistente também pode consultar informações e analisar planilhas.'}</small>{canAttachPropertyImage&&<><button type="button" className="assistant-attach-button" disabled={busy||stagingImage||sendingEscalation||Boolean(confirming)} onClick={()=>imageInputRef.current?.click()}><Upload aria-hidden="true"/>{stagingImage?'Enviando imagem':'Anexar imagem'}</button><input ref={imageInputRef} type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" hidden onChange={event=>{
          const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void stagePropertyImage(file);
        }} /></>}<button type="button" className="assistant-attach-button" disabled={busy||stagingImage||sendingEscalation||Boolean(confirming)} onClick={()=>{
          const lastReply = messages.findLast(message => message.role === 'assistant' && message.question);
          const update = draft.trim() ? undefined : lastReply?.spreadsheetUpdate;
          openSpreadsheetPicker(update ? { resource: update.resource, mode: 'update' } : 'auto');
        }}><Upload aria-hidden="true"/>Analisar planilha</button><input ref={spreadsheetInputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={event=>{
          const file=event.currentTarget.files?.[0];
          const mode=uploadModeRef.current;
          event.currentTarget.value='';
          uploadModeRef.current='auto';
          if(file) void previewUploadedSpreadsheet(file,mode);
        }} />{canAnalyzeDocuments&&<><button type="button" className="assistant-attach-button" disabled={busy||stagingImage||sendingEscalation||Boolean(confirming)||Boolean(importingMessageId)} onClick={()=>documentInputRef.current?.click()}><Upload aria-hidden="true"/>Analisar nota</button><input ref={documentInputRef} type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" hidden onChange={event=>{
          const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void analyzeDocument(file);
        }} /></>}</div>
      </form>
    </section>}
    <button ref={launcherRef} type="button" className={`assistant-launcher ${open?'assistant-launcher-open':''}`} onClick={()=>setOpen(value=>!value)} aria-expanded={open} aria-controls="assistant-panel" aria-label={open?'Fechar assistente do sistema':'Abrir assistente do sistema'}>
      {open?<X aria-hidden="true" />:<><MessageCircle aria-hidden="true" /><span>Abrir assistente</span></>}
    </button>
  </div>;
}
