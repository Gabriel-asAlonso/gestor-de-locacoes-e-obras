"use client";

import type { CSSProperties, ReactNode } from "react";
import { createContext, FormEvent, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowRightLeft,
  Info,
  ArrowUpDown,
  AtSign,
  BadgeDollarSign,
  BriefcaseBusiness,
  Building2,
  Bug,
  CalendarClock,
  Check,
  ChevronsUpDown,
  CircleCheck,
  ClipboardList,
  DoorOpen,
  FileSignature,
  HandCoins,
  Handshake,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Ban,
  Paperclip,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  PencilLine,
  Phone,
  Play,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  UsersRound,
  WalletCards,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  type WorkActivity,
  type WorkActivityStatus,
  type WorkContribution,
  type WorkFinancialEntry,
  type WorkJournalEntry,
  type WorkPartner,
  type WorkPendingItem,
  type WorkSupplier,
  type WorkTeamAllocation,
} from "./work-detail-mocks";
import { WorkSuppliersPanel } from "./work-suppliers";
import { WorkPartnersPanel } from "./work-partners";
import { participationTotal } from "./work-partners-model";
import {
  ALL_REPORT_PORTFOLIOS,
  buildAccountingReportModel,
  competenceToInputValue,
  inputValueToCompetence,
  suggestedAccountingReportFilename,
} from "./accounting-report";
import type { AccountingReportDownload } from "./accounting-report-workbook";
import {
  buildNegotiationSchedule,
  calculateNegotiationTotals,
  validateNegotiationTerms,
  type ChargeNegotiation,
  type NegotiationTerms,
} from "./charge-negotiation";
import { PartialJournalUploadError, registryService, type AgencyRecord, type CategoryRecord, type ChargeBundle, type ChargeItemRecord, type ChargeRecord, type ContractRecord, type ExpenseRecord, type LinkedDocumentKind, type PortfolioRecord, type ProfessionalRecord, type PropertyRecord, type SupplierRecord, type TenantRecord, type UnitRecord, type WorkFinanceRecord, type WorkPanelRecord } from "./services/registry.service";
import { CategorizedDocumentCollection, CategorizedDocumentManager, DocumentCollection, DocumentManager } from "./document-manager";
import { FileField } from "./file-field";
import { ConfirmDialog, useDiscardGuard, type ConfirmPrompt } from "./confirm-dialog";
import { ModalPortal } from "./modal-portal";
import { LoginView } from "./components/auth/login-view";
import { AccessManagementPage } from "./components/access-management/access-management-page";
import { LogsPage } from "./components/logs/logs-page";
import { MigrationsPage } from "./components/migrations/migrations-page";
import { MissingDataBadge, MissingDataNotice, RecordGapsProvider, useIncompleteFirst, withoutPlaceholder } from "./components/migrations/record-gaps";
import { SessionGate } from "./session-gate";
import type { SessionInfo } from "./services/api-client";
import { userAccessService, type ListedUser } from "./services/user-access.service";
import { reportClientError } from "./services/client-observability";
import {
  createEmptyCategorizedDocuments,
  flattenCategorizedDocuments,
  revokeDocumentUrls,
  type CategorizedDocuments,
  type LocalDocument,
} from "./local-documents";
import {
  type WorkAttention,
  type WorkInterventionType,
  type WorkPriority,
  type WorkRecord,
  type WorkStatus,
} from "./works-mocks";

type Status = "Vencida" | "Em aberto" | "Próxima" | "Parcial" | "Negociada" | "Recebida";
type ExpenseStatus = "Pendente" | "Pago" | "Vencido";
type AppModule = "Módulo 1" | "Módulo 2";
type Page = "Visão geral" | "Carteiras" | "Imóveis" | "Unidades" | "Locatários" | "Contratos" | "Cobranças" | "Despesas" | "Obras" | "Nova obra" | "Detalhe da obra" | "Usuários e permissões" | "Logs e auditoria" | "Migrações";
const MODULE_LABEL: Record<AppModule, string> = { "Módulo 1": "Locações", "Módulo 2": "Obras" };
const PAGE_AREA: Partial<Record<Page, string>> = {
  Carteiras: "Estrutura", Imóveis: "Estrutura", Unidades: "Estrutura", Locatários: "Estrutura",
  Contratos: "Locação", Cobranças: "Locação", Despesas: "Financeiro",
  "Nova obra": "Obras", "Detalhe da obra": "Obras",
  "Usuários e permissões": "Administração",
  "Logs e auditoria": "Administração",
  "Migrações": "Administração",
};
const PAGE_VIEW_PERMISSION: Partial<Record<Page, string>> = {
  Carteiras: 'carteiras:ler', Imóveis: 'imoveis:ler', Unidades: 'unidades:ler', Locatários: 'locatarios:ler',
  Contratos: 'contratos:ler', Cobranças: 'cobrancas:ler', Despesas: 'despesas:ler', Obras: 'obras:ler',
  'Nova obra': 'obras:criar', 'Detalhe da obra': 'obras:ler', 'Usuários e permissões': 'usuarios:ler', 'Logs e auditoria': 'logs:auditoria:ler',
  'Migrações': 'migracoes:ler',
};
const ADMINISTRATION_PAGES: Page[] = ["Usuários e permissões", "Logs e auditoria", "Migrações"];
const MODULE_ONE_READ_PERMISSIONS = ['painel:ler', 'carteiras:ler', 'imoveis:ler', 'unidades:ler', 'locatarios:ler', 'contratos:ler', 'cobrancas:ler', 'despesas:ler'];
const breadcrumbTrail = (module: AppModule, page: Page) =>
  (ADMINISTRATION_PAGES.includes(page) ? ["Administração", page] : [MODULE_LABEL[module], PAGE_AREA[page], page])
    .filter((segment, index, list): segment is string => Boolean(segment) && segment !== list[index - 1]);
type FormKind = "portfolio" | "property" | "unit" | "tenant" | "contract" | "charge" | "expense" | null;
type ContentState = "ready" | "loading" | "error";
type ToastMessage = { message: string; reference: string } | null;
type PendingLinkedUploads = {
  contractFiles?: File[];
  chargeFiles?: File[];
  chargeItemFiles?: Record<number, File[]>;
  expenseFiles?: File[];
};
type FormDocuments = LocalDocument[] | CategorizedDocuments | PendingLinkedUploads;
const isCategorizedDocuments = (documents: FormDocuments): documents is CategorizedDocuments =>
  !Array.isArray(documents) && 'property-contract' in documents;
type WorkFormDraft = {
  interventionType: WorkInterventionType;
  title: string;
  property: string;
  unit: string;
  description: string;
  priority: WorkPriority;
  manager: string;
  team: string[];
  startDateIso: string;
  endDateIso: string;
  status: WorkStatus;
  budget: string;
  reserve: string;
  notes: string;
  attachments: string[];
};
type WorkFormErrorKey = keyof WorkFormDraft | "dateRange";
type WorkFormErrors = Partial<Record<WorkFormErrorKey, string>>;
type WorkDetailTab = "Resumo" | "Planejamento" | "Equipe" | "Fornecedores" | "Sócios" | "Financeiro" | "Diário e arquivos";
type WorkDetailAction =
  | { type: "update" | "activity" | "team" }
  | { type: "cash" }
  | { type: "block" | "reprogram"; activity: WorkActivity }
  | null;
type WorkCostSummary = {
  teamCost: number;
  supplierContracted: number;
  supplierPaid: number;
  supplierPending: number;
  totalCommitted: number;
  contributionsReceived: number;
  cashAdjustments: number;
  cashMovements: number;
  availableCash: number;
};
const EMPTY_WORK_COSTS: WorkCostSummary = {
  teamCost: 0, supplierContracted: 0, supplierPaid: 0, supplierPending: 0,
  totalCommitted: 0, contributionsReceived: 0, cashAdjustments: 0,
  cashMovements: 0, availableCash: 0,
};
type Portfolio = PortfolioRecord & {
};
type Property = PropertyRecord;
type Unit = UnitRecord;
type Tenant = TenantRecord;
type RealEstateAgency = AgencyRecord;
type RegistryDetail = { kind: "property"; record: Property } | { kind: "unit"; record: Unit } | { kind: "tenant"; record: Tenant };
const FilterStateContext = createContext(false);
const PortfolioOptionsContext = createContext<Portfolio[]>([]);
type ContractChargeRule = {
  name: string;
  responsibility: string;
  calculation: string;
  amount: number;
  dueRule: string;
  recurrence: string;
  proofRequired: boolean;
};
type ChargeItem = ChargeItemRecord;
type ChargeDraftItem = { name: string; due: string; amount: number; reference?: string; supportDocumentName?: string };
type Charge = ChargeRecord;
type Contract = ContractRecord;
type Expense = ExpenseRecord;
type ReceiptAllocation = { itemIndex: number; amount: number };
type ReceiptDraft = {
  id: string;
  chargeId: string;
  receiptDate: string;
  creditDate: string;
  amount: number;
  discount: number;
  interest: number;
  paymentMethod: string;
  financialAccount: string;
  reference: string;
  thirdPartyPayer: string;
  proofName: string;
  proofFile?: File;
  note: string;
  allocations: ReceiptAllocation[];
};
const expenseStatusPriority: Record<ExpenseStatus, number> = { Vencido: 0, Pendente: 1, Pago: 2 };

const propertyCoverImages: Record<string, string> = {
  "IMO-001": "/properties/centro-empresarial-nexo.jpg",
  "IMO-002": "/properties/complexo-aurora.jpg",
  "IMO-003": "/properties/edificio-horizonte.jpg",
  "IMO-004": "/properties/galeria-patio-azul.jpg",
  "IMO-005": "/properties/parque-logistico-vereda.jpg",
  "IMO-006": "/properties/edificio-jardim-central.jpg",
  "IMO-007": "/properties/shopping-alameda.jpg",
  "IMO-008": "/properties/centro-comercial-orla.jpg",
};
const fallbackPropertyCover = "/properties/centro-empresarial-nexo.jpg";
const propertyCoverImagesByName: Record<string, string> = {
  "Centro Empresarial Nexo": propertyCoverImages["IMO-001"], "Complexo Aurora": propertyCoverImages["IMO-002"],
  "Edifício Horizonte": propertyCoverImages["IMO-003"], "Galeria Pátio Azul": propertyCoverImages["IMO-004"],
  "Parque Logístico Vereda": propertyCoverImages["IMO-005"], "Edifício Jardim Central": propertyCoverImages["IMO-006"],
  "Shopping Alameda": propertyCoverImages["IMO-007"], "Centro Comercial Orla": propertyCoverImages["IMO-008"],
};

// Unidades, locatários e imobiliárias agora vêm da API (registry.service). Contratos/cobranças
// permanecem demonstrativos até os grupos seguintes.
// Cobranças, recebimentos e negociações agora vêm da API (registry.service) — Grupo 4.

function contractDueDate(competence: string, dueDay: number, paymentReference = "Mês a vencer") {
  const [sourceYear, sourceMonth] = competence.split("-").map(Number);
  const target = new Date(Date.UTC(sourceYear, sourceMonth - 1 + (paymentReference === "Mês vencido" ? 1 : 0), 1));
  const year = target.getUTCFullYear();
  const month = target.getUTCMonth() + 1;
  if (!year || !month) return "";
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(dueDay, lastDay)).padStart(2, "0")}`;
}

function currentMonthInputValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function buildChargeItemsFromContract(contract: Contract, competence: string): ChargeDraftItem[] {
  const rules = contract.chargeRules?.length ? contract.chargeRules : contract.charges.map((name) => ({ name, amount: name === "Aluguel" ? contract.rent : 0 }));
  return rules.map((rule) => {
    const name = rule.name;
    return {
      name,
      due: contractDueDate(competence, contract.due, contract.paymentReference),
      amount: name === "Aluguel" ? contract.rent : rule.amount || 0,
      reference: "",
    };
  });
}

// Despesas, fornecedores e categorias agora vêm da API (registry.service) — Grupo 5.

const MANAGER_OPTIONS = ["Núcleo Patrimonial", "Operação Comercial", "Financeiro e Contratos"];
const PROPERTY_TYPE_OPTIONS = ["Edifício comercial", "Centro comercial", "Galeria", "Shopping", "Complexo logístico", "Galpão", "Outro"];
const UNIT_TYPE_OPTIONS = ["Sala comercial", "Loja", "Galpão", "Módulo", "Quiosque", "Depósito", "Outro"];
const EXPENSE_CATEGORY_OPTIONS = ["Condomínio", "Manutenção", "Seguros", "Telecom", "Tributos", "Utilidades", "Serviços profissionais", "Outros"];
const FINANCIAL_ACCOUNT_OPTIONS = ["Banco Operacional", "Conta de Recebíveis", "Caixa administrativo"];
const PAYMENT_METHOD_OPTIONS = ["Boleto bancário", "Pix", "Transferência bancária", "Débito automático", "Dinheiro"];
const DOCUMENT_TYPE_OPTIONS = ["Nota fiscal", "Boleto", "Guia", "Recibo", "Contrato", "Outro"];
function currentDateIso(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDaysIso(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const WORKS_DEMO_DATE_ISO = currentDateIso();
const WORK_INTERVENTION_OPTIONS: WorkInterventionType[] = ["Obra", "Reforma", "Reparo", "Manutenção", "Emergência"];
const WORK_PRIORITY_OPTIONS: WorkPriority[] = ["Baixa", "Média", "Alta", "Urgente"];
const WORK_TEAM_OPTIONS = [
  { name: "Rafael Almeida", role: "Engenheiro responsável" },
  { name: "Carlos Mendes", role: "Supervisor de campo" },
  { name: "Marina Costa", role: "Arquiteta" },
  { name: "Patrícia Nunes", role: "Coordenadora de obras" },
  { name: "Lucas Rocha", role: "Técnico de manutenção" },
  { name: "Ana Beatriz Lima", role: "Assistente operacional" },
];

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const brlCompact = (value: number) => {
  if (Math.abs(value) >= 1000) {
    const thousands = value / 1000;
    return `R$ ${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: thousands >= 10 ? 0 : 1 }).format(thousands)} mil`;
  }
  return brl.format(value);
};
const expenseMonths = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const formatExpenseDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return `${String(day).padStart(2, "0")} ${expenseMonths[month - 1]} ${year}`;
};
const nextRecordId = (prefix: string, records: Array<{ id: string }>, size = 3) => {
  const next = records.reduce((largest, record) => Math.max(largest, Number(record.id.match(/\d+/)?.[0] ?? 0)), 0) + 1;
  return `${prefix}-${String(next).padStart(size, "0")}`;
};
const documentDigits = (value: string) => value.replace(/\D/g, "");

function maskTenantDocument(value: string, type: Tenant["type"]) {
  const digits = documentDigits(value).slice(0, type === "PF" ? 11 : 14);
  if (type === "PF") return digits.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  return digits.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function hasValidCpf(value: string) {
  const digits = documentDigits(value);
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;
  const calculate = (length: number) => {
    const sum = digits.slice(0, length).split("").reduce((total, digit, index) => total + Number(digit) * (length + 1 - index), 0);
    const result = (sum * 10) % 11;
    return result === 10 ? 0 : result;
  };
  return calculate(9) === Number(digits[9]) && calculate(10) === Number(digits[10]);
}

function hasValidCnpj(value: string) {
  const digits = documentDigits(value);
  if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) return false;
  const calculate = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = digits.slice(0, length).split("").reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  return calculate(12) === Number(digits[12]) && calculate(13) === Number(digits[13]);
}
const DEMO_DATE_ISO = currentDateIso();
const UPCOMING_WINDOW_DAYS = 7;
const DAY_IN_MS = 24 * 60 * 60 * 1000;
type ContractTermTone = "ok" | "renova" | "vencido";
const contractTermInfo = (period: string) => {
  const [startLabel = "", endLabel = ""] = period.split("—").map((part) => part.trim());
  const [dayText, monthText, yearText] = endLabel.split(/\s+/);
  const monthIndex = expenseMonths.indexOf((monthText ?? "").toLowerCase());
  const day = Number(dayText);
  const year = Number(yearText);
  if (monthIndex < 0 || !day || !year) {
    return { startLabel, endLabel: endLabel || "Não informado", endShort: endLabel || "Não informado", monthsLeft: null as number | null, tone: "ok" as ContractTermTone };
  }
  const endTime = Date.parse(`${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00Z`);
  const monthsLeft = Math.round((endTime - Date.parse(`${DEMO_DATE_ISO}T00:00:00Z`)) / (DAY_IN_MS * 30.44));
  const tone: ContractTermTone = monthsLeft < 0 ? "vencido" : monthsLeft <= 6 ? "renova" : "ok";
  return { startLabel, endLabel, endShort: `${expenseMonths[monthIndex]}/${year}`, monthsLeft, tone };
};
const contractTermBadgeLabel = (info: ReturnType<typeof contractTermInfo>) => {
  if (info.monthsLeft === null) return "Ativo";
  if (info.tone === "vencido") return "Vencido";
  if (info.monthsLeft <= 0) return "Vence este mês";
  return `${info.tone === "renova" ? "Renova" : "Vence"} em ${info.monthsLeft} ${info.monthsLeft === 1 ? "mês" : "meses"}`;
};
const chargeTotal = (charge: Charge) => charge.items.reduce((sum, item) => sum + item.amount, 0);
const receivedTotal = (charge: Charge) => charge.receivedAmount ?? charge.items.reduce((sum, item) => sum + item.received, 0);
const chargeBalance = (charge: Charge) => charge.operationalBalance ?? chargeTotal(charge) - receivedTotal(charge);
const operationalChargeBalance = (charge: Charge, _negotiation?: ChargeNegotiation) => chargeBalance(charge);

const FOCUSABLE_ELEMENTS = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function setDialogBackgroundState(element: HTMLElement, inactive: boolean) {
  if (inactive) {
    if (!element.hasAttribute("data-dialog-managed")) {
      element.dataset.dialogPreviousAriaHidden = element.getAttribute("aria-hidden") ?? "__absent__";
      element.dataset.dialogPreviousInert = element.hasAttribute("inert") ? "true" : "false";
      element.setAttribute("data-dialog-managed", "");
    }
    element.setAttribute("aria-hidden", "true");
    element.setAttribute("inert", "");
    return;
  }

  if (!element.hasAttribute("data-dialog-managed")) return;
  const previousAriaHidden = element.dataset.dialogPreviousAriaHidden;
  if (previousAriaHidden === "__absent__") element.removeAttribute("aria-hidden");
  else if (previousAriaHidden !== undefined) element.setAttribute("aria-hidden", previousAriaHidden);
  if (element.dataset.dialogPreviousInert === "false") element.removeAttribute("inert");
  delete element.dataset.dialogPreviousAriaHidden;
  delete element.dataset.dialogPreviousInert;
  element.removeAttribute("data-dialog-managed");
}

function syncDialogStack() {
  const shell = document.querySelector<HTMLElement>(".app-shell");
  if (!shell) return;
  const layers = Array.from(shell.querySelectorAll<HTMLElement>(":scope > .drawer-layer, :scope > .modal-layer"));
  const topLayer = layers.at(-1);
  Array.from(shell.children).forEach((child) => {
    if (child instanceof HTMLElement) setDialogBackgroundState(child, Boolean(topLayer && child !== topLayer));
  });

  layers.forEach((layer) => {
    const panel = layer.querySelector<HTMLElement>(".drawer, .receipt-modal");
    const title = panel?.querySelector<HTMLElement>("h2");
    const isTopLayer = layer === topLayer;
    const accessibleName = layer.getAttribute("aria-label");
    layer.removeAttribute("role");
    layer.removeAttribute("aria-modal");
    if (!panel) return;
    panel.setAttribute("role", "dialog");
    if (isTopLayer) panel.setAttribute("aria-modal", "true");
    else panel.removeAttribute("aria-modal");
    panel.setAttribute("tabindex", "-1");
    if (title) {
      if (!title.id) title.id = `dialog-title-${layers.indexOf(layer) + 1}`;
      title.setAttribute("tabindex", "-1");
      panel.setAttribute("aria-labelledby", title.id);
      panel.removeAttribute("aria-label");
    } else if (accessibleName) {
      panel.setAttribute("aria-label", accessibleName);
    }
    const backdrop = layer.querySelector<HTMLElement>(".drawer-backdrop");
    backdrop?.setAttribute("tabindex", "-1");
    backdrop?.setAttribute("aria-hidden", "true");
  });
}

function useDialogManagement() {
  const previousLayersRef = useRef<HTMLElement[]>([]);
  const openersRef = useRef(new WeakMap<HTMLElement, HTMLElement | null>());
  const focusedLayerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell");
    if (!shell) return;
    const layers = Array.from(shell.querySelectorAll<HTMLElement>(":scope > .drawer-layer, :scope > .modal-layer"));
    const previousBodyOverflow = document.body.style.overflow;
    if (layers.length) document.body.style.overflow = "hidden";
    const previousLayers = previousLayersRef.current;
    const addedLayers = layers.filter((layer) => !previousLayers.includes(layer));
    const removedLayers = previousLayers.filter((layer) => !layers.includes(layer));
    const activeElement = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null;
    const inheritedOpener = [...removedLayers].reverse()
      .map((layer) => openersRef.current.get(layer))
      .find((element): element is HTMLElement => Boolean(element?.isConnected)) ?? null;
    addedLayers.forEach((layer) => openersRef.current.set(layer, activeElement ?? inheritedOpener));
    previousLayersRef.current = layers;
    syncDialogStack();

    const topLayer = layers.at(-1) ?? null;
    if (topLayer && topLayer !== focusedLayerRef.current) {
      const initialFocus = topLayer.querySelector<HTMLElement>("h2")
        ?? topLayer.querySelector<HTMLElement>(".drawer, .receipt-modal");
      initialFocus?.focus();
    }
    focusedLayerRef.current = topLayer;

    if (removedLayers.length && !addedLayers.length) {
      const opener = [...removedLayers].reverse()
        .map((layer) => openersRef.current.get(layer))
        .find((element): element is HTMLElement => Boolean(element?.isConnected));
      window.requestAnimationFrame(() => opener?.isConnected && opener.focus());
    }
    return () => {
      if (layers.length) document.body.style.overflow = previousBodyOverflow;
    };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shell = document.querySelector<HTMLElement>(".app-shell");
      const currentLayer = Array.from(shell?.querySelectorAll<HTMLElement>(":scope > .drawer-layer, :scope > .modal-layer") ?? []).at(-1);
      if (!currentLayer) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        currentLayer.querySelector<HTMLButtonElement>(".drawer-backdrop")?.click();
        return;
      }
      if (event.key !== "Tab") return;

      const panel = currentLayer.querySelector<HTMLElement>(".drawer, .receipt-modal");
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_ELEMENTS))
        .filter((element) => element.getClientRects().length > 0 && element.getAttribute("aria-hidden") !== "true");
      if (!focusable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeElement = document.activeElement;
      if (event.shiftKey && (activeElement === first || !panel.contains(activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (activeElement === last || !panel.contains(activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      previousLayersRef.current = [];
      focusedLayerRef.current = null;
      window.requestAnimationFrame(syncDialogStack);
    };
  }, []);
}

function StatusBadge({ status }: { status: Status }) {
  const name = status.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, "-");
  return <span className={`status status-${name}`}><i aria-hidden="true" />{status}</span>;
}

export default function Home() {
  return <SessionGate loginView={LoginView} workspace={Workspace} />;
}

function Workspace({ session, onLogout }: { session: SessionInfo; onLogout: () => Promise<void> }) {
  useDialogManagement();
  const sessionPermissionSet = useMemo(() => new Set(session.permissoes), [session.permissoes]);
  const canUseModuleOne = MODULE_ONE_READ_PERMISSIONS.some(permission => sessionPermissionSet.has(permission));
  const canUseModuleTwo = sessionPermissionSet.has('obras:ler');
  const initialModule: AppModule = canUseModuleOne || !canUseModuleTwo ? 'Módulo 1' : 'Módulo 2';
  const initialPage: Page = sessionPermissionSet.has('painel:ler') ? 'Visão geral'
    : canUseModuleTwo ? 'Obras'
      : sessionPermissionSet.has('usuarios:ler') ? 'Usuários e permissões'
        : sessionPermissionSet.has('logs:auditoria:ler') ? 'Logs e auditoria'
        : (Object.entries(PAGE_VIEW_PERMISSION).find(([, permission]) => sessionPermissionSet.has(permission))?.[0] as Page | undefined) ?? 'Visão geral';
  const [activeModule, setActiveModule] = useState<AppModule>(initialModule);
  const [page, setPage] = useState<Page>(initialPage);
  const [search, setSearch] = useState("");
  const [portfolioFilter, setPortfolioFilter] = useState("Todas as carteiras");
  const [statusFilter, setStatusFilter] = useState("Todas");
  const [categoryFilter, setCategoryFilter] = useState("Todas as categorias");
  const [selectedCharge, setSelectedCharge] = useState<Charge | null>(null);
  const [negotiationOpen, setNegotiationOpen] = useState(false);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [registryDetail, setRegistryDetail] = useState<RegistryDetail | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [form, setForm] = useState<FormKind>(null);
  const [chargeSourceContract, setChargeSourceContract] = useState<Contract | null>(null);
  const [portfolioRecords, setPortfolioRecords] = useState<Portfolio[]>([]);
  const [editingPortfolio, setEditingPortfolio] = useState<Portfolio | null>(null);
  const [propertyRecords, setPropertyRecords] = useState<Property[]>([]);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [unitRecords, setUnitRecords] = useState<Unit[]>([]);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [tenantRecords, setTenantRecords] = useState<Tenant[]>([]);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [agencyRecords, setAgencyRecords] = useState<RealEstateAgency[]>([]);
  const [agencyModalOpen, setAgencyModalOpen] = useState(false);
  const [contractRecords, setContractRecords] = useState<Contract[]>([]);
  const [chargeRecords, setChargeRecords] = useState<Charge[]>([]);
  const [negotiationsByCharge, setNegotiationsByCharge] = useState<Record<string, ChargeNegotiation>>({});
  const [receiptsByCharge, setReceiptsByCharge] = useState<Record<string, ReceiptDraft[]>>({});
  const [documentsByOwner, setDocumentsByOwner] = useState<Record<string, LocalDocument[]>>({});
  const documentsByOwnerRef = useRef(documentsByOwner);
  const [categorizedDocumentsByOwner, setCategorizedDocumentsByOwner] = useState<Record<string, CategorizedDocuments>>({});
  const categorizedDocumentsByOwnerRef = useRef(categorizedDocumentsByOwner);
  const [registryDocumentsState, setRegistryDocumentsState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const registryDocumentsRequestRef = useRef(0);
  const [expenseRecords, setExpenseRecords] = useState<Expense[]>([]);
  const [supplierRecords, setSupplierRecords] = useState<SupplierRecord[]>([]);
  const [categoryRecords, setCategoryRecords] = useState<CategoryRecord[]>([]);
  const [workRecordState, setWorkRecordState] = useState<WorkRecord[]>([]);
  const [professionalRecords, setProfessionalRecords] = useState<ProfessionalRecord[]>([]);
  const [accessUsers, setAccessUsers] = useState<ListedUser[]>([]);
  const [accessUsersLoading, setAccessUsersLoading] = useState(false);
  const [accessUsersError, setAccessUsersError] = useState("");
  const [workTeamsById, setWorkTeamsById] = useState<Record<string, WorkTeamAllocation[]>>({});
  const [workSuppliersById, setWorkSuppliersById] = useState<Record<string, WorkSupplier[]>>({});
  const [workFinancialEntriesById, setWorkFinancialEntriesById] = useState<Record<string, WorkFinancialEntry[]>>({});
  const [workFinanceById, setWorkFinanceById] = useState<Record<string, WorkFinanceRecord>>({});
  const [workPanel, setWorkPanel] = useState<WorkPanelRecord>({ attentions: [], commitments: [], positionDateIso: '' });
  const [workJournalById, setWorkJournalById] = useState<Record<string, WorkJournalEntry[]>>({});
  const [workPendingItemsById, setWorkPendingItemsById] = useState<Record<string, WorkPendingItem[]>>({});
  const [editingWork, setEditingWork] = useState<WorkRecord | null>(null);
  const [selectedWork, setSelectedWork] = useState<WorkRecord | null>(null);
  const [selectedWorkTab, setSelectedWorkTab] = useState<WorkDetailTab>("Resumo");
  const [workFormOrigin, setWorkFormOrigin] = useState<"Obras" | "Detalhe da obra">("Obras");
  const [toast, setToast] = useState<ToastMessage>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [contentState, setContentState] = useState<ContentState>("ready");
  const [online, setOnline] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [overlayNavigation, setOverlayNavigation] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // Account management is structural: only Master and Gestor reach it (the API enforces the same rule).
  const isAccountManager = session.usuario.perfilCodigo === 'master' || session.usuario.perfilCodigo === 'gestor';
  const canViewAccessManagement = isAccountManager && session.permissoes.includes("usuarios:ler");
  const canViewLogs = session.permissoes.includes('logs:auditoria:ler');
  const canViewTechnicalLogs = session.permissoes.includes('logs:tecnicos:ler');
  const canViewMigrations = session.permissoes.includes('migracoes:ler');
  const canResolveMigrations = session.permissoes.includes('migracoes:resolver');
  const canEditContracts = session.permissoes.includes('contratos:editar');
  const canViewPage = useCallback((target: Page, module: AppModule = activeModule) => {
    if (target === 'Visão geral') return module === 'Módulo 2' ? canUseModuleTwo : sessionPermissionSet.has('painel:ler');
    if (target === 'Usuários e permissões' && !isAccountManager) return false;
    const permission = PAGE_VIEW_PERMISSION[target];
    return !permission || sessionPermissionSet.has(permission);
  }, [activeModule, canUseModuleTwo, isAccountManager, sessionPermissionSet]);

  const loadAccessUsers = useCallback(async () => {
    if (!canViewAccessManagement) return;
    setAccessUsersLoading(true);
    setAccessUsersError("");
    try {
      setAccessUsers(await userAccessService.list());
    } catch (error) {
      setAccessUsersError(error instanceof Error ? error.message : "Não foi possível carregar os usuários.");
    } finally {
      setAccessUsersLoading(false);
    }
  }, [canViewAccessManagement]);

  const loadRegistryData = useCallback(async () => {
    setContentState("loading");
    try {
      const [loadedPortfolios, loadedProperties, loadedUnits, loadedTenants, loadedAgencies, loadedContracts, loadedCharges, loadedExpenses, loadedSuppliers, loadedCategories, loadedWorks, loadedProfessionals, loadedWorkFinances, loadedWorkPanel] = await Promise.all([
        sessionPermissionSet.has('carteiras:ler') ? registryService.listPortfolios() : Promise.resolve([]),
        sessionPermissionSet.has('imoveis:ler') ? registryService.listProperties() : Promise.resolve([]),
        sessionPermissionSet.has('unidades:ler') ? registryService.listUnits() : Promise.resolve([]),
        sessionPermissionSet.has('locatarios:ler') ? registryService.listTenants() : Promise.resolve([]),
        sessionPermissionSet.has('imobiliarias:ler') ? registryService.listAgencies() : Promise.resolve([]),
        sessionPermissionSet.has('contratos:ler') ? registryService.listContracts() : Promise.resolve([]),
        sessionPermissionSet.has('cobrancas:ler') ? registryService.listCharges() : Promise.resolve([]),
        sessionPermissionSet.has('despesas:ler') ? registryService.listExpenses() : Promise.resolve([]),
        sessionPermissionSet.has('fornecedores:ler') ? registryService.listSuppliers() : Promise.resolve([]),
        sessionPermissionSet.has('categorias-despesa:ler') ? registryService.listExpenseCategories() : Promise.resolve([]),
        canUseModuleTwo ? registryService.listWorks() : Promise.resolve([]),
        sessionPermissionSet.has('profissionais:ler') ? registryService.listProfessionals() : Promise.resolve([]),
        canUseModuleTwo ? registryService.listWorkFinances() : Promise.resolve([]),
        canUseModuleTwo ? registryService.getWorkPanel() : Promise.resolve({ attentions: [], commitments: [], positionDateIso: '' }),
      ]);
      setPortfolioRecords(loadedPortfolios);
      setPropertyRecords(loadedProperties);
      setUnitRecords(loadedUnits);
      setTenantRecords(loadedTenants);
      setAgencyRecords(loadedAgencies);
      setContractRecords(loadedContracts);
      setChargeRecords(loadedCharges.map((bundle) => bundle.charge));
      setNegotiationsByCharge(Object.fromEntries(loadedCharges.filter((bundle) => bundle.negotiation).map((bundle) => [bundle.charge.id, bundle.negotiation!])));
      setReceiptsByCharge(Object.fromEntries(loadedCharges.map((bundle) => [bundle.charge.id, bundle.receipts])));
      setExpenseRecords(loadedExpenses);
      setSupplierRecords(loadedSuppliers);
      setCategoryRecords(loadedCategories);
      setWorkRecordState(loadedWorks);
      setWorkFinanceById(Object.fromEntries(loadedWorkFinances.map((finance) => [finance.workDatabaseId, finance])));
      setWorkPanel(loadedWorkPanel);
      setProfessionalRecords(loadedProfessionals);
      setOnline(true);
      setContentState("ready");
    } catch (error) {
      reportClientError(error, 'FRONTEND_REGISTRY_LOAD_FAILED');
      setContentState("error");
    }
  }, [canUseModuleTwo, sessionPermissionSet]);

  const workCostsById = useMemo(() => Object.fromEntries(workRecordState.map((work) => [work.id,
    work.databaseId && workFinanceById[work.databaseId] ? workFinanceById[work.databaseId] : EMPTY_WORK_COSTS,
  ])), [workFinanceById, workRecordState]);

  useEffect(() => { documentsByOwnerRef.current = documentsByOwner; }, [documentsByOwner]);
  useEffect(() => { categorizedDocumentsByOwnerRef.current = categorizedDocumentsByOwner; }, [categorizedDocumentsByOwner]);
  useEffect(() => () => revokeDocumentUrls(Object.values(documentsByOwnerRef.current).flat()), []);
  useEffect(() => () => revokeDocumentUrls(Object.values(categorizedDocumentsByOwnerRef.current).flatMap(flattenCategorizedDocuments)), []);
  useEffect(() => () => { if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current); }, []);
  useEffect(() => { queueMicrotask(() => { void loadRegistryData(); }); }, [loadRegistryData]);
  useEffect(() => { if (canViewAccessManagement) queueMicrotask(() => { void loadAccessUsers(); }); }, [canViewAccessManagement, loadAccessUsers]);

  useEffect(() => {
    const navigationQuery = window.matchMedia("(max-width: 900px)");
    const syncNavigationMode = () => {
      setOverlayNavigation(navigationQuery.matches);
      if (!navigationQuery.matches) setMenuOpen(false);
    };
    syncNavigationMode();
    navigationQuery.addEventListener("change", syncNavigationMode);
    return () => navigationQuery.removeEventListener("change", syncNavigationMode);
  }, []);

  useEffect(() => {
    if (!menuOpen || !overlayNavigation) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setMenuOpen(false);
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>("#app-sidebar .sidebar-mobile-close")?.focus());
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
      window.requestAnimationFrame(() => menuButtonRef.current?.focus());
    };
  }, [menuOpen, overlayNavigation]);

  useEffect(() => {
    const handleOffline = () => { setOnline(false); setContentState("error"); };
    const handleOnline = () => {
      setOnline(true);
      setContentState("ready");
    };
    const initialConnectionCheck = window.setTimeout(() => { if (!navigator.onLine) handleOffline(); }, 0);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.clearTimeout(initialConnectionCheck);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  const chargeAttentionCount = chargeRecords.filter((charge) => charge.status === "Vencida" || charge.status === "Parcial").length;
  const chargesInScope = useMemo(() => chargeRecords.filter((charge) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [charge.id, charge.contract, charge.property, charge.tenant, charge.competence, ...charge.units, ...charge.items.map((item) => item.name)].some((value) => value.toLowerCase().includes(query));
    return matchesSearch && (portfolioFilter === "Todas as carteiras" || charge.portfolio === portfolioFilter);
  }), [chargeRecords, portfolioFilter, search]);
  const filteredCharges = useMemo(() => chargesInScope.filter((charge) => statusFilter === "Todas" || charge.status === statusFilter), [chargesInScope, statusFilter]);
  const filteredExpenses = useMemo(() => expenseRecords.filter((expense) => {
    const query = search.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    const matchesSearch = !query || [expense.id, expense.supplier, expense.description, expense.category].some((value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(query));
    return matchesSearch && (statusFilter === "Todas" || expense.status === statusFilter) && (categoryFilter === "Todas as categorias" || expense.category === categoryFilter);
  }), [categoryFilter, expenseRecords, search, statusFilter]);

  const notify = (message: string, reference: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ message, reference });
    toastTimerRef.current = window.setTimeout(() => { setToast(null); toastTimerRef.current = null; }, 4200);
  };
  const dismissToast = () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = null;
    setToast(null);
  };
  const changePage = (next: Page) => {
    if (!canViewPage(next)) return;
    setPage(next);
    setSearch("");
    setPortfolioFilter("Todas as carteiras");
    setStatusFilter("Todas");
    setCategoryFilter("Todas as categorias");
    setMenuOpen(false);
    setContentState(navigator.onLine ? "ready" : "error");
    if (next === 'Visão geral' && activeModule === 'Módulo 2') {
      void Promise.all([registryService.getWorkPanel(), registryService.listWorkFinances()]).then(([panel, finances]) => {
        setWorkPanel(panel);
        setWorkFinanceById(Object.fromEntries(finances.map((finance) => [finance.workDatabaseId, finance])));
      }).catch(() => setContentState('error'));
    }
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }));
  };
  const changeModule = (next: AppModule) => {
    if ((next === 'Módulo 1' && !canUseModuleOne) || (next === 'Módulo 2' && !canUseModuleTwo)) return;
    if (next === activeModule) return;
    setActiveModule(next);
    const nextPage: Page = canViewPage('Visão geral', next) ? 'Visão geral'
      : next === 'Módulo 2' ? 'Obras'
        : (['Carteiras', 'Imóveis', 'Unidades', 'Locatários', 'Contratos', 'Cobranças', 'Despesas'] as Page[]).find(candidate => canViewPage(candidate, next)) ?? 'Visão geral';
    setPage(nextPage);
    setSearch("");
    setPortfolioFilter("Todas as carteiras");
    setStatusFilter("Todas");
    setCategoryFilter("Todas as categorias");
    setSelectedCharge(null);
    setSelectedContract(null);
    setSelectedExpense(null);
    setRegistryDetail(null);
    setReceiptOpen(false);
    setNegotiationOpen(false);
    setReportOpen(false);
    setAgencyModalOpen(false);
    setForm(null);
    setEditingWork(null);
    setSelectedWork(null);
    setMenuOpen(false);
    setSidebarCollapsed(false);
    setContentState(navigator.onLine ? "ready" : "error");
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }));
  };
  const beginNewWork = () => {
    setEditingWork(null);
    setWorkFormOrigin("Obras");
    changePage("Nova obra");
  };
  const beginEditWork = async (work: WorkRecord) => {
    try {
      const team = workTeamsById[work.id] ?? (work.databaseId ? await registryService.listTeam(work.databaseId) : []);
      setWorkTeamsById((current) => ({ ...current, [work.id]: team }));
      setEditingWork({ ...work, team: team.map((member) => member.name) });
      setWorkFormOrigin(page === "Detalhe da obra" ? "Detalhe da obra" : "Obras");
      changePage("Nova obra");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível carregar a equipe da obra.", "erro");
    }
  };
  const leaveWorkForm = () => {
    setEditingWork(null);
    changePage(workFormOrigin === "Detalhe da obra" && selectedWork ? "Detalhe da obra" : "Obras");
  };
  const saveWork = async (nextWork: WorkRecord) => {
    const existing = workRecordState.find((work) => Boolean(work.databaseId) && work.databaseId === nextWork.databaseId);
    try {
      let saved = await registryService.saveWork(nextWork, propertyRecords, unitRecords, professionalRecords);
      if (existing && nextWork.status !== existing.status) {
        try { saved = await registryService.transitionWorkState(saved, nextWork.status); }
        catch { notify("Cadastro salvo. Para mudar a situação, use as ações da obra.", saved.id); }
      }
      void registryService.listProfessionals().then(setProfessionalRecords).catch((error) => reportClientError(error, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'professionals' }));
      setWorkRecordState((current) => existing ? current.map((work) => work.databaseId === saved.databaseId ? saved : work) : [saved, ...current]);
      setEditingWork(null);
      setSelectedWork(saved);
      setSelectedWorkTab("Resumo");
      notify(existing ? "Obra atualizada com sucesso." : "Obra criada com sucesso.", saved.id);
      changePage("Detalhe da obra");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível salvar a obra.", "erro");
    }
  };
  const transitionWork = async (status: WorkStatus, motivo?: string) => {
    if (!selectedWork?.databaseId) return false;
    try {
      const saved = await registryService.transitionWorkState(selectedWork, status, motivo);
      setWorkRecordState((current) => current.map((work) => work.databaseId === saved.databaseId ? saved : work));
      setSelectedWork(saved);
      notify(`Situação alterada para ${status}.`, saved.id);
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível alterar a situação.", "erro");
      return false;
    }
  };
  const openWorkDetail = (work: WorkRecord, initialTab: WorkDetailTab = "Resumo") => {
    setSelectedWork(work);
    setSelectedWorkTab(initialTab);
    changePage("Detalhe da obra");
  };
  const updateWorkFromDetail = (nextWork: WorkRecord, message: string) => {
    setWorkRecordState((current) => current.map((work) => work.id === nextWork.id ? nextWork : work));
    setSelectedWork(nextWork);
    notify(message, nextWork.id);
  };
  const retryContent = () => {
    const connected = navigator.onLine;
    setOnline(connected);
    if (connected) void loadRegistryData();
    else setContentState("error");
  };
  // Aplica o estado derivado devolvido pela API (total/recebido/saldo/status/parcelas) no estado local.
  const applyChargeBundle = (bundle: ChargeBundle) => {
    setChargeRecords((records) => records.map((charge) => charge.databaseId === bundle.charge.databaseId ? bundle.charge : charge));
    setSelectedCharge((charge) => charge?.databaseId === bundle.charge.databaseId ? bundle.charge : charge);
    setNegotiationsByCharge((current) => {
      const next = { ...current };
      if (bundle.negotiation) next[bundle.charge.id] = bundle.negotiation; else delete next[bundle.charge.id];
      return next;
    });
    setReceiptsByCharge((current) => ({ ...current, [bundle.charge.id]: bundle.receipts }));
  };
  const saveReceipt = async (receipt: ReceiptDraft) => {
    if (!selectedCharge) return;
    try {
      const bundle = await registryService.saveReceipt(selectedCharge, receipt);
      applyChargeBundle(bundle);
      setReceiptOpen(false);
      notify("Recebimento registrado e distribuído entre os itens.", bundle.charge.id);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível registrar o recebimento.", "erro");
    }
  };
  const saveNegotiation = async (negotiation: ChargeNegotiation) => {
    if (!selectedCharge) return;
    const existing = negotiationsByCharge[negotiation.chargeId];
    try {
      const bundle = await registryService.saveNegotiation(selectedCharge, negotiation, existing?.databaseId);
      applyChargeBundle(bundle);
      setNegotiationOpen(false);
      notify(existing ? "Nova versão da negociação registrada." : "Negociação registrada com sucesso.", bundle.charge.id);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível registrar a negociação.", "erro");
    }
  };
  const replaceOwnerDocuments = (ownerId: string, documents: LocalDocument[]) => {
    setDocumentsByOwner((current) => {
      const retainedUrls = new Set(documents.map((document) => document.objectUrl));
      revokeDocumentUrls((current[ownerId] ?? []).filter((document) => !retainedUrls.has(document.objectUrl)));
      return { ...current, [ownerId]: documents };
    });
  };
  const replacePropertyDocuments = (ownerId: string, nextDocuments: CategorizedDocuments, transientDocuments: LocalDocument[] = []) => {
    setCategorizedDocumentsByOwner((current) => {
      const retainedUrls = new Set(flattenCategorizedDocuments(nextDocuments).map((document) => document.objectUrl));
      const previous = current[ownerId] ? flattenCategorizedDocuments(current[ownerId]) : [];
      const obsolete = new Map([...previous, ...transientDocuments]
        .filter((document) => !retainedUrls.has(document.objectUrl))
        .map((document) => [document.objectUrl, document]));
      revokeDocumentUrls([...obsolete.values()]);
      return { ...current, [ownerId]: nextDocuments };
    });
  };
  const openRegistryRecord = async (detail: RegistryDetail) => {
    const requestId = ++registryDocumentsRequestRef.current;
    setRegistryDetail(detail);
    setRegistryDocumentsState("loading");
    try {
      if (detail.kind === "property") {
        const loaded = await registryService.listPropertyDocuments(detail.record.databaseId);
        replacePropertyDocuments(detail.record.id, loaded);
      } else {
        const kind: LinkedDocumentKind = detail.kind === 'unit' ? 'unidade' : 'locatario';
        replaceOwnerDocuments(detail.record.id, await registryService.listLinkedDocuments(kind, detail.record.databaseId));
      }
      if (registryDocumentsRequestRef.current === requestId) setRegistryDocumentsState("ready");
    } catch (error) {
      reportClientError(error, "FRONTEND_PROPERTY_DOCUMENTS_LOAD_FAILED", { propertyId: detail.record.databaseId });
      if (registryDocumentsRequestRef.current === requestId) {
        setRegistryDocumentsState("error");
        notify(error instanceof Error ? error.message : "Não foi possível carregar os documentos do imóvel.", "erro");
      }
    }
  };
  const beginRegistryEdit = async (detail: Exclude<RegistryDetail, { kind: 'property' }>) => {
    try {
      const kind: LinkedDocumentKind = detail.kind === 'unit' ? 'unidade' : 'locatario';
      replaceOwnerDocuments(detail.record.id, await registryService.listLinkedDocuments(kind, detail.record.databaseId));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Não foi possível carregar os documentos do cadastro.', 'erro');
      return;
    }
    if (detail.kind === 'unit') setEditingUnit(detail.record); else setEditingTenant(detail.record);
    setForm(detail.kind);
  };
  const saveForm = async (data: FormData, documents?: FormDocuments) => {
    // Grupo 2 — unidades e locatários são persistidos via API. Erros sobem para o formulário.
    if (form === "unit") {
      const editing = editingUnit;
      const saved = await registryService.saveUnit(data, propertyRecords, editing);
      setUnitRecords((records) => editing ? records.map((record) => record.databaseId === saved.databaseId ? saved : record) : [...records, saved]);
      if (documents && Array.isArray(documents)) {
        try { replaceOwnerDocuments(saved.id, await registryService.syncLinkedDocuments('unidade', saved.databaseId, documentsByOwner[saved.id] ?? [], documents)); }
        catch (error) { setEditingUnit(saved); throw new Error(`A unidade foi salva, mas os documentos não foram atualizados: ${error instanceof Error ? error.message : 'falha não identificada'}`); }
      }
      setForm(null); setEditingUnit(null);
      notify(editing ? "Unidade atualizada com sucesso." : "Unidade criada com sucesso.", saved.id);
      return;
    }
    if (form === "tenant") {
      const editing = editingTenant;
      const saved = await registryService.saveTenant(data, agencyRecords, editing);
      setTenantRecords((records) => editing ? records.map((record) => record.databaseId === saved.databaseId ? saved : record) : [...records, saved]);
      if (editing && editing.name !== saved.name) {
        setContractRecords((records) => records.map((record) => record.tenant === editing.name ? { ...record, tenant: saved.name } : record));
        setChargeRecords((records) => records.map((record) => record.tenant === editing.name ? { ...record, tenant: saved.name } : record));
      }
      if (documents && Array.isArray(documents)) {
        try { replaceOwnerDocuments(saved.id, await registryService.syncLinkedDocuments('locatario', saved.databaseId, documentsByOwner[saved.id] ?? [], documents)); }
        catch (error) { setEditingTenant(saved); throw new Error(`O locatário foi salvo, mas os documentos não foram atualizados: ${error instanceof Error ? error.message : 'falha não identificada'}`); }
      }
      setForm(null); setEditingTenant(null);
      notify(editing ? "Locatário atualizado com sucesso." : "Locatário criado com sucesso.", saved.id);
      return;
    }
    if (form === "contract") {
      const saved = await registryService.saveContract(data, propertyRecords, unitRecords, tenantRecords);
      setContractRecords((records) => [...records, saved]);
      const uploads = documents && !Array.isArray(documents) && 'contractFiles' in documents ? documents.contractFiles ?? [] : [];
      if (uploads.length) {
        try { await Promise.all(uploads.map((file) => registryService.uploadLinkedDocument('contrato', saved.databaseId, file))); }
        catch (error) { throw new Error(`O contrato foi salvo, mas o instrumento não pôde ser enviado: ${error instanceof Error ? error.message : 'falha não identificada'}`); }
      }
      setForm(null);
      notify("Contrato criado e vinculado às unidades.", saved.id);
      return;
    }
    if (form === "charge") {
      const bundle = await registryService.saveCharge(data, contractRecords);
      setChargeRecords((records) => [...records, bundle.charge]);
      const uploads = documents && !Array.isArray(documents) && 'chargeItemFiles' in documents ? documents.chargeItemFiles ?? {} : {};
      const chargeFiles = documents && !Array.isArray(documents) && 'chargeFiles' in documents ? documents.chargeFiles ?? [] : [];
      try {
        await Promise.all([...chargeFiles.map((file) => registryService.uploadLinkedDocument('cobranca', bundle.charge.databaseId, file)), ...Object.entries(uploads).flatMap(([itemIndex, files]) => {
          const item = bundle.charge.items[Number(itemIndex)];
          return item ? files.map((file) => registryService.uploadLinkedDocument('cobranca_item', item.databaseId, file, bundle.charge.databaseId)) : [];
        })]);
      } catch (error) {
        throw new Error(`A cobrança foi salva, mas um documento de suporte não pôde ser enviado: ${error instanceof Error ? error.message : 'falha não identificada'}`);
      }
      if (bundle.negotiation) setNegotiationsByCharge((current) => ({ ...current, [bundle.charge.id]: bundle.negotiation! }));
      setReceiptsByCharge((current) => ({ ...current, [bundle.charge.id]: bundle.receipts }));
      setForm(null); setChargeSourceContract(null);
      notify("Cobrança criada e vinculada ao contrato.", bundle.charge.id);
      return;
    }
    if (form === "expense") {
      const saved = await registryService.saveExpense(data, categoryRecords, supplierRecords);
      setExpenseRecords((records) => [saved, ...records]);
      const uploads = documents && !Array.isArray(documents) && 'expenseFiles' in documents ? documents.expenseFiles ?? [] : [];
      if (uploads.length) {
        try { await Promise.all(uploads.map((file) => registryService.uploadLinkedDocument('despesa', saved.databaseId, file))); }
        catch (error) { throw new Error(`A despesa foi salva, mas o anexo não pôde ser enviado: ${error instanceof Error ? error.message : 'falha não identificada'}`); }
      }
      // O fornecedor pode ter sido criado agora; recarrega a lista para o datalist refletir.
      void registryService.listSuppliers().then(setSupplierRecords).catch((error) => reportClientError(error, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'suppliers' }));
      setForm(null);
      notify(saved.status === "Pago" ? "Despesa cadastrada e baixa registrada." : "Despesa cadastrada com sucesso.", saved.id);
      return;
    }
    if (form === "portfolio") {
      // Grupo 1 — carteiras persistidas via API (antes a gravação era só local/demonstrativa).
      const editing = editingPortfolio;
      const saved = await registryService.savePortfolio(data, editing);
      setPortfolioRecords((records) => editing ? records.map((record) => record.databaseId === saved.databaseId ? saved : record) : [...records, saved]);
      setForm(null); setEditingPortfolio(null);
      notify(editing ? "Carteira atualizada com sucesso." : "Carteira criada com sucesso.", saved.id);
      return;
    }
    if (form === "property") {
      const editing = editingProperty;
      const saved = await registryService.saveProperty(data, portfolioRecords, editing);
      setPropertyRecords((records) => editing ? records.map((record) => record.databaseId === saved.databaseId ? saved : record) : [...records, saved]);
      if (documents && isCategorizedDocuments(documents)) {
        const previousDocuments = categorizedDocumentsByOwner[saved.id] ?? createEmptyCategorizedDocuments();
        try {
          const persistedDocuments = await registryService.syncPropertyDocuments(saved.databaseId, previousDocuments, documents);
          replacePropertyDocuments(saved.id, persistedDocuments, flattenCategorizedDocuments(documents));
        } catch (error) {
          setEditingProperty(saved);
          const reason = error instanceof Error ? error.message : "falha não identificada";
          throw new Error(`O cadastro do imóvel foi salvo, mas os documentos não foram atualizados: ${reason}`);
        }
      }
      setForm(null); setEditingProperty(null);
      notify(editing ? "Imóvel e documentos atualizados com sucesso." : "Imóvel e documentos cadastrados com sucesso.", saved.id);
      return;
    }
    setForm(null);
    setEditingPortfolio(null);
    setEditingProperty(null);
    setEditingUnit(null);
    setEditingTenant(null);
    setChargeSourceContract(null);
  };
  const saveContractEdit = async (data: FormData, files: File[] = []) => {
    if (!editingContract) return;
    const saved = await registryService.updateContract(editingContract.databaseId, data);
    setContractRecords((records) => records.map((record) => record.databaseId === saved.databaseId ? saved : record));
    setSelectedContract((current) => current?.databaseId === saved.databaseId ? saved : current);
    if (files.length) {
      try { await Promise.all(files.map((file) => registryService.uploadLinkedDocument('contrato', saved.databaseId, file))); }
      catch (error) { throw new Error(`O contrato foi atualizado, mas o novo instrumento não pôde ser enviado: ${error instanceof Error ? error.message : 'falha não identificada'}`); }
    }
    setEditingContract(null);
    notify("Contrato atualizado com sucesso.", saved.id);
  };
  const saveAgency = async (agency: Omit<RealEstateAgency, "id" | "databaseId">) => {
    const saved = await registryService.createAgency(agency);
    setAgencyRecords((records) => [...records, saved]);
    setAgencyModalOpen(false);
    notify("Imobiliária cadastrada e disponível para vinculação.", saved.id);
  };
  const editRegistryDetail = () => {
    if (!registryDetail) return;
    if (registryDetail.kind === "property") {
      setEditingProperty(registryDetail.record);
      setForm("property");
    } else if (registryDetail.kind === "unit") {
      setEditingUnit(registryDetail.record);
      setForm("unit");
    } else {
      setEditingTenant(registryDetail.record);
      setForm("tenant");
    }
    setRegistryDetail(null);
  };
  // Re-read incomplete records whenever a page, drawer or form changes, so warnings follow the latest edits.
  const recordGapsRefreshKey = [page, registryDetail?.record.databaseId, selectedContract?.databaseId, editingContract?.databaseId, selectedWork?.databaseId, form].join("|");
  return <RecordGapsProvider refreshKey={recordGapsRefreshKey} canResolve={canResolveMigrations}><main className={`app-shell ${sidebarCollapsed ? "app-shell-sidebar-collapsed" : ""}`}>
    <Sidebar session={session} module={activeModule} page={page} attentionCount={chargeAttentionCount} pendingUserCount={accessUsers.filter(entry => entry.user.status === "pendente").length} canViewAdministration={canViewAccessManagement || canViewLogs || canViewMigrations} canUseModuleOne={canUseModuleOne} canUseModuleTwo={canUseModuleTwo} canViewPage={canViewPage} onModuleChange={changeModule} onNavigate={changePage} onLogout={onLogout} open={menuOpen} overlay={overlayNavigation} onClose={() => setMenuOpen(false)} collapsed={sidebarCollapsed} onExpand={() => setSidebarCollapsed(false)} onToggleCollapsed={() => setSidebarCollapsed((current) => !current)} />
    <section className="workspace" inert={overlayNavigation && menuOpen ? true : undefined}>
      <header className="topbar">
        <button type="button" ref={menuButtonRef} className="menu-button" onClick={() => setMenuOpen(true)} aria-label="Abrir navegação" aria-expanded={menuOpen} aria-controls="app-sidebar"><Menu aria-hidden="true" /></button>
        <div className="topbar-heading">
          <span className="topbar-brand-mark" aria-hidden="true"><span>L</span><i /><span>R</span></span>
          <nav className="breadcrumb" aria-label="Trilha de navegação">{breadcrumbTrail(activeModule, page).map((segment, index, list) => <span key={`${index}-${segment}`} className={index === list.length - 1 ? "breadcrumb-current" : undefined} aria-current={index === list.length - 1 ? "page" : undefined}>{segment}</span>)}</nav>
        </div>
        <div className="topbar-context" title="Sessão protegida, permissões aplicadas e operações registradas na base."><span className="context-dot" /> Operação conectada</div>
      </header>
      <div className="content">
        {(page === 'Logs e auditoria' || page === 'Migrações' || activeModule === 'Módulo 2') && <p className="integration-notice" role="note">{page === 'Logs e auditoria' ? 'Auditoria persistida no banco; logs técnicos recentes permanecem separados do banco operacional.' : page === 'Migrações' ? 'Pendências da pré-importação ficam registradas e sua resolução é auditável.' : 'Obras, equipe, fornecedores, sócios, aportes, financeiro e diário usam API e banco.'}</p>}
        {!online && <ConnectionBanner onRetry={retryContent} />}
        {contentState === "loading" && <AuthenticatedPageSkeleton variant={page === "Visão geral" ? "dashboard" : page === "Detalhe da obra" ? "detail" : page === "Cobranças" || page === "Despesas" ? "ledger" : "list"} />}
        {contentState === "error" && online && <SystemError onRetry={retryContent} />}
        {(contentState === "ready" || !online) && <FilterStateContext.Provider value={Boolean(search || portfolioFilter !== "Todas as carteiras" || statusFilter !== "Todas" || categoryFilter !== "Todas as categorias")}><PortfolioOptionsContext.Provider value={portfolioRecords}><div className="page-enter" key={`${activeModule}-${page}`}>
          {page === "Usuários e permissões" && canViewAccessManagement && <AccessManagementPage entries={accessUsers} loading={accessUsersLoading} error={accessUsersError} currentUserId={session.usuario.id} actorRole={session.usuario.perfilCodigo} actorPermissions={session.permissoes} onRetry={() => { void loadAccessUsers(); }} onEntryChanged={(updated) => setAccessUsers(current => current.map(entry => entry.user.id === updated.user.id ? updated : entry))} onEntryAdded={(added) => setAccessUsers(current => [...current, added])} />}
          {page === "Logs e auditoria" && canViewLogs && <LogsPage canViewTechnical={canViewTechnicalLogs} />}
          {page === "Migrações" && canViewMigrations && <MigrationsPage canResolve={canResolveMigrations} />}
          {activeModule === "Módulo 1" && page === "Visão geral" && <DashboardPage charges={chargeRecords} negotiations={negotiationsByCharge} expenses={expenseRecords} properties={propertyRecords} units={unitRecords} contracts={contractRecords} onNavigate={(next, status) => { changePage(next); if (status) setStatusFilter(status); }} />}
          {activeModule === "Módulo 2" && page === "Visão geral" && <WorksDashboardPage works={workRecordState} costsByWorkId={workCostsById} panel={workPanel} onNewWork={beginNewWork} onOpenWork={openWorkDetail} onNavigate={changePage} />}
          {activeModule === "Módulo 2" && page === "Obras" && <WorksListPage works={workRecordState} costsByWorkId={workCostsById} onNewWork={beginNewWork} onEditWork={beginEditWork} onOpenWork={openWorkDetail} />}
          {activeModule === "Módulo 2" && page === "Nova obra" && <WorkFormPage work={editingWork} works={workRecordState} properties={propertyRecords} units={unitRecords} onCancel={leaveWorkForm} onSave={saveWork} />}
          {activeModule === "Módulo 2" && page === "Detalhe da obra" && selectedWork && <WorkDetailPage
            key={selectedWork.id} work={selectedWork} initialTab={selectedWorkTab}
            initialTeam={workTeamsById[selectedWork.id] ?? []}
            onTeamChange={(team) => setWorkTeamsById((current) => ({ ...current, [selectedWork.id]: team }))}
            suppliers={workSuppliersById[selectedWork.id] ?? []}
            onSuppliersChange={(suppliers) => setWorkSuppliersById((current) => ({ ...current, [selectedWork.id]: suppliers }))}
            finance={selectedWork.databaseId ? workFinanceById[selectedWork.databaseId] : undefined}
            onFinanceChange={(finance) => setWorkFinanceById((current) => ({ ...current, [finance.workDatabaseId]: finance }))}
            financialEntries={workFinancialEntriesById[selectedWork.id] ?? []}
            onFinancialEntriesChange={(entries) => setWorkFinancialEntriesById((current) => ({ ...current, [selectedWork.id]: entries }))}
            initialJournal={workJournalById[selectedWork.id] ?? []}
            onJournalChange={(entries) => setWorkJournalById((current) => ({ ...current, [selectedWork.id]: entries }))}
            initialPendingItems={workPendingItemsById[selectedWork.id] ?? []}
            onPendingItemsChange={(items) => setWorkPendingItemsById((current) => ({ ...current, [selectedWork.id]: items }))}
            onBack={() => { setSelectedWork(null); changePage("Obras"); }} onEdit={() => beginEditWork(selectedWork)}
            onUpdateWork={updateWorkFromDetail} onTransition={transitionWork} professionals={professionalRecords} onNotify={notify}
          />}
          {activeModule === "Módulo 1" && page === "Cobranças" && <ChargesPage charges={filteredCharges} summaryCharges={chargesInScope} negotiations={negotiationsByCharge} total={chargeRecords.length} search={search} setSearch={setSearch} portfolioFilter={portfolioFilter} setPortfolioFilter={setPortfolioFilter} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onOpen={setSelectedCharge} onNew={() => { setChargeSourceContract(null); setForm("charge"); }} onReport={() => setReportOpen(true)} />}
          {activeModule === "Módulo 1" && page === "Carteiras" && <PortfoliosPage portfolios={portfolioRecords} properties={propertyRecords} units={unitRecords} search={search} setSearch={setSearch} onNew={() => { setEditingPortfolio(null); setForm("portfolio"); }} onEdit={(portfolio) => { setEditingPortfolio(portfolio); setForm("portfolio"); }} onViewProperties={(portfolio) => { changePage("Imóveis"); setPortfolioFilter(portfolio.name); }} />}
          {activeModule === "Módulo 1" && page === "Imóveis" && <PropertiesPage properties={propertyRecords} units={unitRecords} search={search} setSearch={setSearch} portfolioFilter={portfolioFilter} setPortfolioFilter={setPortfolioFilter} onNew={() => { setEditingProperty(null); setForm("property"); }} onOpen={(property) => { void openRegistryRecord({ kind: "property", record: property }); }} />}
          {activeModule === "Módulo 1" && page === "Unidades" && <UnitsPage units={unitRecords} properties={propertyRecords} search={search} setSearch={setSearch} portfolioFilter={portfolioFilter} setPortfolioFilter={setPortfolioFilter} onNew={() => { setEditingUnit(null); setForm("unit"); }} onOpen={(unit) => { void openRegistryRecord({ kind: "unit", record: unit }); }} onEdit={(unit) => { void beginRegistryEdit({ kind: "unit", record: unit }); }} />}
          {activeModule === "Módulo 1" && page === "Locatários" && <TenantsPage tenants={tenantRecords} agencies={agencyRecords} contracts={contractRecords} charges={chargeRecords} search={search} setSearch={setSearch} onNew={() => { setEditingTenant(null); setForm("tenant"); }} onNewAgency={() => setAgencyModalOpen(true)} onOpen={(tenant) => { void openRegistryRecord({ kind: "tenant", record: tenant }); }} onEdit={(tenant) => { void beginRegistryEdit({ kind: "tenant", record: tenant }); }} />}
          {activeModule === "Módulo 1" && page === "Contratos" && <ContractsPage contracts={contractRecords} charges={chargeRecords} search={search} setSearch={setSearch} portfolioFilter={portfolioFilter} setPortfolioFilter={setPortfolioFilter} onNew={() => setForm("contract")} onOpen={setSelectedContract} />}
          {activeModule === "Módulo 1" && page === "Despesas" && <ExpensesPage rows={filteredExpenses} total={expenseRecords.length} categories={Array.from(new Set(expenseRecords.map((expense) => expense.category)))} search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter} onOpen={setSelectedExpense} onNew={() => setForm("expense")} />}
        </div></PortfolioOptionsContext.Provider></FilterStateContext.Provider>}
      </div>
    </section>
    {selectedCharge && <ChargeDrawer charge={selectedCharge} negotiation={negotiationsByCharge[selectedCharge.id]} receipts={receiptsByCharge[selectedCharge.id] ?? []} onClose={() => { setSelectedCharge(null); setNegotiationOpen(false); }} onReceipt={() => setReceiptOpen(true)} onNegotiate={() => setNegotiationOpen(true)} />}
    {selectedContract && <ContractDrawer contract={selectedContract} charges={chargeRecords} onClose={() => setSelectedContract(null)} onCharge={() => { setChargeSourceContract(selectedContract); setSelectedContract(null); setForm("charge"); }} onEdit={canEditContracts && selectedContract.estado === "ativo" ? () => setEditingContract(selectedContract) : undefined} />}
    {editingContract && <ContractEditModal contract={editingContract} onClose={() => setEditingContract(null)} onSave={saveContractEdit} />}
    {registryDetail && <RegistryDetailDrawer detail={registryDetail} properties={propertyRecords} units={unitRecords} contracts={contractRecords} charges={chargeRecords} documents={registryDetail.kind === "tenant" || registryDetail.kind === "unit" ? documentsByOwner[registryDetail.record.id] ?? [] : []} categorizedDocuments={registryDetail.kind === "property" ? categorizedDocumentsByOwner[registryDetail.record.id] ?? createEmptyCategorizedDocuments() : undefined} documentState={registryDocumentsState} onClose={() => { registryDocumentsRequestRef.current++; setRegistryDetail(null); setRegistryDocumentsState("idle"); }} onEdit={registryDetail.kind === "property" && !sessionPermissionSet.has("imoveis:editar") ? undefined : editRegistryDetail} />}
    {selectedExpense && <ExpenseDrawer expense={selectedExpense} onClose={() => setSelectedExpense(null)} onStatusChange={async (status, paidIso) => {
      try {
        let saved: Expense;
        if (status === "Pago" && selectedExpense.status !== "Pago") saved = await registryService.payExpense(selectedExpense, paidIso);
        else if (status !== "Pago" && selectedExpense.status === "Pago") saved = await registryService.reopenExpense(selectedExpense, "Reabertura pela gestão");
        else { notify("Pendente e vencido são derivados do vencimento; nada a alterar.", selectedExpense.id); return; }
        setExpenseRecords((records) => records.map((record) => record.databaseId === saved.databaseId ? saved : record));
        setSelectedExpense(saved);
        notify("Situação da despesa atualizada.", saved.id);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Não foi possível atualizar a despesa.", "erro");
      }
    }} />}
    {receiptOpen && selectedCharge && <ReceiptModal charge={selectedCharge} onClose={() => setReceiptOpen(false)} onSave={saveReceipt} />}
    {negotiationOpen && selectedCharge && <NegotiationModal charge={selectedCharge} negotiation={negotiationsByCharge[selectedCharge.id]} onClose={() => setNegotiationOpen(false)} onSave={saveNegotiation} />}
    {reportOpen && <ReportExportModal initialPortfolio={portfolioFilter} portfolioOptions={portfolioRecords} propertyOptions={propertyRecords} tenantOptions={tenantRecords} chargeOptions={chargeRecords} onClose={() => setReportOpen(false)} onExported={(filename) => notify("Relatório contábil gerado e pronto para download.", filename)} />}
    {agencyModalOpen && <AgencyModal agencies={agencyRecords} onClose={() => setAgencyModalOpen(false)} onSave={saveAgency} />}
    {form && <EntityForm kind={form} portfolio={form === "portfolio" ? editingPortfolio : null} property={form === "property" ? editingProperty : null} unit={form === "unit" ? editingUnit : null} tenant={form === "tenant" ? editingTenant : null} documents={(form === "tenant" && editingTenant) || (form === "unit" && editingUnit) ? documentsByOwner[(editingTenant ?? editingUnit)!.id] ?? [] : []} categorizedDocuments={form === "property" && editingProperty ? categorizedDocumentsByOwner[editingProperty.id] ?? createEmptyCategorizedDocuments() : undefined} chargeSourceContract={form === "charge" ? chargeSourceContract : null} portfolioOptions={portfolioRecords} propertyOptions={propertyRecords} unitOptions={unitRecords} tenantOptions={tenantRecords} agencyOptions={agencyRecords} contractOptions={contractRecords} chargeOptions={chargeRecords} supplierOptions={supplierRecords.map((supplier) => supplier.name)} onClose={() => { setForm(null); setEditingPortfolio(null); setEditingProperty(null); setEditingUnit(null); setEditingTenant(null); setChargeSourceContract(null); }} onSave={saveForm} />}
    {toast && <SuccessToast message={toast} onClose={dismissToast} />}
  </main></RecordGapsProvider>;
}

function SidebarGlyph({ name }: { name: string }) {
  const glyphs: Record<string, LucideIcon> = {
    "Operação": ClipboardList, "Estrutura": Landmark, "Locação": KeyRound, "Financeiro": WalletCards,
    "Visão geral": LayoutDashboard, "Carteiras": BriefcaseBusiness, "Imóveis": Building2, "Unidades": DoorOpen,
    "Locatários": UsersRound, "Contratos": FileSignature, "Cobranças": BadgeDollarSign, "Despesas": ReceiptText,
    "Obras": ClipboardList, "Cronograma": CalendarClock, "Equipe": UsersRound, "Usuários e permissões": ShieldCheck, "Logs e auditoria": Bug, "Migrações": ArrowRightLeft,
  };
  const Glyph = glyphs[name] ?? FileSignature;
  return <span className="sidebar-glyph sidebar-glyph-lucide" aria-hidden="true"><Glyph strokeWidth={1.8} /></span>;
}

function ModuleSwitcher({ module, onChange, canUseModuleOne, canUseModuleTwo }: { module: AppModule; onChange: (module: AppModule) => void; canUseModuleOne: boolean; canUseModuleTwo: boolean }) {
  const options: Array<{ value: AppModule; label: string; description: string }> = [
    ...(canUseModuleOne ? [{ value: "Módulo 1" as AppModule, label: "Locações", description: "Patrimônio e recebíveis" }] : []),
    ...(canUseModuleTwo ? [{ value: "Módulo 2" as AppModule, label: "Obras", description: "Planejamento e execução" }] : []),
  ];
  const activeIndex = options.findIndex((option) => option.value === module);
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(Math.max(0, activeIndex));
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeOption = options[activeIndex] ?? options[0];

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    window.requestAnimationFrame(() => optionRefs.current[highlightedIndex]?.focus());
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [highlightedIndex, open]);

  const openMenu = () => {
    setHighlightedIndex(Math.max(0, activeIndex));
    setOpen(true);
  };
  const chooseOption = (nextModule: AppModule) => {
    setOpen(false);
    onChange(nextModule);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openMenu();
    }
  };
  const handleOptionKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const nextIndex = (index + direction + options.length) % options.length;
      setHighlightedIndex(nextIndex);
      optionRefs.current[nextIndex]?.focus();
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const nextIndex = event.key === "Home" ? 0 : options.length - 1;
      setHighlightedIndex(nextIndex);
      optionRefs.current[nextIndex]?.focus();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      chooseOption(options[index].value);
    }
  };

  return <div ref={rootRef} className={`module-switcher ${open ? "is-open" : ""}`} data-module={module === "Módulo 1" ? "locacoes" : "obras"}>
    <span>Módulo de trabalho</span>
    <div className="module-switcher-field">
      <span className="module-switcher-mark" aria-hidden="true">{module === "Módulo 1" ? <KeyRound /> : <Building2 />}</span>
      <button type="button" ref={triggerRef} className="module-switcher-trigger" aria-haspopup="listbox" aria-expanded={open} aria-controls="module-switcher-options" onClick={() => open ? setOpen(false) : openMenu()} onKeyDown={handleTriggerKeyDown}>
        <span><strong>{activeOption.label}</strong><small>{activeOption.description}</small></span>
        <ChevronsUpDown className="module-switcher-caret" aria-hidden="true" />
      </button>
      {open && <div id="module-switcher-options" className="module-switcher-menu" role="listbox" aria-label="Módulo de trabalho">{options.map((option, index) => <button type="button" role="option" key={option.value} ref={(element) => { optionRefs.current[index] = element; }} aria-selected={option.value === module} className={option.value === module ? "active" : highlightedIndex === index ? "highlighted" : ""} onClick={() => chooseOption(option.value)} onKeyDown={(event) => handleOptionKeyDown(event, index)}><span className="module-switcher-option-mark" aria-hidden="true">{option.value === "Módulo 1" ? <KeyRound /> : <Building2 />}</span><span><strong>{option.label}</strong><small>{option.description}</small></span>{option.value === module && <Check aria-hidden="true" />}</button>)}</div>}
    </div>
  </div>;
}

function Sidebar({ session, module, page, attentionCount, pendingUserCount, canViewAdministration, canUseModuleOne, canUseModuleTwo, canViewPage, onModuleChange, onNavigate, onLogout, open, overlay, onClose, collapsed, onExpand, onToggleCollapsed }: { session: SessionInfo; module: AppModule; page: Page; attentionCount: number; pendingUserCount: number; canViewAdministration: boolean; canUseModuleOne: boolean; canUseModuleTwo: boolean; canViewPage: (page: Page, module?: AppModule) => boolean; onModuleChange: (module: AppModule) => void; onNavigate: (page: Page) => void; onLogout: () => void; open: boolean; overlay: boolean; onClose: () => void; collapsed: boolean; onExpand: () => void; onToggleCollapsed: () => void }) {
  const [openTheme, setOpenTheme] = useState<string | null>("Operação");
  const allGroups: Array<{ name: string; description: string; pages: Array<{ name: Page; count?: number }> }> = [
    { name: "Operação", description: "Acompanhamento diário", pages: [{ name: "Visão geral" }] },
    { name: "Estrutura", description: "Cadastros e patrimônio", pages: [{ name: "Carteiras" }, { name: "Imóveis" }, { name: "Unidades" }, { name: "Locatários" }] },
    { name: "Locação", description: "Contratos e recebíveis", pages: [{ name: "Contratos" }, { name: "Cobranças", count: attentionCount }] },
    { name: "Financeiro", description: "Obrigações financeiras", pages: [{ name: "Despesas" }] },
  ];
  const groups = allGroups.map(group => ({ ...group, pages: group.pages.filter(entry => canViewPage(entry.name, 'Módulo 1')) })).filter(group => group.pages.length);
  const allWorksItems: Array<{ name: string; description: string; page?: Page }> = [
    { name: "Visão geral", description: "Prioridades, agenda, equipe e financeiro", page: "Visão geral" },
    { name: "Obras", description: "Localizar e abrir cada obra", page: "Obras" },
  ];
  const worksItems = allWorksItems.filter(entry => !entry.page || canViewPage(entry.page, 'Módulo 2'));
  const compact = collapsed && !open;
  const item = (name: Page, count?: number) => <button type="button" onClick={() => onNavigate(name)} className={`nav-item ${page === name ? "active" : ""}`} aria-current={page === name ? "page" : undefined} title={compact ? name : undefined}><SidebarGlyph name={name} /><span className="nav-item-label">{name}</span>{count !== undefined && <b>{count}</b>}</button>;
  return <>
    {open && <button type="button" className="mobile-backdrop" onClick={onClose} aria-label="Fechar navegação" tabIndex={-1} aria-hidden="true" />}
    <aside id="app-sidebar" className={`sidebar ${open ? "sidebar-open" : ""} ${compact ? "sidebar-collapsed" : ""}`} aria-label={`Navegação do ${module}`} aria-hidden={overlay && !open ? true : undefined} inert={overlay && !open ? true : undefined}>
      <div className="sidebar-main">
        <div className="sidebar-brand">
          <div className="brand-mark sidebar-logo" aria-hidden="true"><span>L</span><i /><span>R</span></div>
          <div className="sidebar-brand-copy"><strong>Locações &amp; Recebíveis</strong><span>Gestão operacional</span></div>
          <button type="button" className="sidebar-collapse-button" onClick={onToggleCollapsed} aria-label={compact ? "Expandir navegação" : "Recolher navegação"} title={compact ? "Expandir navegação" : "Recolher navegação"}>{compact ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}</button>
          <button type="button" className="sidebar-mobile-close" onClick={onClose} aria-label="Fechar navegação"><X aria-hidden="true" /></button>
        </div>
        {(canUseModuleOne || canUseModuleTwo) && <ModuleSwitcher module={module} onChange={onModuleChange} canUseModuleOne={canUseModuleOne} canUseModuleTwo={canUseModuleTwo} />}
        <nav aria-label={`Navegação principal do ${module}`}>
          <p className="sidebar-nav-label">Navegação</p>
          {module === "Módulo 1" ? <div className="theme-list">{groups.map((group, index) => {
            const expanded = openTheme === group.name;
            const hasActivePage = group.pages.some((entry) => entry.name === page);
            const regionId = `sidebar-theme-${index}`;
            return <section className="theme-group" key={group.name}>
              <button type="button" className={`theme-toggle ${expanded ? "open" : ""} ${hasActivePage ? "has-active-page" : ""}`} onClick={() => { if (compact) onExpand(); setOpenTheme(expanded && !collapsed ? null : group.name); }} aria-expanded={expanded && !compact} aria-controls={regionId} title={compact ? group.name : undefined}>
                <span className="theme-identity"><SidebarGlyph name={group.name} /><span className="theme-copy"><strong>{group.name}</strong><small>{group.description}</small></span></span>
                <span className="theme-chevron-shell" aria-hidden="true"><span className="theme-chevron" /></span>
              </button>
              {expanded && !compact && <div className="theme-pages" id={regionId}>{group.pages.map((entry) => <div key={entry.name}>{item(entry.name, entry.count)}</div>)}</div>}
            </section>;
          })}</div> : <div className="works-sidebar-menu">{worksItems.map((entry) => {
            const active = entry.page === page || (entry.page === "Obras" && (page === "Nova obra" || page === "Detalhe da obra"));
            return <button type="button" key={entry.name} className={active ? "active" : ""} disabled={!entry.page} aria-current={active ? "page" : undefined} onClick={() => entry.page && onNavigate(entry.page)}><SidebarGlyph name={entry.name} /><span><strong>{entry.name}</strong><small>{entry.description}</small></span>{!entry.page && <b>Em breve</b>}</button>;
          })}</div>}
          {canViewAdministration && <div className="sidebar-administration"><p className="sidebar-nav-label">Administração</p>{canViewPage('Usuários e permissões') && item("Usuários e permissões", pendingUserCount || undefined)}{canViewPage('Logs e auditoria') && item("Logs e auditoria")}{canViewPage('Migrações') && item("Migrações")}</div>}
        </nav>
      </div>
      <footer className="sidebar-footer">
        <div className="sidebar-account">
          <div className="avatar-shell"><div className="avatar">{session.usuario.nome.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}</div><span /></div>
          <div className="account-copy" title={session.usuario.email}><strong>{session.usuario.nome}</strong><span>{session.usuario.perfilCodigo === 'master' ? 'Master' : session.usuario.perfilCodigo === 'gestor' ? 'Gestor' : 'Usuário'}</span></div>
          <button type="button" className="logout-button" onClick={onLogout} aria-label="Sair do sistema" title="Sair"><LogOut className="logout-icon" aria-hidden="true" /><em>Sair</em></button>
        </div>
      </footer>
    </aside>
  </>;
}

function PageHeading({ eyebrow, title, description, action, onAction }: { eyebrow: string; title: string; description: string; action?: string; onAction?: () => void }) {
  return <section className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{action && onAction && <button type="button" className="primary-button button-with-icon" onClick={onAction}><Plus aria-hidden="true" />{action}</button>}</section>;
}

function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <div className="search-field"><Search aria-hidden="true" /><input type="search" aria-label="Buscar" placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} /></div>;
}

function FilterSelect({ label, value, onChange, children, active = false, variant = "filter", wide = false }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode; active?: boolean; variant?: "filter" | "sort"; wide?: boolean }) {
  return <label className={`filter-select ${active ? "is-active" : ""} ${wide ? "filter-select-wide" : ""}`}>
    <span className="sr-only">{label}</span>
    {variant === "sort" ? <ArrowUpDown className="filter-select-icon" aria-hidden="true" /> : <SlidersHorizontal className="filter-select-icon" aria-hidden="true" />}
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
    <span className="filter-select-chevron" aria-hidden="true" />
  </label>;
}

function PortfolioFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const portfolios = useContext(PortfolioOptionsContext);
  return <FilterSelect label="Filtrar por carteira" value={value} onChange={onChange} active={value !== "Todas as carteiras"}><option>Todas as carteiras</option>{portfolios.map((portfolio) => <option key={portfolio.id}>{portfolio.name}</option>)}</FilterSelect>;
}

function ConnectionBanner({ onRetry }: { onRetry: () => void }) {
  return <aside className="connection-banner" role="alert"><span aria-hidden="true"><WifiOff /></span><div><strong>Sem conexão</strong><p>Os dados exibidos podem estar desatualizados. Reconecte para continuar salvando.</p></div><button type="button" className="secondary-button button-with-icon" onClick={onRetry}><RotateCcw aria-hidden="true" />Tentar novamente</button></aside>;
}

function SystemError({ onRetry, compact = false }: { onRetry: () => void; compact?: boolean }) {
  return <section className={`system-error ${compact ? "system-error-compact" : ""}`} role="alert"><span aria-hidden="true"><TriangleAlert /></span><div><h3>Não foi possível carregar os dados</h3><p>Confira sua conexão e tente novamente. Nenhuma alteração foi perdida.</p></div><button type="button" className="primary-button button-with-icon" onClick={onRetry}><RotateCcw aria-hidden="true" />Tentar novamente</button></section>;
}

function AuthenticatedPageSkeleton({ variant = "list" }: { variant?: "dashboard" | "list" | "ledger" | "detail" }) {
  return <div className={`page-skeleton page-skeleton-${variant}`} role="status" aria-live="polite">
    <span className="sr-only">Carregando conteúdo</span>
    <div className="skeleton-heading"><i /><i /></div>
    {variant === "dashboard" ? <>
      <div className="skeleton-hero" />
      <div className="skeleton-split"><i /><i /></div>
    </> : variant === "detail" ? <>
      <div className="skeleton-hero skeleton-hero-detail" />
      <div className="skeleton-tabs">{Array.from({ length: 5 }, (_, index) => <i key={index} />)}</div>
      <div className="skeleton-split"><i /><i /></div>
    </> : variant === "ledger" ? <>
      <div className="skeleton-cards">{Array.from({ length: 4 }, (_, index) => <i key={index} />)}</div>
      <div className="skeleton-rows">{Array.from({ length: 5 }, (_, index) => <i key={index} />)}</div>
    </> : <>
      <div className="skeleton-cards">{Array.from({ length: 4 }, (_, index) => <i key={index} />)}</div>
      <div className="skeleton-toolbar" />
      <div className="skeleton-grid">{Array.from({ length: 6 }, (_, index) => <i key={index} />)}</div>
    </>}
  </div>;
}

function SuccessToast({ message, onClose }: { message: Exclude<ToastMessage, null>; onClose: () => void }) {
  return <div className="toast" role="status" aria-live="polite" aria-atomic="true">
    <span className="toast-icon" aria-hidden="true"><CircleCheck /></span>
    <div><strong>{message.message}</strong><small>Referência: {message.reference}</small></div>
    <button type="button" className="toast-close" onClick={onClose} aria-label="Fechar notificação"><X aria-hidden="true" /></button>
    <i className="toast-progress" aria-hidden="true" />
  </div>;
}

function InlineFieldError({ message }: { message: string }) {
  if (!message) return null;
  return <p className="inline-field-error" id="entity-form-error" role="alert"><span aria-hidden="true"><TriangleAlert /></span>{message}</p>;
}

function TableSection({ toolbar, children, footer }: { toolbar: ReactNode; children: ReactNode; footer: ReactNode }) {
  return <section className="table-section"><div className="table-toolbar">{toolbar}</div><div className="table-wrap">{children}</div><div className="table-footer">{footer}</div></section>;
}

function EmptyState({ filtered, entity = "registro", mark = "00", eyebrow = "Base pronta para começar", title, description, action, onAction, onClear, tone = "neutral" }: { filtered?: boolean; entity?: string; mark?: string; eyebrow?: string; title?: string; description?: string; action?: string; onAction?: () => void; onClear?: () => void; tone?: "neutral" | "portfolio" | "property" | "unit" | "tenant" | "contract" | "charge" | "expense" }) {
  const hasActiveFilter = useContext(FilterStateContext);
  const isFiltered = filtered ?? hasActiveFilter;
  const resolvedTitle = isFiltered ? "Nenhum resultado encontrado" : title ?? `Nenhum ${entity} cadastrado`;
  const resolvedDescription = isFiltered ? "Os dados continuam preservados. Limpe os filtros ou ajuste a busca para visualizar outros registros." : description ?? `Quando houver algum ${entity}, ele aparecerá aqui.`;
  return <section className={`empty-state empty-state-${isFiltered ? "filtered" : tone}`} aria-live="polite">
    <div className="empty-state-copy">
      <p className="empty-state-eyebrow"><span aria-hidden="true">{isFiltered ? "↺" : mark}</span>{isFiltered ? "Busca sem correspondência" : eyebrow}</p>
      <h3>{resolvedTitle}</h3>
      <p>{resolvedDescription}</p>
      <div className="empty-state-actions">
        {isFiltered && onClear && <button type="button" className="primary-button button-with-icon" onClick={onClear}><RotateCcw aria-hidden="true" />Limpar filtros</button>}
        {action && onAction && <button type="button" className={`${isFiltered ? "secondary-button" : "primary-button"} button-with-icon`} onClick={onAction}><Plus aria-hidden="true" />{action}</button>}
      </div>
    </div>
    <div className="empty-state-visual" aria-hidden="true">
      <span className="empty-state-orbit" />
      <span className="empty-state-sheet"><b>{isFiltered ? "?" : mark}</b><i /><i /><em>{isFiltered ? <Search /> : <Plus />}</em></span>
    </div>
  </section>;
}

function CompactEmptyState({ mark, title, description, tone = "neutral" }: { mark: string; title: string; description: string; tone?: "neutral" | "success" | "charge" | "tenant" }) {
  return <div className={`compact-empty-state compact-empty-state-${tone}`}><span aria-hidden="true">{mark}</span><div><strong>{title}</strong><p>{description}</p></div></div>;
}
function UnitPills({ values }: { values: string[] }) { return <div className="tag-list">{values.map((value) => <span key={value}>{value}</span>)}</div>; }
function tenantInitials(name: string) {
  const ignoredWords = new Set(["ltda.", "ltda", "s/a", "sa", "de", "da", "do", "dos", "das"]);
  const words = name.split(/\s+/).filter((word) => word && !ignoredWords.has(word.toLowerCase()));
  return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
}

function WorkStatusBadge({ status }: { status: WorkStatus }) {
  const statusClass: Record<WorkStatus, string> = {
    Planejada: "planned",
    "Em andamento": "active",
    Pausada: "paused",
    Concluída: "completed",
    Cancelada: "cancelled",
  };
  return <span className={`work-status work-status-${statusClass[status]}`}><i aria-hidden="true" />{status}</span>;
}

function WorkAttentionIcon({ kind }: { kind: WorkAttention["kind"] }) {
  if (kind === "schedule") return <CalendarClock aria-hidden="true" />;
  if (kind === "update") return <ClipboardList aria-hidden="true" />;
  if (kind === "payment" || kind === "supplier") return <HandCoins aria-hidden="true" />;
  return <TriangleAlert aria-hidden="true" />;
}

function workAttentionDestination(kind: WorkAttention["kind"]): { tab: WorkDetailTab; label: string } {
  if (kind === "schedule") return { tab: "Planejamento", label: "Abrir planejamento" };
  if (kind === "update") return { tab: "Resumo", label: "Ver pendências" };
  if (kind === "supplier") return { tab: "Fornecedores", label: "Ver fornecedores" };
  return { tab: "Financeiro", label: "Abrir financeiro" };
}

function WorksDashboardPage({ works, costsByWorkId, panel, onNewWork, onOpenWork, onNavigate }: { works: WorkRecord[]; costsByWorkId: Record<string, WorkCostSummary>; panel: WorkPanelRecord; onNewWork: () => void; onOpenWork: (work: WorkRecord, initialTab?: WorkDetailTab) => void; onNavigate: (page: Page) => void }) {
  const [propertyFilter, setPropertyFilter] = useState("Todos os imóveis");
  const [periodFilter, setPeriodFilter] = useState("Próximos 30 dias");
  const positionDateIso = panel.positionDateIso || new Date().toLocaleDateString('en-CA');
  const future = new Date(`${positionDateIso}T12:00:00Z`);
  future.setUTCDate(future.getUTCDate() + 30);
  const futureDateIso = future.toISOString().slice(0, 10);
  const properties = Array.from(new Set(works.map((work) => work.property))).sort((left, right) => left.localeCompare(right, "pt-BR"));
  const periodRange = periodFilter === 'Próximos 30 dias' ? { start: positionDateIso, end: futureDateIso }
    : periodFilter === 'Este mês' ? { start: `${positionDateIso.slice(0, 7)}-01`, end: `${positionDateIso.slice(0, 7)}-31` } : null;
  const matchesProperty = (property: string) => propertyFilter === "Todos os imóveis" || property === propertyFilter;
  const matchesDate = (start: string, end: string) => !periodRange || (start <= periodRange.end && end >= periodRange.start);
  const scopedWorks = works.filter((work) => matchesProperty(work.property) && matchesDate(work.startDateIso, work.endDateIso));
  const scopedWorkIds = new Set(scopedWorks.map((work) => work.id));
  const attentions = panel.attentions.filter((attention) => scopedWorkIds.has(attention.workId));
  const commitments = panel.commitments.filter((commitment) => scopedWorkIds.has(commitment.workId) && (!periodRange || (commitment.dateIso >= periodRange.start && commitment.dateIso <= periodRange.end)));
  const dashboardRisk = (work: WorkRecord) => work.status !== 'Concluída' && work.status !== 'Cancelada' && work.endDateIso < positionDateIso
    ? 'Em atraso' : work.risk;
  const activeWorks = scopedWorks.filter((work) => work.status === "Em andamento" || work.status === "Pausada").sort((left, right) => {
    const riskOrder = { "Em atraso": 0, Atenção: 1, "Dentro do prazo": 2, Concluída: 3 };
    return riskOrder[dashboardRisk(left)] - riskOrder[dashboardRisk(right)] || left.endDateIso.localeCompare(right.endDateIso);
  });
  const inProgress = scopedWorks.filter((work) => work.status === "Em andamento").length;
  const delayed = scopedWorks.filter((work) => dashboardRisk(work) === "Em atraso").length;
  const activeCostSummaries = scopedWorks.filter((work) => work.status !== "Cancelada").map((work) => costsByWorkId[work.id]);
  const teamCosts = activeCostSummaries.reduce((sum, costs) => sum + (costs?.teamCost ?? 0), 0);
  const supplierCosts = activeCostSummaries.reduce((sum, costs) => sum + (costs?.supplierContracted ?? 0), 0);
  const supplierPaid = activeCostSummaries.reduce((sum, costs) => sum + (costs?.supplierPaid ?? 0), 0);
  const supplierPending = Math.max(0, supplierCosts - supplierPaid);
  const totalOperationalCosts = teamCosts + supplierCosts;
  const featuredWork = activeWorks[0] ?? scopedWorks[0];
  const featuredAttention = attentions[0];
  const featuredCosts = featuredWork ? costsByWorkId[featuredWork.id] : undefined;
  const featuredSupplierPaid = featuredCosts?.supplierContracted ? Math.round((featuredCosts.supplierPaid / featuredCosts.supplierContracted) * 100) : 0;
  const averageProgress = activeWorks.length > 0 ? Math.round(activeWorks.reduce((sum, work) => sum + work.progress, 0) / activeWorks.length) : 0;
  const inProgressRatio = scopedWorks.length > 0 ? Math.round((inProgress / scopedWorks.length) * 100) : 0;
  const delayedRatio = scopedWorks.length > 0 ? Math.round((delayed / scopedWorks.length) * 100) : 0;
  const supplierShareRatio = totalOperationalCosts > 0 ? Math.round((supplierCosts / totalOperationalCosts) * 100) : 0;
  const supplierPendingRatio = supplierCosts > 0 ? Math.round((supplierPending / supplierCosts) * 100) : 0;
  const filtersActive = propertyFilter !== "Todos os imóveis" || periodFilter !== "Próximos 30 dias";
  const openAttention = (attention: WorkAttention) => {
    const work = works.find((record) => record.id === attention.workId);
    if (work) onOpenWork(work, workAttentionDestination(attention.kind).tab);
  };

  return <div className="works-dashboard">
    <section className="works-dashboard-heading" aria-labelledby="works-dashboard-title">
      <div><p className="eyebrow">Módulo 2 · Gestão de Obras</p><h1 id="works-dashboard-title">Visão geral</h1><p>Acompanhe primeiro o que precisa de atenção e depois o andamento das obras.</p></div>
      <button type="button" className="primary-button button-with-icon works-new-button" onClick={onNewWork}><Plus aria-hidden="true" />Nova obra</button>
    </section>

    <section className="works-dashboard-toolbar" aria-label="Filtros da visão geral">
      <div className="works-dashboard-date"><span><CalendarClock aria-hidden="true" /></span><div><strong>Posição da operação</strong><small>{formatExpenseDate(positionDateIso)} · dados persistidos</small></div></div>
      <div className="works-dashboard-filters">
        <label><span>Imóvel</span><select value={propertyFilter} onChange={(event) => setPropertyFilter(event.target.value)} aria-label="Filtrar visão geral por imóvel"><option>Todos os imóveis</option>{properties.map((property) => <option key={property}>{property}</option>)}</select></label>
        <label><span>Período</span><select value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)} aria-label="Filtrar visão geral por período"><option>Próximos 30 dias</option><option>Este mês</option><option>Todo o período</option></select></label>
        <button type="button" className="secondary-button button-with-icon works-clear-filters" disabled={!filtersActive} onClick={() => { setPropertyFilter("Todos os imóveis"); setPeriodFilter("Próximos 30 dias"); }}><RotateCcw aria-hidden="true" />Limpar</button>
      </div>
    </section>

    <section className="works-dashboard-stage" aria-label="Destaques da operação">
      {featuredWork ? <button type="button" className="works-featured-work" onClick={() => onOpenWork(featuredWork)}>
        <img src={propertyCoverImagesByName[featuredWork.property] ?? fallbackPropertyCover} alt={`Fachada de ${featuredWork.property}`} width="960" height="620" />
        <span className="works-featured-shade" aria-hidden="true" />
        <span className="works-featured-topline"><b>Obra em destaque</b><em className={`works-featured-risk works-featured-risk-${dashboardRisk(featuredWork) === "Em atraso" ? "danger" : dashboardRisk(featuredWork) === "Atenção" ? "warning" : "ok"}`}>{dashboardRisk(featuredWork)}</em></span>
        <span className="works-featured-content">
          <small>{featuredWork.id} · {featuredWork.property}{featuredWork.unit ? ` · ${featuredWork.unit}` : ""}</small>
          <strong>{featuredWork.title}</strong>
          <span className="works-featured-next"><i aria-hidden="true"><ClipboardList /></i><span><small>Próximo marco</small><b>{featuredWork.nextActivity}</b></span></span>
          <span className="works-featured-stats">
            <span><small>Progresso</small><b>{featuredWork.progress}%</b></span>
            <span><small>Prazo final</small><b>{featuredWork.endLabel}</b></span>
            <span><small>Fornecedores pagos</small><b>{featuredSupplierPaid}%</b></span>
          </span>
          <span className="works-featured-progress" role="progressbar" aria-valuenow={featuredWork.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso de ${featuredWork.title}`}><i style={{ width: `${featuredWork.progress}%` }} /></span>
          <span className="works-featured-footer"><span>Responsável · {featuredWork.manager}</span><b>Ver obra <ArrowRight aria-hidden="true" /></b></span>
        </span>
      </button> : <article className="works-featured-empty"><CompactEmptyState mark="OB" title="Nenhuma obra neste filtro" description="Escolha outro imóvel ou período para visualizar os destaques." /></article>}

      <article className="works-priority-panel" aria-labelledby="works-attention-title">
        <header><div><p className="eyebrow">Prioridades do dia</p><h2 id="works-attention-title">O que pede ação agora</h2><span>Uma leitura rápida para decidir por onde começar.</span></div><b>{attentions.length}</b></header>
        {featuredAttention ? <>
          <button type="button" className={`works-priority-main works-priority-${featuredAttention.tone}`} onClick={() => openAttention(featuredAttention)} aria-label={`${featuredAttention.title}. ${workAttentionDestination(featuredAttention.kind).label} da obra ${featuredAttention.workId}`}>
            <span className="works-priority-icon"><WorkAttentionIcon kind={featuredAttention.kind} /></span>
            <span className="works-priority-copy"><small>Prioridade principal</small><strong>{featuredAttention.title}</strong><span className="works-priority-description">{featuredAttention.description}</span><em>{featuredAttention.workId} · {featuredAttention.meta}</em><span className="works-priority-action">{workAttentionDestination(featuredAttention.kind).label}</span></span>
            <ArrowRight aria-hidden="true" />
          </button>
          {attentions.length > 1 ? <div className="works-priority-list">{attentions.slice(1).map((attention) => {
            const destination = workAttentionDestination(attention.kind);
            return <button type="button" key={attention.id} className={`works-priority-item works-priority-${attention.tone}`} onClick={() => openAttention(attention)} aria-label={`${attention.title}. ${destination.label} da obra ${attention.workId}`}><i aria-hidden="true"><WorkAttentionIcon kind={attention.kind} /></i><span><strong>{attention.title}</strong><small>{attention.workId} · {attention.meta}</small><em>{destination.label}</em></span><ArrowRight aria-hidden="true" /></button>;
          })}</div> : null}
        </> : <CompactEmptyState mark="✓" tone="success" title="Nada exige atenção neste filtro" description="Troque o imóvel ou o período para consultar outras obras." />}
      </article>
    </section>

    <section className="works-metrics" aria-label="Indicadores essenciais das obras">
      <article className="works-metric works-metric-active"><span><ClipboardList aria-hidden="true" /></span><div><small>Obras em andamento</small><strong>{inProgress}</strong><p>{averageProgress}% de avanço médio nas obras ativas</p><i className="works-metric-track" role="progressbar" aria-valuenow={inProgressRatio} aria-valuemin={0} aria-valuemax={100} aria-label={`${inProgressRatio}% das obras estão em andamento`}><b style={{ width: `${inProgressRatio}%` }} /></i></div></article>
      <article className="works-metric works-metric-danger"><span><TriangleAlert aria-hidden="true" /></span><div><small>Obras em atraso</small><strong>{delayed}</strong><p>{delayed === 1 ? "1 obra requer ação hoje" : `${delayed} obras requerem ação hoje`}</p><i className="works-metric-track" role="progressbar" aria-valuenow={delayedRatio} aria-valuemin={0} aria-valuemax={100} aria-label={`${delayedRatio}% das obras estão em atraso`}><b style={{ width: `${delayedRatio}%` }} /></i></div></article>
      <article className="works-metric works-metric-spent"><span><HandCoins aria-hidden="true" /></span><div><small>Custos das obras</small><strong>{brl.format(totalOperationalCosts)}</strong><p>Equipe {brl.format(teamCosts)} · fornecedores {brl.format(supplierCosts)}</p><i className="works-metric-track" role="progressbar" aria-valuenow={supplierShareRatio} aria-valuemin={0} aria-valuemax={100} aria-label={`${supplierShareRatio}% dos custos são de fornecedores`}><b style={{ width: `${supplierShareRatio}%` }} /></i></div></article>
      <article className={`works-metric ${supplierPending > 0 ? "works-metric-balance" : "works-metric-active"}`}><span><WalletCards aria-hidden="true" /></span><div><small>Pendente a fornecedores</small><strong>{brl.format(supplierPending)}</strong><p>{brl.format(supplierPaid)} já pagos nos contratos</p><i className="works-metric-track" role="progressbar" aria-valuenow={supplierPendingRatio} aria-valuemin={0} aria-valuemax={100} aria-label={`${supplierPendingRatio}% dos contratos com fornecedores está pendente`}><b style={{ width: `${supplierPendingRatio}%` }} /></i></div></article>
    </section>

    <section className="works-dashboard-grid">
      <article className="works-active-panel" aria-labelledby="works-active-title">
        <header><div><p className="eyebrow">Execução</p><h2 id="works-active-title">Obras em andamento</h2><span>Progresso, próxima atividade e prazo em uma única leitura.</span></div><button type="button" className="works-section-link" onClick={() => onNavigate("Obras")}>Ver todas ({activeWorks.length})<ArrowRight aria-hidden="true" /></button></header>
        {activeWorks.length > 0 ? <div className="works-active-list">{activeWorks.slice(0, 5).map((work) => <button type="button" className="works-active-row" key={work.id} onClick={() => onOpenWork(work)}>
          <span className="works-active-identity"><small>{work.id} · {work.property}</small><strong>{work.title}</strong><em>{work.manager}</em></span>
          <span className="works-active-next"><small>Próxima atividade</small><strong>{work.nextActivity}</strong><em>{work.lastUpdateLabel}</em></span>
          <span className="works-active-progress"><span><small>Progresso</small><strong>{work.progress}%</strong></span><i role="progressbar" aria-valuenow={work.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso de ${work.title}`}><b style={{ width: `${work.progress}%` }} /></i></span>
          <span className="works-active-deadline"><WorkStatusBadge status={work.status} /><small className={`work-risk work-risk-${work.risk === "Em atraso" ? "danger" : work.risk === "Atenção" ? "warning" : "ok"}`}>{work.risk}</small><strong>{work.endLabel}</strong></span>
          <ArrowRight aria-hidden="true" />
        </button>)}</div> : <CompactEmptyState mark="OB" title="Nenhuma obra ativa neste filtro" description="Escolha outro imóvel ou período para visualizar o andamento." />}
      </article>

      <aside className="works-commitments-panel" aria-labelledby="works-commitments-title">
        <header><div><p className="eyebrow">Próximas datas</p><h2 id="works-commitments-title">Agenda das obras</h2></div></header>
        {commitments.length > 0 ? <div className="works-commitments-list">{commitments.slice(0, 5).map((commitment) => {
          const work = works.find((record) => record.id === commitment.workId);
          return <button type="button" key={commitment.id} onClick={() => work && onOpenWork(work, "Planejamento")} aria-label={`${commitment.title}. Abrir planejamento da obra ${commitment.workId}`}><time dateTime={commitment.dateIso}><strong>{commitment.day}</strong><small>{commitment.month}</small></time><span><strong>{commitment.title}</strong><small>{commitment.description}</small><em className={`commitment-${commitment.status === "Atrasado" ? "danger" : commitment.status === "Hoje" ? "today" : "next"}`}>{commitment.status}</em></span><ArrowRight aria-hidden="true" /></button>;
        })}</div> : <CompactEmptyState mark="00" title="Sem compromissos neste período" description="As próximas atividades das obras aparecerão aqui." />}
      </aside>
    </section>
  </div>;
}

function WorksListPage({ works, costsByWorkId, onNewWork, onEditWork, onOpenWork }: { works: WorkRecord[]; costsByWorkId: Record<string, WorkCostSummary>; onNewWork: () => void; onEditWork: (work: WorkRecord) => void; onOpenWork: (work: WorkRecord) => void }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todas as situações");
  const [propertyFilter, setPropertyFilter] = useState("Todos os imóveis");
  const [managerFilter, setManagerFilter] = useState("Todos os responsáveis");
  const [priorityFilter, setPriorityFilter] = useState("Todas as prioridades");
  const [periodFilter, setPeriodFilter] = useState("Todo o período");
  const [onlyDelayed, setOnlyDelayed] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [sortBy, setSortBy] = useState("priority");
  const [view, setView] = useState<"cards" | "table">("cards");
  const properties = Array.from(new Set(works.map((work) => work.property))).sort((left, right) => left.localeCompare(right, "pt-BR"));
  const managers = Array.from(new Set(works.map((work) => work.manager))).sort((left, right) => left.localeCompare(right, "pt-BR"));
  const [currentYear, currentMonth] = WORKS_DEMO_DATE_ISO.split("-").map(Number);
  const currentMonthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" })
    .format(new Date(currentYear, currentMonth - 1, 1)).replace(/^./, (letter) => letter.toUpperCase());
  const currentMonthEnd = `${currentYear}-${String(currentMonth).padStart(2, "0")}-${String(new Date(Date.UTC(currentYear, currentMonth, 0)).getUTCDate()).padStart(2, "0")}`;
  const periodRange = periodFilter === currentMonthLabel
    ? { start: `${WORKS_DEMO_DATE_ISO.slice(0, 7)}-01`, end: currentMonthEnd }
    : periodFilter === "Próximos 30 dias"
      ? { start: WORKS_DEMO_DATE_ISO, end: addDaysIso(WORKS_DEMO_DATE_ISO, 30) }
      : null;
  const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const normalizedQuery = normalizeSearch(query.trim());
  const priorityRank: Record<WorkRecord["priority"], number> = { Urgente: 0, Alta: 1, Média: 2, Baixa: 3 };
  const filteredWorks = works.filter((work) => {
    const searchable = normalizeSearch([work.id, work.title, work.property, work.unit ?? "", work.manager, work.nextActivity].join(" "));
    const matchesQuery = !normalizedQuery || searchable.includes(normalizedQuery);
    const matchesStatus = statusFilter === "Todas as situações" || work.status === statusFilter;
    const matchesProperty = propertyFilter === "Todos os imóveis" || work.property === propertyFilter;
    const matchesManager = managerFilter === "Todos os responsáveis" || work.manager === managerFilter;
    const matchesPriority = priorityFilter === "Todas as prioridades" || work.priority === priorityFilter;
    const matchesPeriod = !periodRange || (work.startDateIso <= periodRange.end && work.endDateIso >= periodRange.start);
    const matchesDelay = !onlyDelayed || work.risk === "Em atraso";
    return matchesQuery && matchesStatus && matchesProperty && matchesManager && matchesPriority && matchesPeriod && matchesDelay;
  }).sort((left, right) => {
    if (sortBy === "due") return left.endDateIso.localeCompare(right.endDateIso) || priorityRank[left.priority] - priorityRank[right.priority];
    if (sortBy === "updated") return right.updatedAtIso.localeCompare(left.updatedAtIso);
    if (sortBy === "cost") return (costsByWorkId[right.id]?.totalCommitted ?? 0) - (costsByWorkId[left.id]?.totalCommitted ?? 0);
    return priorityRank[left.priority] - priorityRank[right.priority] || left.endDateIso.localeCompare(right.endDateIso);
  });
  const executionWorks = filteredWorks.filter((work) => work.status === "Em andamento");
  const filteredInProgress = executionWorks.length;
  const filteredPaused = filteredWorks.filter((work) => work.status === "Pausada").length;
  const filteredCompleted = filteredWorks.filter((work) => work.status === "Concluída").length;
  const filteredAttention = filteredWorks.filter((work) => work.status !== "Concluída" && work.status !== "Cancelada" && (work.risk === "Em atraso" || work.risk === "Atenção")).length;
  const advancedFilterCount = [managerFilter !== "Todos os responsáveis", priorityFilter !== "Todas as prioridades", periodFilter !== "Todo o período", onlyDelayed].filter(Boolean).length;
  const filtersActive = Boolean(query || statusFilter !== "Todas as situações" || propertyFilter !== "Todos os imóveis" || managerFilter !== "Todos os responsáveis" || priorityFilter !== "Todas as prioridades" || periodFilter !== "Todo o período" || onlyDelayed);
  const clearFilters = () => {
    setQuery("");
    setStatusFilter("Todas as situações");
    setPropertyFilter("Todos os imóveis");
    setManagerFilter("Todos os responsáveis");
    setPriorityFilter("Todas as prioridades");
    setPeriodFilter("Todo o período");
    setOnlyDelayed(false);
    setSortBy("priority");
  };

  return <div className="works-list-page">
    <section className="works-dashboard-heading works-list-heading" aria-labelledby="works-list-title">
      <div><p className="eyebrow">Módulo 2 · Gestão de Obras</p><h1 id="works-list-title">Obras</h1><p>Localize obras, reparos e manutenções sem precisar abrir cada cadastro.</p></div>
      <button type="button" className="primary-button button-with-icon works-new-button" onClick={onNewWork}><Plus aria-hidden="true" />Nova obra</button>
    </section>

    <section className="works-list-summary" aria-label="Resumo das obras filtradas">
      <div className="works-list-summary-lead">
        <p className="works-list-summary-eyebrow">Resultado da consulta</p>
        <p className="works-list-summary-count"><strong>{filteredWorks.length}</strong><span>{filteredWorks.length === 1 ? "obra encontrada" : "obras encontradas"}</span></p>
        <small className="works-list-summary-note">{filtersActive ? "Considerando os filtros atuais" : "Considerando toda a base"}</small>
        <span className="structure-overview-spark" aria-hidden="true"><i /><i /><i /></span>
      </div>
      <div className="works-list-summary-stats">
        <span className="s-active"><small className="works-summary-stat-label">Em andamento</small><b>{filteredInProgress}</b><em>obras em execução</em><span className="structure-overview-icon" aria-hidden="true"><ClipboardList /></span></span>
        <span className={filteredAttention > 0 ? "attention" : ""}><small className="works-summary-stat-label">Requerem atenção</small><b>{filteredAttention}</b><em>com risco ou atraso</em><span className="structure-overview-icon" aria-hidden="true"><TriangleAlert /></span></span>
        <span className="s-paused"><small className="works-summary-stat-label">Pausadas</small><b>{filteredPaused}</b><em>aguardam retomada</em><span className="structure-overview-icon" aria-hidden="true"><Pause /></span></span>
        <span className="s-done"><small className="works-summary-stat-label">Concluídas</small><b>{filteredCompleted}</b><em>finalizadas</em><span className="structure-overview-icon" aria-hidden="true"><CircleCheck /></span></span>
      </div>
    </section>

    <section className="works-list-controls" aria-label="Busca e filtros de obras">
      <div className="works-list-primary-controls">
        <div className="works-list-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por obra, código, imóvel ou responsável" aria-label="Buscar obras" /></div>
        <label className={statusFilter !== "Todas as situações" ? "active" : ""}><span>Situação</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>Todas as situações</option><option>Planejada</option><option>Em andamento</option><option>Pausada</option><option>Concluída</option><option>Cancelada</option></select></label>
        <label className={propertyFilter !== "Todos os imóveis" ? "active" : ""}><span>Imóvel</span><select value={propertyFilter} onChange={(event) => setPropertyFilter(event.target.value)}><option>Todos os imóveis</option>{properties.map((property) => <option key={property}>{property}</option>)}</select></label>
        <button type="button" className={`secondary-button button-with-icon works-more-filters ${advancedOpen ? "active" : ""}`} aria-expanded={advancedOpen} aria-controls="works-advanced-filters" onClick={() => setAdvancedOpen((current) => !current)}><SlidersHorizontal aria-hidden="true" />Mais filtros{advancedFilterCount > 0 ? <b aria-label={`${advancedFilterCount} filtros adicionais ativos`}>{advancedFilterCount}</b> : null}</button>
      </div>
      {advancedOpen && <div className="works-list-advanced" id="works-advanced-filters">
        <label className={managerFilter !== "Todos os responsáveis" ? "active" : ""}><span>Responsável</span><select value={managerFilter} onChange={(event) => setManagerFilter(event.target.value)}><option>Todos os responsáveis</option>{managers.map((manager) => <option key={manager}>{manager}</option>)}</select></label>
        <label className={priorityFilter !== "Todas as prioridades" ? "active" : ""}><span>Prioridade</span><select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option>Todas as prioridades</option><option>Urgente</option><option>Alta</option><option>Média</option><option>Baixa</option></select></label>
        <label className={periodFilter !== "Todo o período" ? "active" : ""}><span>Período</span><select value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)}><option>Todo o período</option><option>{currentMonthLabel}</option><option>Próximos 30 dias</option></select></label>
        <label className="works-delayed-check"><input type="checkbox" checked={onlyDelayed} onChange={(event) => setOnlyDelayed(event.target.checked)} /><span><strong>Somente obras atrasadas</strong><small>Mostra obras que já ultrapassaram o prazo.</small></span></label>
      </div>}
      <footer><span aria-live="polite"><strong>{filteredWorks.length}</strong> de {works.length} obras</span><button type="button" className="text-button button-with-icon" disabled={!filtersActive} onClick={clearFilters}><RotateCcw aria-hidden="true" />Limpar filtros</button></footer>
    </section>

    <section className="works-catalog" aria-labelledby="works-catalog-title">
      <header><div><p className="eyebrow">Consulta operacional</p><h2 id="works-catalog-title">Obras cadastradas</h2><span>Abra os detalhes ou edite os dados principais de uma obra.</span></div><div className="works-catalog-header-end"><label><ArrowUpDown aria-hidden="true" /><span className="works-catalog-sort-label">Ordenar por</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Ordenar obras"><option value="priority">Prioridade: maior primeiro</option><option value="due">Prazo: mais próximo</option><option value="updated">Atualização: mais recente</option><option value="cost">Custo total: maior valor</option></select></label><div className="works-catalog-view-switch" role="group" aria-label="Forma de visualização"><button type="button" aria-pressed={view === "cards"} aria-controls="works-catalog-results" onClick={() => setView("cards")}><LayoutDashboard aria-hidden="true" />Cards</button><button type="button" aria-pressed={view === "table"} aria-controls="works-catalog-results" onClick={() => setView("table")}><ClipboardList aria-hidden="true" />Tabela</button></div></div></header>
      <div id="works-catalog-results">
      {filteredWorks.length > 0 ? view === "cards" ? <div className="works-catalog-list" aria-label="Lista de obras">{filteredWorks.map((work) => {
        const costs = costsByWorkId[work.id];
        const riskClass = work.risk === "Em atraso" ? "danger" : work.risk === "Atenção" ? "warning" : "ok";
        const deadlineNote = work.status === "Concluída" ? "Obra concluída" : work.status === "Cancelada" ? "Obra cancelada" : work.risk === "Em atraso" ? "Prazo ultrapassado" : work.risk === "Atenção" ? "Prazo exige atenção" : "Dentro do prazo";
        return <article className={`works-catalog-card works-catalog-card-${riskClass}`} key={work.id}>
          <button type="button" className="works-catalog-cover" onClick={() => onOpenWork(work)} aria-label={`Abrir ${work.title}`}>
            <img src={propertyCoverImagesByName[work.property] ?? fallbackPropertyCover} alt={`Fachada de ${work.property}`} width="560" height="420" loading="lazy" />
            <span>{work.interventionType ?? "Obra"}</span>
          </button>
          <div className="works-catalog-card-body">
            <header>
              <div className="works-catalog-identity"><span><b className={`work-priority work-priority-${work.priority.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")}`}>{work.priority}</b><small>{work.id}</small></span><h3>{work.title}</h3><em><Building2 aria-hidden="true" />{work.property}{work.unit ? ` · ${work.unit}` : ""}</em></div>
              <div className="works-catalog-badges"><span className="works-catalog-badge"><small>Situação</small><WorkStatusBadge status={work.status} /></span><span className="works-catalog-badge"><small>Prazo</small><span className={`works-catalog-risk works-catalog-risk-${riskClass}`}><i aria-hidden="true" />{work.risk}</span></span></div>
            </header>
            <div className="works-catalog-highlights">
              <span className="works-catalog-next"><small>Próxima atividade</small><strong>{work.nextActivity}</strong><em>{work.lastUpdateLabel}</em></span>
              <span className="works-catalog-progress"><span><small>Progresso</small><strong>{work.progress}%</strong></span><i role="progressbar" aria-valuenow={work.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso de ${work.title}`}><b style={{ width: `${work.progress}%` }} /></i><em>{work.progress === 100 ? "Execução concluída" : `${100 - work.progress}% restante`}</em></span>
              <span className="works-catalog-deadline"><small>Prazo final</small><strong>{work.endLabel}</strong><em>{deadlineNote}</em></span>
              <span className="works-catalog-finance"><small>Equipe + fornecedores</small><strong>{brl.format(costs?.totalCommitted ?? 0)}</strong><em>{brl.format(costs?.teamCost ?? 0)} + {brl.format(costs?.supplierContracted ?? 0)}</em></span>
            </div>
            <footer>
              <span className="works-catalog-manager"><i aria-hidden="true"><UsersRound /></i><span><small>Responsável</small><strong>{work.manager}</strong></span></span>
              <span className="works-catalog-actions"><button type="button" className="works-catalog-edit" onClick={() => onEditWork(work)} aria-label={`Editar ${work.title}`} title="Editar obra"><PencilLine aria-hidden="true" /></button><button type="button" className="works-catalog-open" onClick={() => onOpenWork(work)} aria-label={`Abrir ${work.title}`}>Abrir obra<ArrowRight aria-hidden="true" /></button></span>
            </footer>
          </div>
        </article>;
      })}</div> : <div className="works-catalog-table-wrap"><table className="compact-table works-catalog-table">
        <caption className="sr-only">Obras cadastradas: situação, prazo, progresso, próxima atividade e responsável</caption>
        <thead><tr><th scope="col">Obra</th><th scope="col">Situação</th><th scope="col">Prazo</th><th scope="col">Progresso</th><th scope="col">Próxima atividade</th><th scope="col">Ações</th></tr></thead>
        <tbody>{filteredWorks.map((work) => {
          const riskClass = work.risk === "Em atraso" ? "danger" : work.risk === "Atenção" ? "warning" : "ok";
          return <tr key={work.id}>
            <td className="works-catalog-table-name"><strong>{work.title}</strong><small>{work.id} · {work.property}{work.unit ? ` · ${work.unit}` : ""}</small></td>
            <td><WorkStatusBadge status={work.status} /></td>
            <td className={`works-catalog-table-deadline works-catalog-table-${riskClass}`}><strong>{work.endLabel}</strong><small>{work.risk}</small></td>
            <td className="works-catalog-table-progress"><span>{work.progress}%</span><i aria-hidden="true"><b style={{ width: `${work.progress}%` }} /></i></td>
            <td className="works-catalog-table-next">{work.nextActivity}</td>
            <td><div className="works-catalog-table-actions"><button type="button" className="works-catalog-edit" onClick={() => onEditWork(work)} aria-label={`Editar ${work.title}`} title="Editar obra"><PencilLine aria-hidden="true" /></button><button type="button" className="row-action" onClick={() => onOpenWork(work)} aria-label={`Abrir ${work.title}`}>Abrir</button></div></td>
          </tr>;
        })}</tbody>
      </table></div> : <div className="works-catalog-empty"><CompactEmptyState mark="00" title="Nenhuma obra encontrada" description="Ajuste a busca ou limpe os filtros para visualizar outros registros." /><button type="button" className="secondary-button button-with-icon" onClick={clearFilters}><RotateCcw aria-hidden="true" />Limpar filtros</button></div>}
      </div>
    </section>
  </div>;
}

function WorkDetailStatusBadge({ status }: { status: WorkActivityStatus }) {
  const slug = status.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-");
  return <span className={`work-activity-status work-activity-${slug}`}><i aria-hidden="true" />{status}</span>;
}

function WorkActivityActions({ activity, onComplete, onBlock, onReprogram }: { activity: WorkActivity; onComplete: () => void; onBlock: () => void; onReprogram: () => void }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const canComplete = activity.status !== "Conclu\u00edda";
  const canBlock = activity.status !== "Conclu\u00edda" && activity.status !== "Bloqueada";
  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const closeOnOutside = (event: PointerEvent) => { if (menu && !menu.contains(event.target as Node)) setOpen(false); };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key !== "Escape") return; setOpen(false); menu?.querySelector<HTMLElement>(":scope > button")?.focus(); };
    window.requestAnimationFrame(() => menu?.querySelector<HTMLElement>("[role='menuitem']")?.focus());
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOnOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [open]);
  const run = (fn: () => void) => { setOpen(false); fn(); };
  if (!canComplete) return <div className="work-planning-actions"><button type="button" className="work-planning-action-reprogram" onClick={onReprogram} title="Reprogramar atividade"><CalendarClock aria-hidden="true" /><span>Reprogramar</span></button></div>;
  return <div className="work-planning-actions">
    <button type="button" className="work-planning-action-complete" onClick={onComplete} title="Concluir atividade"><Check aria-hidden="true" /><span>Concluir</span></button>
    <div className="work-planning-action-menu" ref={menuRef}>
      <button type="button" className="work-planning-action-more" aria-haspopup="menu" aria-expanded={open} aria-label={`Mais a\u00e7\u00f5es de ${activity.title}`} onClick={() => setOpen((current) => !current)}><MoreHorizontal aria-hidden="true" /></button>
      {open && <div role="menu">{canBlock && <button type="button" role="menuitem" onClick={() => run(onBlock)}><TriangleAlert aria-hidden="true" />Bloquear atividade</button>}<button type="button" role="menuitem" onClick={() => run(onReprogram)}><CalendarClock aria-hidden="true" />Reprogramar</button></div>}
    </div>
  </div>;
}

function WorkFinancialStatusBadge({ status }: { status: WorkFinancialEntry["status"] }) {
  const slug = status.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-");
  return <span className={`work-financial-status work-financial-${slug}`}>{status}</span>;
}

function formatWorkDetailDateTime(value: string) {
  const date = new Date(value);
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(date).replace(".", "");
}

type WorkDetailProps = {
  work: WorkRecord; initialTab: WorkDetailTab;
  initialTeam: WorkTeamAllocation[]; onTeamChange: (team: WorkTeamAllocation[]) => void;
  suppliers: WorkSupplier[]; onSuppliersChange: (suppliers: WorkSupplier[]) => void;
  finance?: WorkFinanceRecord; onFinanceChange: (finance: WorkFinanceRecord) => void;
  financialEntries: WorkFinancialEntry[]; onFinancialEntriesChange: (entries: WorkFinancialEntry[]) => void;
  initialJournal: WorkJournalEntry[]; onJournalChange: (entries: WorkJournalEntry[]) => void;
  initialPendingItems: WorkPendingItem[]; onPendingItemsChange: (items: WorkPendingItem[]) => void;
  onBack: () => void; onEdit: () => void; onUpdateWork: (work: WorkRecord, message: string) => void;
  onTransition: (status: WorkStatus, motivo?: string) => Promise<boolean>;
  professionals: ProfessionalRecord[]; onNotify: (message: string, reference: string) => void;
};
function WorkDetailPage({ work, initialTab, initialTeam, onTeamChange, suppliers, onSuppliersChange,
  finance: initialFinance,
  onFinanceChange, financialEntries: initialFinancialEntries, onFinancialEntriesChange,
  initialJournal, onJournalChange, initialPendingItems, onPendingItemsChange, onBack, onEdit,
  onUpdateWork, onTransition, professionals, onNotify }: WorkDetailProps) {
  const [tab, setTab] = useState<WorkDetailTab>(initialTab);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const [action, setAction] = useState<WorkDetailAction>(null);
  const [confirmPrompt, setConfirmPrompt] = useState<ConfirmPrompt | null>(null);
  // Abas do detalhe carregam da API por obraId (inclui sócios/aportes do Grupo 9).
  const [activities, setActivities] = useState<WorkActivity[]>([]);
  const [partners, setPartners] = useState<WorkPartner[]>([]);
  const [contributions, setContributions] = useState<WorkContribution[]>([]);
  const [team, setTeam] = useState<WorkTeamAllocation[]>(initialTeam);
  const [financialEntries, setFinancialEntries] = useState<WorkFinancialEntry[]>(initialFinancialEntries);
  const [finance, setFinance] = useState<WorkFinanceRecord | null>(initialFinance ?? null);
  const [group10Error, setGroup10Error] = useState<string | null>(null);
  const [financeLoading, setFinanceLoading] = useState(Boolean(work.databaseId && !initialFinance));
  const [journalLoading, setJournalLoading] = useState(Boolean(work.databaseId));
  const [pendingLoading, setPendingLoading] = useState(Boolean(work.databaseId));
  const [contributionRequest, setContributionRequest] = useState(0);
  const [journal, setJournal] = useState<WorkJournalEntry[]>(initialJournal);
  const [pendingItems, setPendingItems] = useState<WorkPendingItem[]>(initialPendingItems);
  useEffect(() => {
    if (!work.databaseId) return;
    let alive = true;
    const obraId = work.databaseId;
    void registryService.listActivities(obraId).then((rows) => { if (alive) setActivities(rows); }).catch((error) => { reportClientError(error, 'FRONTEND_WORK_RESOURCE_LOAD_FAILED', { resource: 'activities', obraId }); if (alive) setActivities([]); });
    void registryService.listTeam(obraId).then((rows) => { if (alive) { setTeam(rows); onTeamChange(rows); } }).catch((error) => reportClientError(error, 'FRONTEND_WORK_RESOURCE_LOAD_FAILED', { resource: 'team', obraId }));
    void registryService.listWorkContracts(obraId).then((rows) => { if (alive) onSuppliersChange(rows); }).catch((error) => reportClientError(error, 'FRONTEND_WORK_RESOURCE_LOAD_FAILED', { resource: 'contracts', obraId }));
    void registryService.listWorkPartners(obraId).then((rows) => { if (alive) setPartners(rows); }).catch((error) => reportClientError(error, 'FRONTEND_WORK_RESOURCE_LOAD_FAILED', { resource: 'partners', obraId }));
    void registryService.listWorkContributions(obraId).then((rows) => { if (alive) setContributions(rows); }).catch((error) => reportClientError(error, 'FRONTEND_WORK_RESOURCE_LOAD_FAILED', { resource: 'contributions', obraId }));
    void registryService.getWorkFinance(obraId).then((result) => { if (alive) { setFinance(result); setFinancialEntries(result.entries); onFinanceChange(result); onFinancialEntriesChange(result.entries); } }).catch((error) => { if (alive) setGroup10Error(error instanceof Error ? error.message : 'Não foi possível carregar o financeiro.'); }).finally(() => { if (alive) setFinanceLoading(false); });
    void registryService.listWorkJournal(obraId).then((rows) => { if (alive) { setJournal(rows); onJournalChange(rows); } }).catch((error) => { if (alive) setGroup10Error(error instanceof Error ? error.message : 'Não foi possível carregar o diário.'); }).finally(() => { if (alive) setJournalLoading(false); });
    void registryService.listWorkPending(obraId).then((rows) => { if (alive) { setPendingItems(rows); onPendingItemsChange(rows); } }).catch((error) => { if (alive) setGroup10Error(error instanceof Error ? error.message : 'Não foi possível carregar as pendências.'); }).finally(() => { if (alive) setPendingLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work.databaseId]);
  const tabs: Array<{ name: WorkDetailTab; icon: LucideIcon }> = [
    { name: "Resumo", icon: LayoutDashboard },
    { name: "Planejamento", icon: ClipboardList },
    { name: "Equipe", icon: UsersRound },
    { name: "Fornecedores", icon: Handshake },
    { name: "Sócios", icon: BriefcaseBusiness },
    { name: "Financeiro", icon: WalletCards },
    { name: "Diário e arquivos", icon: FileSignature },
  ];
  const changeTab = (nextTab: WorkDetailTab) => {
    setTab(nextTab);
    window.requestAnimationFrame(() => {
      const tabsElement = document.querySelector<HTMLElement>(".work-detail-tabs");
      if (!tabsElement) return;
      window.scrollTo({ top: Math.max(0, tabsElement.getBoundingClientRect().top + window.scrollY - 76), behavior: "auto" });
    });
  };
  const requestContribution = () => {
    setContributionRequest((current) => current + 1);
    changeTab("Sócios");
  };
  const completedActivities = activities.filter((activity) => activity.status === "Concluída").length;
  const activityProgress = activities.length ? Math.round((completedActivities / activities.length) * 100) : work.progress;
  const blockedActivities = activities.filter((activity) => activity.status === "Bloqueada");
  const { teamCost, supplierContracted, supplierPaid, supplierPending, totalCommitted, contributionsReceived, cashAdjustments, availableCash } = finance ?? EMPTY_WORK_COSTS;
  const partnerDistribution = participationTotal(partners);
  const totalPaidCosts = supplierPaid;
  const supplierPaidRatio = supplierContracted > 0 ? Math.round((supplierPaid / supplierContracted) * 100) : 0;
  const openSupplierContracts = suppliers.filter((supplier) => supplier.status !== "Quitado");
  const nextSupplierDue = [...openSupplierContracts].sort((a, b) => a.dueDateIso.localeCompare(b.dueDateIso))[0];
  const financeHasOutlook = supplierPending > 0;
  const nextActivity = activities.find((activity) => activity.status === "Em andamento") ?? activities.find((activity) => activity.status === "Não iniciada" || activity.status === "Bloqueada");
  const displayPendingItems = [
    ...pendingItems,
    ...blockedActivities.filter((activity) => !pendingItems.some((item) => item.id === `BLOCK-${activity.id}`)).map((activity) => ({ id: `BLOCK-${activity.id}`, databaseId: undefined, title: "Atividade bloqueada", description: `${activity.title}${activity.blockedReason ? ` · ${activity.blockedReason}` : ""}`, tone: "danger" as const })),
  ];

  useEffect(() => {
    const activeButton = document.querySelector<HTMLElement>(".work-detail-tabs button.active");
    activeButton?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);

  useEffect(() => {
    const strip = document.querySelector<HTMLElement>(".work-detail-tabs");
    if (!strip) return;
    const updateScrollHints = () => {
      strip.classList.toggle("can-scroll-left", strip.scrollLeft > 4);
      strip.classList.toggle("can-scroll-right", Math.ceil(strip.scrollLeft + strip.clientWidth) < strip.scrollWidth - 4);
    };
    updateScrollHints();
    strip.addEventListener("scroll", updateScrollHints, { passive: true });
    window.addEventListener("resize", updateScrollHints);
    return () => {
      strip.removeEventListener("scroll", updateScrollHints);
      window.removeEventListener("resize", updateScrollHints);
    };
  }, []);

  useEffect(() => {
    if (!actionsOpen) return;
    const menu = actionsMenuRef.current;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (menu && !menu.contains(event.target as Node)) setActionsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setActionsOpen(false);
      menu?.querySelector<HTMLElement>(":scope > button")?.focus();
    };
    window.requestAnimationFrame(() => menu?.querySelector<HTMLElement>("[role='menuitem']")?.focus());
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [actionsOpen]);

  const journalFileCount = journal.reduce((total, entry) => total + entry.files.length, 0);
  const refreshJournal = async () => {
    if (!work.databaseId) return;
    const rows = await registryService.listWorkJournal(work.databaseId);
    setJournal(rows); onJournalChange(rows);
  };
  const refreshFinance = async () => {
    if (!work.databaseId) return;
    const result = await registryService.getWorkFinance(work.databaseId);
    setFinance(result); setFinancialEntries(result.entries);
    onFinanceChange(result); onFinancialEntriesChange(result.entries);
  };
  const applyWorkStatus = async (status: WorkStatus) => {
    if (!(await onTransition(status))) {
      setGroup10Error('A situação não foi alterada. Consulte o aviso de erro e tente novamente.');
      return;
    }
    await refreshJournal().catch(() => setGroup10Error('Situação alterada, mas não foi possível recarregar o diário.'));
    setActionsOpen(false);
  };
  const updateWorkStatus = (status: WorkStatus) => {
    setActionsOpen(false);
    if (status === "Concluída" || status === "Cancelada") {
      setConfirmPrompt({
        title: status === "Concluída" ? "Concluir esta obra?" : "Cancelar esta obra?",
        message: status === "Concluída"
          ? "O progresso será fixado em 100% e a obra sai da lista de execução ativa. O histórico é preservado."
          : "A obra deixa de aparecer entre as obras em andamento. O histórico é preservado.",
        confirmLabel: status === "Concluída" ? "Concluir obra" : "Cancelar obra",
        cancelLabel: "Voltar",
        tone: "danger",
        onConfirm: () => applyWorkStatus(status),
      });
      return;
    }
    applyWorkStatus(status);
  };
  const completeActivity = async (activity: WorkActivity) => {
    if (!work.databaseId || !activity.databaseId) return;
    try {
      const bundle = await registryService.completeActivity(work.databaseId, activity.databaseId);
      setActivities(bundle.activities);
      onUpdateWork(bundle.work, "Atividade concluída e progresso recalculado.");
      await refreshJournal().catch(() => setGroup10Error('Atividade concluída, mas não foi possível recarregar o diário.'));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Não foi possível concluir a atividade.", activity.id);
    }
  };
  const removeTeamMember = (allocation: WorkTeamAllocation) => {
    setConfirmPrompt({
      title: "Remover da equipe?",
      message: `${allocation.name} deixa de ser contabilizada no custo de equipe desta obra. O histórico da obra é preservado.`,
      confirmLabel: "Remover pessoa",
      cancelLabel: "Voltar",
      tone: "danger",
      onConfirm: async () => {
        if (!work.databaseId || !allocation.databaseId) return;
        try {
          const nextTeam = await registryService.removeAllocation(work.databaseId, allocation.databaseId);
          setTeam(nextTeam);
          onTeamChange(nextTeam);
          await refreshFinance();
          onNotify("Pessoa removida da equipe da obra.", allocation.id);
        } catch (error) { onNotify(error instanceof Error ? error.message : "Não foi possível remover a alocação.", allocation.id); }
      },
    });
  };
  const addPartnerToWork = async (name: string, participationPercent: number) => { if (work.databaseId) setPartners(await registryService.addWorkPartner(work.databaseId, name, participationPercent)); };
  const editPartnerParticipation = async (socioId: string, participationPercent: number) => { if (work.databaseId) setPartners(await registryService.editWorkParticipation(work.databaseId, socioId, participationPercent)); };
  const removePartnerFromWork = async (socioId: string) => { if (work.databaseId) setPartners(await registryService.removeWorkPartner(work.databaseId, socioId)); };
  const createWorkContribution = async (data: { description: string; amount: number; dateIso: string }) => { if (work.databaseId) setContributions(await registryService.createWorkContribution(work.databaseId, data)); };
  const registerContributionPayment = async (data: { aporteId: string; cotaId: string; amount: number; dateIso: string; note?: string }) => {
    if (!work.databaseId) return;
    setContributions(await registryService.registerContributionPayment(work.databaseId, data.aporteId, data.cotaId, { amount: data.amount, dateIso: data.dateIso, note: data.note }));
    await refreshFinance().catch((error) => reportClientError(error, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'work-finance', obraId: work.databaseId }));
  };
  const resolveWorkPendingItem = async (item: WorkPendingItem) => {
    if (!work.databaseId || !item.databaseId) return;
    try {
      const rows = await registryService.resolveWorkPending(work.databaseId, item.databaseId);
      setPendingItems(rows); onPendingItemsChange(rows);
      await refreshJournal().catch(() => setGroup10Error('Pendência resolvida, mas não foi possível recarregar o diário.'));
      onNotify('Pendência resolvida e registrada no diário.', item.id);
    } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível resolver a pendência.'); }
  };
  const attachJournalFile = async (entry: WorkJournalEntry, file: File) => {
    if (!work.databaseId || !entry.databaseId) return;
    try {
      await registryService.uploadWorkJournalFile(work.databaseId, entry.databaseId, file);
      await refreshJournal().catch(() => setGroup10Error('Arquivo anexado, mas não foi possível recarregar o diário.'));
      onNotify('Arquivo anexado ao registro do diário.', entry.id);
    } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível anexar o arquivo.'); }
  };
  const requestAdjustmentReversal = (entry: WorkFinancialEntry) => {
    if (!work.databaseId || !entry.databaseId || !entry.canReverse) return;
    setConfirmPrompt({
      title: 'Estornar este ajuste de caixa?',
      message: `${entry.description} · ${brl.format(entry.amount)}. O estorno cria um lançamento oposto e preserva o histórico.`,
      confirmLabel: 'Estornar ajuste', cancelLabel: 'Voltar', tone: 'danger',
      onConfirm: async () => {
        try {
          const result = await registryService.reverseCashAdjustment(work.databaseId!, entry.databaseId!, 'Estorno confirmado no financeiro da obra.');
          setFinance(result); setFinancialEntries(result.entries); onFinanceChange(result); onFinancialEntriesChange(result.entries);
          await refreshJournal().catch(() => setGroup10Error('Estorno salvo, mas não foi possível recarregar o diário.'));
          onNotify('Ajuste estornado.', entry.id);
        } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível estornar o ajuste.'); }
      },
    });
  };
  const handleActionSubmit = async (submittedAction: NonNullable<WorkDetailAction>, formData: FormData) => {
    setGroup10Error(null);
    const value = (name: string) => String(formData.get(name) ?? "").trim();
    const amount = (name: string) => Number(formData.get(name) ?? 0);
    if (submittedAction.type === "update") {
      if (!work.databaseId) { setGroup10Error('Salve a obra antes de registrar o diário.'); return; }
      try {
        await registryService.createWorkJournal(work.databaseId, {
          kind: value('kind') as WorkJournalEntry['kind'], title: value('title'), description: value('description'),
          progress: amount('progress'), nextActivity: value('nextActivity'),
          files: formData.getAll('uploadFiles').filter((item): item is File => item instanceof File),
        });
      } catch (error) {
        if (error instanceof PartialJournalUploadError) {
          await refreshJournal().catch((refreshError) => reportClientError(refreshError, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'journal', obraId: work.databaseId }));
          const nextPending = await registryService.listWorkPending(work.databaseId).catch((refreshError) => { reportClientError(refreshError, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'pending', obraId: work.databaseId }); return pendingItems; });
          setPendingItems(nextPending); onPendingItemsChange(nextPending);
          const saved = await registryService.getWork(work.databaseId).catch((refreshError) => { reportClientError(refreshError, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'work', obraId: work.databaseId }); return work; });
          onUpdateWork(saved, error.message);
          setGroup10Error(error.message); setAction(null); return;
        }
        setGroup10Error(error instanceof Error ? error.message : 'Não foi possível salvar o diário.'); return;
      }
      await refreshJournal().catch(() => setGroup10Error('Registro salvo, mas não foi possível recarregar o diário.'));
      const nextPending = await registryService.listWorkPending(work.databaseId).catch((refreshError) => { reportClientError(refreshError, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'pending', obraId: work.databaseId }); return pendingItems; });
      setPendingItems(nextPending); onPendingItemsChange(nextPending);
      const saved = await registryService.getWork(work.databaseId).catch((refreshError) => { reportClientError(refreshError, 'FRONTEND_BACKGROUND_REFRESH_FAILED', { resource: 'work', obraId: work.databaseId }); return work; });
      onUpdateWork(saved, 'Registro salvo no diário da obra.');
    }
    if (submittedAction.type === "activity" && work.databaseId) {
      try {
        const bundle = await registryService.createActivity(work.databaseId, { stage: value("stage"), manager: value("manager"), title: value("title"), startDateIso: value("startDateIso"), endDateIso: value("endDateIso") }, professionals);
        setActivities(bundle.activities);
        onUpdateWork(bundle.work, "Atividade adicionada ao planejamento.");
      } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível adicionar a atividade.'); return; }
    }
    if (submittedAction.type === "team" && work.databaseId) {
      try {
        const nextTeam = await registryService.createAllocation(work.databaseId, { name: value("name"), role: value("role"), startDateIso: value("startDateIso"), endDateIso: value("endDateIso"), workMode: value("workMode"), quantity: amount("quantity"), unitRate: amount("unitRate") }, professionals);
        setTeam(nextTeam);
        onTeamChange(nextTeam);
        await refreshFinance();
        onNotify("Pessoa adicionada à equipe da obra.", nextTeam.at(-1)?.id ?? "");
      } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível alocar o profissional.'); return; }
    }
    if (submittedAction.type === "cash") {
      if (!work.databaseId) { setGroup10Error('Salve a obra antes de ajustar o caixa.'); return; }
      try {
        const result = await registryService.createCashAdjustment(work.databaseId, value('dateIso'), value('description'), amount('amount'));
        setFinance(result); setFinancialEntries(result.entries); onFinanceChange(result); onFinancialEntriesChange(result.entries);
        onNotify('Ajuste de caixa registrado.', result.entries[0]?.id ?? work.id);
      } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível registrar o ajuste.'); return; }
      await refreshJournal().catch(() => setGroup10Error('Ajuste salvo, mas não foi possível recarregar o diário.'));
    }
    if (submittedAction.type === "block" && work.databaseId && submittedAction.activity.databaseId) {
      try {
        const bundle = await registryService.blockActivity(work.databaseId, submittedAction.activity.databaseId, value("reason"));
        setActivities(bundle.activities);
        await refreshJournal().catch(() => setGroup10Error('Bloqueio salvo, mas não foi possível recarregar o diário.'));
        onNotify("Bloqueio registrado no planejamento.", submittedAction.activity.id);
      } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível bloquear a atividade.'); return; }
    }
    if (submittedAction.type === "reprogram" && work.databaseId && submittedAction.activity.databaseId) {
      try {
        const bundle = await registryService.reprogramActivity(work.databaseId, submittedAction.activity.databaseId, value("endDateIso"), value("reason"));
        setActivities(bundle.activities);
        await refreshJournal().catch(() => setGroup10Error('Reprogramação salva, mas não foi possível recarregar o diário.'));
        onNotify("Nova data registrada no planejamento.", submittedAction.activity.id);
      } catch (error) { setGroup10Error(error instanceof Error ? error.message : 'Não foi possível reprogramar a atividade.'); return; }
    }
    setAction(null);
  };

  return <>
    <div className="work-detail-page">
      <MissingDataNotice entidade="obras" id={work.databaseId} editHint="Use “Editar obra” para completar os dados; o aviso some sozinho quando o campo é preenchido." />
      <section className="work-detail-hero" aria-labelledby="work-detail-title">
        <div className="work-detail-hero-cover">
          <img src={propertyCoverImagesByName[work.property] ?? fallbackPropertyCover} alt={`Fachada de ${work.property}`} width="720" height="640" />
          <span className="work-detail-hero-cover-shade" aria-hidden="true" />
          <span className="work-detail-hero-cover-copy"><small>Local da intervenção</small><strong>{work.property}</strong><em>{work.unit ?? "Toda a área do imóvel"}</em></span>
        </div>
        <button type="button" className="work-detail-back" onClick={onBack}><ArrowRight aria-hidden="true" />Todas as obras</button>
        <div className="work-detail-title"><p className="eyebrow">{work.id} · {work.interventionType ?? "Obra"}</p><div><h1 id="work-detail-title">{work.title}</h1><WorkStatusBadge status={work.status} /></div><p><ClipboardList aria-hidden="true" />Próximo marco: <strong>{work.nextActivity}</strong></p></div>
        <div className="work-detail-actions"><button type="button" className="primary-button button-with-icon" onClick={() => setAction({ type: "update" })}><Plus aria-hidden="true" /><span className="work-update-label">Registrar atualização</span></button><div className="work-detail-actions-menu" ref={actionsMenuRef}><button type="button" className="secondary-button" aria-label="Mais ações da obra" aria-expanded={actionsOpen} onClick={() => setActionsOpen((current) => !current)}><MoreHorizontal aria-hidden="true" /><span>Mais ações</span></button>{actionsOpen && <div role="menu"><span role="presentation">Cadastro</span><button type="button" role="menuitem" onClick={() => { setActionsOpen(false); onEdit(); }}><PencilLine aria-hidden="true" />Editar cadastro</button>{work.status !== "Concluída" && work.status !== "Cancelada" && <span role="presentation">Situação da obra</span>}{work.status === "Planejada" ? <button type="button" role="menuitem" onClick={() => updateWorkStatus("Em andamento")}><Play aria-hidden="true" />Iniciar obra</button> : work.status === "Pausada" ? <button type="button" role="menuitem" onClick={() => updateWorkStatus("Em andamento")}><Play aria-hidden="true" />Retomar obra</button> : work.status === "Em andamento" ? <button type="button" role="menuitem" onClick={() => updateWorkStatus("Pausada")}><Pause aria-hidden="true" />Pausar obra</button> : null}{work.status !== "Concluída" && work.status !== "Cancelada" && <button type="button" role="menuitem" onClick={() => updateWorkStatus("Concluída")}><CircleCheck aria-hidden="true" />Concluir obra</button>}{work.status !== "Cancelada" && work.status !== "Concluída" && <button type="button" role="menuitem" className="danger" onClick={() => updateWorkStatus("Cancelada")}><Ban aria-hidden="true" />Cancelar obra</button>}</div>}</div></div>
        <dl className="work-detail-hero-metrics">
          <div><dt>Progresso</dt><dd>{work.progress}%</dd><i><b style={{ width: `${work.progress}%` }} /></i></div>
          <div><dt>Prazo final</dt><dd>{work.endLabel}</dd><small className={`work-risk work-risk-${work.risk === "Em atraso" ? "danger" : work.risk === "Atenção" ? "warning" : "ok"}`}>{work.risk}</small></div>
          <div><dt>Responsável</dt><dd>{work.manager}</dd><small>{team.length} {team.length === 1 ? "pessoa alocada" : "pessoas alocadas"}</small></div>
          <div><dt>Custo consolidado</dt><dd>{brl.format(totalCommitted)}</dd><small>Equipe + fornecedores</small></div>
        </dl>
      </section>

      <nav className="work-detail-tabs" aria-label="Áreas da obra"><div>{tabs.map(({ name, icon: Icon }) => <button type="button" key={name} className={tab === name ? "active" : ""} aria-current={tab === name ? "page" : undefined} onClick={() => changeTab(name)}><Icon aria-hidden="true" /><span>{name}</span>{name === "Planejamento" && blockedActivities.length > 0 ? <b>{blockedActivities.length}</b> : name === "Resumo" && displayPendingItems.length > 0 ? <b>{displayPendingItems.length}</b> : name === "Sócios" && partnerDistribution !== 100 ? <b>!</b> : null}</button>)}</div></nav>
      {group10Error && <p className="work-group10-error" role="alert">{group10Error}<button type="button" onClick={() => setGroup10Error(null)} aria-label="Fechar aviso"><X aria-hidden="true" /></button></p>}
      {(financeLoading || journalLoading || pendingLoading) && <p className="work-group10-loading" role="status">Carregando financeiro, diário e pendências da obra…</p>}

      {tab === "Resumo" && <div className="work-detail-summary">
        <div className="work-detail-summary-col">
          <section className="work-detail-decision-card" aria-labelledby="work-next-decision-title"><header><div><p className="eyebrow">Próxima atividade</p><h2 id="work-next-decision-title">{nextActivity?.title ?? "Planejamento concluído"}</h2></div><CalendarClock aria-hidden="true" /></header><div className="work-detail-decision-progress"><span className="work-detail-progress-ring" style={{ "--work-progress": `${work.progress * 3.6}deg` } as CSSProperties}><strong>{work.progress}%</strong><small>concluído</small></span><div><span>Prazo da atividade</span><strong>{nextActivity ? `${formatExpenseDate(nextActivity.startDateIso)} — ${formatExpenseDate(nextActivity.endDateIso)}` : "Sem próxima atividade"}</strong><small>{nextActivity?.manager ?? work.manager}</small>{nextActivity && <WorkDetailStatusBadge status={nextActivity.status} />}</div></div><footer><button type="button" onClick={() => changeTab("Planejamento")}><ClipboardList aria-hidden="true" />Abrir planejamento</button><button type="button" onClick={() => changeTab("Fornecedores")}><Handshake aria-hidden="true" />Ver fornecedores</button><button type="button" onClick={requestContribution}><WalletCards aria-hidden="true" />Solicitar aporte</button></footer></section>
          <section className="work-detail-pending-card" aria-labelledby="work-pending-title"><header><div><p className="eyebrow">Atenção</p><h2 id="work-pending-title">Pendências e decisões</h2></div><b>{displayPendingItems.length}</b></header>{displayPendingItems.length ? <div>{displayPendingItems.map((item) => <article key={item.id} className={`work-detail-pending-${item.tone}`}><TriangleAlert aria-hidden="true" /><span><strong>{item.title}</strong><small>{item.description}</small></span>{pendingItems.some((pending) => pending.databaseId === item.databaseId && Boolean(item.databaseId)) && <button type="button" onClick={() => void resolveWorkPendingItem(item)} aria-label={`Resolver ${item.title}`}><Check aria-hidden="true" /><span>Resolver</span></button>}</article>)}</div> : <CompactEmptyState mark="✓" tone="success" title="Nenhuma pendência aberta" description="A obra não possui bloqueios ou decisões aguardando ação." />}</section>
        </div>
        <div className="work-detail-summary-col">
          <section className="work-detail-finance-card" aria-labelledby="work-summary-finance-title"><header><div><p className="eyebrow">Financeiro</p><h2 id="work-summary-finance-title">Posição da obra</h2></div><WalletCards aria-hidden="true" /></header><dl><div><dt>Custo com equipe</dt><dd>{brl.format(teamCost)}</dd></div><div><dt>Custo com fornecedores</dt><dd>{brl.format(supplierContracted)}</dd></div><div><dt>Custos pagos</dt><dd>{brl.format(totalPaidCosts)}</dd></div><div><dt>Caixa disponível</dt><dd className={availableCash < 0 ? "negative" : ""}>{brl.format(availableCash)}</dd></div></dl><div className="work-detail-finance-usage"><span><small>Fornecedores pagos</small><strong>{supplierPaidRatio}%</strong></span><i role="progressbar" aria-valuenow={supplierPaidRatio} aria-valuemin={0} aria-valuemax={100} aria-label={`${supplierPaidRatio}% dos valores de fornecedores foram pagos`}><b style={{ width: `${supplierPaidRatio}%` }} /></i></div><button type="button" onClick={() => changeTab("Financeiro")}>Ver financeiro completo<ArrowRight aria-hidden="true" /></button></section>
          <section className="work-detail-team-card" aria-labelledby="work-summary-team-title"><header><div><p className="eyebrow">Responsáveis</p><h2 id="work-summary-team-title">Equipe principal</h2></div><button type="button" onClick={() => changeTab("Equipe")}>Ver equipe</button></header><div>{team.slice(0, 4).map((member) => <article key={member.id}><span>{member.name.split(" ").slice(0, 2).map((name) => name[0]).join("")}</span><div><strong>{member.name}</strong><small>{member.role}</small></div><em>{member.activityIds.length} atividades</em></article>)}</div><footer><span>Custo estimado da mão de obra</span><strong>{brl.format(teamCost)}</strong></footer></section>
        </div>
        <section className="work-detail-timeline-card" aria-labelledby="work-summary-history-title"><header><div><p className="eyebrow">Últimos registros</p><h2 id="work-summary-history-title">Atualizações recentes</h2></div><button type="button" onClick={() => changeTab("Diário e arquivos")}>Ver diário</button></header><div>{journal.slice(0, 4).map((entry) => <article key={entry.id}><i aria-hidden="true" className={`journal-${entry.kind.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")}`} /><div><strong>{entry.title}</strong><p>{entry.description}</p><small>{formatWorkDetailDateTime(entry.dateIso)} · {entry.author}{entry.files.length ? ` · ${entry.files.length} arquivo(s)` : ""}</small></div>{entry.progress !== undefined && <b>{entry.progress}%</b>}</article>)}</div></section>
      </div>}

      {tab === "Planejamento" && <section className="work-detail-tab-panel work-planning-panel" aria-labelledby="work-planning-title"><header><div><p className="eyebrow">Cronograma desta obra</p><h2 id="work-planning-title">Planejamento</h2><span>O progresso calculado pelas atividades está em <strong>{activityProgress}%</strong>.</span></div><button type="button" className="primary-button button-with-icon" onClick={() => setAction({ type: "activity" })}><Plus aria-hidden="true" />Nova atividade</button></header><div className="work-planning-stages">{(["Preparação", "Execução", "Entrega"] as WorkActivity["stage"][]).map((stage, stageIndex) => { const stageActivities = activities.filter((activity) => activity.stage === stage); return <section key={stage}><header><span>0{stageIndex + 1}</span><div><strong>{stage}</strong><small>{stageActivities.filter((activity) => activity.status === "Concluída").length} de {stageActivities.length} concluídas</small></div></header><div>{stageActivities.map((activity) => <article key={activity.id} className={activity.status === "Bloqueada" ? "blocked" : ""}><span className="work-planning-check">{activity.status === "Concluída" ? <Check aria-hidden="true" /> : stageIndex + 1}</span><div className="work-planning-identity"><small>{activity.id} · {activity.manager}<span className="work-planning-inline-period"> · {formatExpenseDate(activity.startDateIso)} — {formatExpenseDate(activity.endDateIso)}</span></small><strong>{activity.title}</strong>{activity.blockedReason && <em><TriangleAlert aria-hidden="true" />{activity.blockedReason}</em>}</div><div className="work-planning-dates"><small>Período</small><strong>{formatExpenseDate(activity.startDateIso)} — {formatExpenseDate(activity.endDateIso)}</strong></div><WorkDetailStatusBadge status={activity.status} /><WorkActivityActions activity={activity} onComplete={() => completeActivity(activity)} onBlock={() => setAction({ type: "block", activity })} onReprogram={() => setAction({ type: "reprogram", activity })} /></article>)}</div></section>; })}</div></section>}

      {tab === "Equipe" && <section className="work-detail-tab-panel work-team-panel" aria-labelledby="work-team-title"><header><div><p className="eyebrow">Alocação nesta obra</p><h2 id="work-team-title">Equipe</h2><span>{team.length} {team.length === 1 ? "pessoa" : "pessoas"} · custo estimado de <strong>{brl.format(teamCost)}</strong></span></div><button type="button" className="primary-button button-with-icon" onClick={() => setAction({ type: "team" })}><Plus aria-hidden="true" />Adicionar pessoa</button></header><div className="work-team-list">{team.map((member) => {
        const hasMultipleRoles = team.filter((entry) => entry.name === member.name).length > 1;
        const workUnit = member.workMode === "Horas" ? (member.quantity === 1 ? "hora" : "horas") : (member.quantity === 1 ? "diária" : "diárias");
        return <article key={member.id} className={hasMultipleRoles ? "work-team-multi-role" : undefined}><span className="work-team-avatar">{member.name.split(" ").slice(0, 2).map((name) => name[0]).join("")}</span><div className="work-team-identity"><small>{member.id}</small><strong>{member.name}</strong><em className={hasMultipleRoles ? "work-team-role-strong" : undefined}>{member.role}</em></div><div><small>Participação</small><strong>{formatExpenseDate(member.startDateIso)} — {formatExpenseDate(member.endDateIso)}</strong></div><div><small>Apontamento</small><strong>{member.quantity} {workUnit}</strong><em>{brl.format(member.unitRate)} por unidade</em></div><div><small>Custo estimado</small><strong>{brl.format(member.quantity * member.unitRate)}</strong><em>{member.activityIds.length} atividades relacionadas</em></div><button type="button" className="work-team-remove" onClick={() => removeTeamMember(member)} aria-label={`Remover ${member.name}`} title={`Remover ${member.name}`}><Trash2 aria-hidden="true" /></button></article>;
      })}</div></section>}

      {tab === "Fornecedores" && <WorkSuppliersPanel suppliers={suppliers} onChange={onSuppliersChange} onNotify={onNotify} onEvent={() => { void refreshJournal().catch(() => setGroup10Error('Não foi possível recarregar o diário.')); void refreshFinance().catch(() => setGroup10Error('Não foi possível recarregar o financeiro.')); }}
        onCreateContract={work.databaseId ? (data) => registryService.createWorkContract(work.databaseId!, { name: String(data.get("name") ?? "").trim(), supplyType: String(data.get("supplyType") ?? "Serviço"), description: String(data.get("description") ?? "").trim(), contractedAmount: Number(data.get("contractedAmount") ?? 0), contractDateIso: String(data.get("contractDateIso") ?? ""), dueDateIso: String(data.get("dueDateIso") ?? ""), notes: String(data.get("notes") ?? "").trim() || undefined }) : undefined}
        onRegisterPayment={work.databaseId ? (supplier, data) => registryService.payWorkContract(work.databaseId!, supplier.databaseId!, { amount: Number(data.get("amount") ?? 0), dateIso: String(data.get("dateIso") ?? ""), note: String(data.get("note") ?? "").trim() || undefined }) : undefined} />}

      {tab === "Sócios" && <WorkPartnersPanel partners={partners} contributions={contributions} openContributionRequest={contributionRequest} onContributionRequestConsumed={() => setContributionRequest(0)} onAddPartner={addPartnerToWork} onEditParticipation={editPartnerParticipation} onRemovePartner={removePartnerFromWork} onCreateContribution={createWorkContribution} onRegisterPayment={registerContributionPayment} onNotify={onNotify} />}

      {tab === "Financeiro" && <section className="work-detail-tab-panel work-finance-panel" aria-labelledby="work-finance-title">
        <header><div><p className="eyebrow">Custos e caixa da obra</p><h2 id="work-finance-title">Financeiro da obra</h2><span>Custos comprometidos e pagamentos efetivos consolidados no banco de dados.</span></div><div><button type="button" className="secondary-button" onClick={() => setAction({ type: "cash" })}>Realizar ajuste de caixa</button></div></header>
        <div className="work-finance-metrics">
          <article><span>Custo com equipe</span><strong>{brl.format(teamCost)}</strong><small>{team.length} {team.length === 1 ? "pessoa alocada" : "pessoas alocadas"} · compromisso estimado</small></article>
          <article><span>Custo com fornecedores</span><strong>{brl.format(supplierContracted)}</strong><small>{brl.format(supplierPaid)} pagos · {brl.format(supplierPending)} pendentes</small></article>
          <article><span>Aportes recebidos</span><strong>{brl.format(contributionsReceived)}</strong><small>Somente pagamentos persistidos</small></article>
          <article className={availableCash < 0 ? "work-finance-cash-negative" : ""}><span>Caixa disponível</span><strong className={availableCash < 0 ? "negative" : ""}>{brl.format(availableCash)}</strong><small>{brl.format(cashAdjustments)} em ajustes líquidos</small></article>
        </div>
        {availableCash < 0 && <div className="work-finance-cash-alert" role="alert"><span className="work-finance-cash-alert-mark" aria-hidden="true"><TriangleAlert /></span><div><strong>Caixa negativo</strong><p>Saídas pagas superam as entradas em {brl.format(Math.abs(availableCash))}.</p></div><div className="work-finance-cash-alert-actions"><button type="button" className="secondary-button" onClick={() => setAction({ type: "cash" })}>Registrar ajuste de caixa</button></div></div>}
        {financeHasOutlook && <div className="work-finance-outlook"><div className="work-finance-outlook-head"><p className="eyebrow">Projeção de caixa</p><h3>Compromissos previstos</h3></div><div className="work-finance-outlook-grid">{supplierPending > 0 && <article><small>A pagar a fornecedores</small><strong className="negative">{brl.format(supplierPending)}</strong><em>{openSupplierContracts.length} contrato(s) em aberto</em></article>}{nextSupplierDue && <article><small>Próximo vencimento</small><strong>{formatExpenseDate(nextSupplierDue.dueDateIso)}</strong><em>{nextSupplierDue.name}</em></article>}</div></div>}
        <div className="work-finance-section-heading"><div><p className="eyebrow">Entradas e correções</p><h3>Movimentações de caixa</h3></div><span>{financialEntries.length} registro(s)</span></div>
        {financialEntries.length ? <div className="work-finance-list">{financialEntries.map((entry) => <article key={entry.databaseId ?? entry.id}><span className={`work-finance-kind work-finance-kind-${entry.kind.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")}`}><WalletCards aria-hidden="true" /></span><div><small>{entry.id} · {formatExpenseDate(entry.dateIso)}{entry.sourceId ? ` · ${entry.sourceId}` : ""}</small><strong>{entry.description}</strong><em>{entry.party}</em></div><b className={entry.amount < 0 ? "negative" : ""}>{brl.format(entry.amount)}</b><WorkFinancialStatusBadge status={entry.status} /><span className="work-finance-row-action">{entry.canReverse && <button type="button" onClick={() => requestAdjustmentReversal(entry)}>Estornar</button>}</span></article>)}</div> : <div className="work-finance-empty"><WalletCards aria-hidden="true" /><strong>Nenhuma movimentação de caixa</strong><p>Registre um ajuste quando houver uma correção manual do saldo.</p></div>}
        <aside className="work-finance-manual-note"><Info aria-hidden="true" /><span><strong>Critério do caixa</strong>Equipe integra o custo comprometido, não as saídas pagas. Aportes demonstrativos do Grupo 9 não entram no caixa até serem persistidos.</span></aside>
      </section>}

      {tab === "Diário e arquivos" && <section className="work-detail-tab-panel work-journal-panel" aria-labelledby="work-journal-title">
        <header><div><p className="eyebrow">Histórico da execução</p><h2 id="work-journal-title">Diário e arquivos</h2><span>Registros persistidos em ordem cronológica; arquivos disponíveis para baixar.</span></div><button type="button" className="primary-button button-with-icon" onClick={() => setAction({ type: "update" })}><Plus aria-hidden="true" />Nova atualização</button></header>
        <div className="work-journal-layout"><div className="work-journal-timeline">{journal.map((entry) => <article key={entry.databaseId ?? entry.id}>
          <time dateTime={entry.dateIso}><strong>{formatWorkDetailDateTime(entry.dateIso).split(" ").slice(0, 2).join(" ")}</strong><small>{formatWorkDetailDateTime(entry.dateIso).split(" ").slice(-1)}</small></time>
          <i aria-hidden="true" className={`journal-${entry.kind.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")}`} />
          <div><header><span>{entry.kind}</span>{entry.progress !== undefined && <b>{entry.progress}%</b>}</header><h3>{entry.title}</h3><p>{entry.description}</p><small>{entry.author}</small>{entry.fileDocuments?.length ? <ul>{entry.fileDocuments.map((file) => <li key={file.id}><Paperclip aria-hidden="true" /><button type="button" onClick={() => void registryService.downloadDocument(file.id, file.name).catch((error) => setGroup10Error(error instanceof Error ? error.message : 'Não foi possível baixar o arquivo.'))}>{file.name}</button></li>)}</ul> : null}{entry.databaseId && <label className="work-journal-attach">Adicionar arquivo<input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void attachJournalFile(entry, file); }} /></label>}</div>
        </article>)}</div><aside className="work-journal-files"><header><Paperclip aria-hidden="true" /><div><strong>Arquivos da obra{journalFileCount > 0 && <b aria-hidden="true">{journalFileCount}</b>}</strong><small>{journalFileCount === 1 ? "1 arquivo no diário" : `${journalFileCount} arquivos no diário`}</small></div></header>{journal.flatMap((entry) => (entry.fileDocuments ?? []).map((file) => ({ file, entry }))).map(({ file, entry }) => <article key={file.id}><FileSignature aria-hidden="true" /><span><strong>{file.name}</strong><small>{entry.title}</small></span><button type="button" onClick={() => void registryService.downloadDocument(file.id, file.name).catch((error) => setGroup10Error(error instanceof Error ? error.message : 'Não foi possível baixar o arquivo.'))}>Baixar</button></article>)}</aside></div>
      </section>}
    </div>
    {action && <WorkDetailActionModal action={action} work={work} error={group10Error} onClose={() => setAction(null)} onSubmit={handleActionSubmit} />}
    {confirmPrompt && <ConfirmDialog title={confirmPrompt.title} message={confirmPrompt.message} confirmLabel={confirmPrompt.confirmLabel} cancelLabel={confirmPrompt.cancelLabel ?? "Cancelar"} tone={confirmPrompt.tone ?? "default"} onConfirm={() => { confirmPrompt.onConfirm(); setConfirmPrompt(null); }} onCancel={() => setConfirmPrompt(null)} />}
  </>;
}

function WorkDetailActionModal({ action, work, error, onClose, onSubmit }: { action: NonNullable<WorkDetailAction>; work: WorkRecord; error: string | null; onClose: () => void; onSubmit: (action: NonNullable<WorkDetailAction>, data: FormData) => Promise<void> }) {
  const modalRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const targetActivity = "activity" in action ? action.activity : null;
  const presentation: Record<NonNullable<WorkDetailAction>["type"], { eyebrow: string; title: string; submit: string }> = {
    update: { eyebrow: "Diário da obra", title: "Registrar atualização", submit: "Salvar atualização" },
    activity: { eyebrow: "Planejamento", title: "Adicionar atividade", submit: "Adicionar atividade" },
    team: { eyebrow: "Equipe", title: "Adicionar pessoa", submit: "Adicionar à equipe" },
    cash: { eyebrow: "Caixa da obra", title: "Realizar ajuste de caixa", submit: "Registrar ajuste" },
    block: { eyebrow: targetActivity?.id ?? work.id, title: "Bloquear atividade", submit: "Registrar bloqueio" },
    reprogram: { eyebrow: targetActivity?.id ?? work.id, title: "Reprogramar atividade", submit: "Salvar nova data" },
  };
  const copy = presentation[action.type];
  const { onFormChange, requestClose, discardDialog } = useDiscardGuard(onClose, "Os dados preenchidos neste formulário não serão salvos.");
  const defaultActivityStartDate = WORKS_DEMO_DATE_ISO;
  const defaultActivityEndDate = work.endDateIso >= defaultActivityStartDate ? work.endDateIso : defaultActivityStartDate;
  const [activityStartDate, setActivityStartDate] = useState(defaultActivityStartDate);
  const [activityEndDate, setActivityEndDate] = useState(defaultActivityEndDate);
  const defaultTeamStartDate = WORKS_DEMO_DATE_ISO;
  const defaultTeamEndDate = work.endDateIso >= defaultTeamStartDate ? work.endDateIso : defaultTeamStartDate;
  const [teamStartDate, setTeamStartDate] = useState(defaultTeamStartDate);
  const [teamEndDate, setTeamEndDate] = useState(defaultTeamEndDate);
  const [reprogramEndDate, setReprogramEndDate] = useState(() => action.type === "reprogram" ? action.activity.endDateIso : WORKS_DEMO_DATE_ISO);
  const [updateFiles, setUpdateFiles] = useState<string[]>([]);
  const [updateFilesActual, setUpdateFilesActual] = useState<File[]>([]);

  useEffect(() => {
    const panel = modalRef.current;
    if (!panel) return;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstField = panel.querySelector<HTMLElement>("input:not([type='hidden']), select, textarea");
    (firstField ?? panel).focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_ELEMENTS))
        .filter((element) => element.getClientRects().length > 0 && element.getAttribute("aria-hidden") !== "true");
      if (!focusable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener("keydown", handleKeyDown, true);
      window.requestAnimationFrame(() => opener?.isConnected && opener.focus());
    };
  }, [requestClose]);
  return <ModalPortal><div className="modal-layer" role="dialog" aria-modal="true" aria-label={copy.title}><button type="button" className="drawer-backdrop" onClick={requestClose} aria-label="Fechar formulário" /><form ref={modalRef} tabIndex={-1} className="receipt-modal work-detail-modal" onChange={onFormChange} onSubmit={(event) => { event.preventDefault(); if (busy) return; const data = new FormData(event.currentTarget); updateFilesActual.forEach((file) => data.append('uploadFiles', file)); setBusy(true); void onSubmit(action, data).finally(() => setBusy(false)); }}><ModalHeader eyebrow={copy.eyebrow} title={copy.title} onClose={requestClose} /><div className="work-detail-modal-body">
    {error && <p className="work-group10-error full-field" role="alert">{error}</p>}
    {action.type === "update" && <div className="form-grid"><label>Tipo de registro<select name="kind" defaultValue="Atualização"><option>Atualização</option><option>Ocorrência</option><option>Pendência</option><option>Arquivo</option></select></label><label>Progresso atual (%)<input name="progress" type="number" min="0" max="100" defaultValue={work.progress} required /></label><label className="full-field">Título<input name="title" placeholder="Ex.: Setor B concluído" required /></label><label className="full-field">Descrição<textarea name="description" rows={4} placeholder="O que aconteceu e qual é o próximo passo?" required /></label><label className="full-field">Próxima atividade<input name="nextActivity" defaultValue={work.nextActivity} required /></label><FileField className="full-field" multiple label="Fotos ou arquivos" hint="Arquivos enviados e preservados no diário da obra." accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" value={updateFiles} onChange={setUpdateFiles} onFilesChange={setUpdateFilesActual} /></div>}
    {action.type === "activity" && <div className="form-grid"><label>Etapa<select name="stage" defaultValue="Execução"><option>Preparação</option><option>Execução</option><option>Entrega</option></select></label><label>Responsável<select name="manager" defaultValue={work.manager}>{WORK_TEAM_OPTIONS.map((member) => <option key={member.name}>{member.name}</option>)}</select></label><label className="full-field">Atividade<input name="title" placeholder="Ex.: Teste e conferência final" required /></label><label>Início<input name="startDateIso" type="date" value={activityStartDate} onChange={(event) => setActivityStartDate(event.target.value)} required /></label><label>Conclusão<input name="endDateIso" type="date" value={activityEndDate} min={activityStartDate || undefined} onChange={(event) => setActivityEndDate(event.target.value)} required /></label></div>}
    {action.type === "team" && <div className="form-grid"><label>Pessoa<select name="name" defaultValue="Lucas Rocha">{WORK_TEAM_OPTIONS.map((member) => <option key={member.name}>{member.name}</option>)}</select></label><label>Função<input name="role" placeholder="Ex.: Técnico de manutenção" required /></label><label>Início<input name="startDateIso" type="date" value={teamStartDate} onChange={(event) => { const nextStart = event.target.value; setTeamStartDate(nextStart); if (teamEndDate && nextStart > teamEndDate) setTeamEndDate(nextStart); }} required /></label><label>Fim<input name="endDateIso" type="date" value={teamEndDate} min={teamStartDate || undefined} onChange={(event) => setTeamEndDate(event.target.value)} required /></label><label>Forma de apontamento<select name="workMode"><option>Horas</option><option>Diárias</option></select></label><label>Quantidade<input name="quantity" type="number" min="0.5" step="0.5" required /></label><label>Valor por unidade<input name="unitRate" type="number" min="0" step="0.01" required /></label></div>}
    {action.type === "cash" && <div className="form-grid"><p className="work-detail-modal-context full-field"><strong>Ajuste manual</strong>Use um valor positivo ou negativo para corrigir o saldo após uma conferência. Aportes são registrados pelos pagamentos dos sócios.</p><label>Data<input name="dateIso" type="date" defaultValue={new Date().toLocaleDateString('en-CA')} required /></label><label className="full-field">Descrição<input name="description" placeholder="Ex.: Correção do saldo após conferência" required /></label><label>Valor do ajuste<input name="amount" type="number" step="0.01" required /></label></div>}
    {action.type === "block" && <div className="form-grid"><p className="work-detail-modal-context full-field"><strong>{action.activity.title}</strong>O motivo ficará visível no planejamento e no diário.</p><label className="full-field">Motivo do bloqueio<textarea name="reason" rows={4} placeholder="Explique o que impede a continuidade." required /></label></div>}
    {action.type === "reprogram" && <div className="form-grid"><p className="work-detail-modal-context full-field"><strong>{action.activity.title}</strong>Prazo atual: {formatExpenseDate(action.activity.endDateIso)}</p><label>Nova conclusão<input name="endDateIso" type="date" value={reprogramEndDate} min={action.activity.startDateIso} onChange={(event) => setReprogramEndDate(event.target.value)} required /></label><label className="full-field">Justificativa<textarea name="reason" rows={3} placeholder="Por que a data está sendo alterada?" required /></label></div>}
  </div><footer><button type="button" className="secondary-button" onClick={requestClose} disabled={busy}>Cancelar</button><button type="submit" className="primary-button button-with-icon" disabled={busy}><Check aria-hidden="true" />{busy ? 'Salvando…' : copy.submit}</button></footer></form>
    {discardDialog}
  </div></ModalPortal>;
}

function WorkFormPage({ work, works, properties, units, onCancel, onSave }: { work: WorkRecord | null; works: WorkRecord[]; properties: Property[]; units: Unit[]; onCancel: () => void; onSave: (work: WorkRecord) => void }) {
  const [step, setStep] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [errors, setErrors] = useState<WorkFormErrors>({});
  const [draft, setDraft] = useState<WorkFormDraft>(() => ({
    interventionType: work?.interventionType ?? "Obra",
    title: work?.title ?? "",
    property: work?.property ?? "",
    unit: work?.unit ?? "",
    description: work?.description ?? "",
    priority: work?.priority ?? "Média",
    manager: work?.manager ?? "",
    team: work?.team ?? [],
    startDateIso: work?.startDateIso ?? WORKS_DEMO_DATE_ISO,
    endDateIso: work?.endDateIso ?? "",
    status: work?.status ?? "Planejada",
    budget: work ? String(work.budget) : "",
    reserve: work?.reserve ? String(work.reserve) : "",
    notes: work?.notes ?? "",
    attachments: work?.attachments ?? [],
  }));
  const availableUnits = units.filter((unit) => unit.property === draft.property);
  const selectedProperty = properties.find((property) => property.name === draft.property);
  const isEditing = Boolean(work);
  const steps = [
    { number: 1, title: "Dados da obra", description: "O que será feito" },
    { number: 2, title: "Responsáveis e prazos", description: "Quem e quando" },
    { number: 3, title: "Valores e revisão", description: "Quanto e confirmação" },
  ];

  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>(".work-form-card .invalid")?.focus());
  }, [errors]);

  const clearErrors = (...keys: WorkFormErrorKey[]) => {
    setErrors((current) => {
      const next = { ...current };
      keys.forEach((key) => delete next[key]);
      return next;
    });
  };
  const updateDraft = <K extends keyof WorkFormDraft>(key: K, value: WorkFormDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
    clearErrors(key, ...(key === "startDateIso" || key === "endDateIso" ? ["dateRange" as const] : []));
  };
  const updateProperty = (property: string) => {
    setDraft((current) => ({ ...current, property, unit: units.some((unit) => unit.property === property && unit.name === current.unit) ? current.unit : "" }));
    setDirty(true);
    clearErrors("property", "unit");
  };
  const updateManager = (manager: string) => {
    setDraft((current) => ({ ...current, manager, team: current.team.filter((member) => member !== manager) }));
    setDirty(true);
    clearErrors("manager", "team");
  };
  const goToStep = (nextStep: number) => {
    setStep(nextStep);
    setErrors({});
    window.requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(".work-form-card");
      if (!card) return;
      window.scrollTo({ top: Math.max(0, card.getBoundingClientRect().top + window.scrollY - 76), behavior: "auto" });
    });
  };
  const toggleTeamMember = (member: string) => {
    updateDraft("team", draft.team.includes(member) ? draft.team.filter((name) => name !== member) : [...draft.team, member]);
  };
  const validateStep = (targetStep: number) => {
    const nextErrors: WorkFormErrors = {};
    if (targetStep === 1) {
      if (!draft.title.trim()) nextErrors.title = "Informe um nome curto para identificar a obra.";
      if (!draft.property) nextErrors.property = "Selecione o imóvel onde o serviço será realizado.";
      if (draft.unit && !units.some((unit) => unit.property === draft.property && unit.name === draft.unit)) nextErrors.unit = "Selecione uma unidade pertencente ao imóvel escolhido.";
    }
    if (targetStep === 2) {
      if (!draft.manager) nextErrors.manager = "Selecione a pessoa responsável pela obra.";
      if (!draft.startDateIso) nextErrors.startDateIso = "Informe a data prevista para o início.";
      if (!draft.endDateIso) nextErrors.endDateIso = "Informe a data prevista para a conclusão.";
      if (draft.startDateIso && draft.endDateIso && draft.endDateIso < draft.startDateIso) nextErrors.dateRange = "A conclusão não pode ser anterior ao início.";
    }
    if (targetStep === 3) {
      const budget = Number(draft.budget);
      const reserve = draft.reserve ? Number(draft.reserve) : 0;
      if (!draft.budget || !Number.isFinite(budget) || budget <= 0) nextErrors.budget = "Informe um valor previsto maior que zero.";
      if (!Number.isFinite(reserve) || reserve < 0) nextErrors.reserve = "A reserva não pode ter valor negativo.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };
  const handleCancel = () => {
    if (dirty) { setDiscardOpen(true); return; }
    onCancel();
  };
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateStep(step)) return;
    if (step < 3) {
      goToStep(step + 1);
      return;
    }
    const budget = Number(draft.budget);
    const reserve = draft.reserve ? Number(draft.reserve) : 0;
    const spent = work?.spent ?? 0;
    const financesChanged = !work || budget !== work.budget || reserve !== (work.reserve ?? 0);
    const progress = draft.status === "Concluída" ? 100 : work?.progress ?? (draft.status === "Em andamento" ? 5 : 0);
    const risk = draft.status === "Concluída" ? "Concluída" : draft.endDateIso < WORKS_DEMO_DATE_ISO && draft.status !== "Cancelada" ? "Em atraso" : "Dentro do prazo";
    onSave({
      id: work?.id ?? nextRecordId("OBR", works),
      databaseId: work?.databaseId,
      title: draft.title.trim(),
      property: draft.property,
      unit: draft.unit || undefined,
      manager: draft.manager,
      status: draft.status,
      priority: draft.priority,
      risk,
      progress,
      startDateIso: draft.startDateIso,
      endDateIso: draft.endDateIso,
      endLabel: formatExpenseDate(draft.endDateIso),
      updatedAtIso: `${WORKS_DEMO_DATE_ISO}T12:00:00`,
      budget,
      spent,
      projectedCashBalance: financesChanged ? budget + reserve - spent : work?.projectedCashBalance ?? budget + reserve - spent,
      nextActivity: work?.nextActivity ?? (draft.status === "Em andamento" ? "Registrar primeira atividade" : "Definir planejamento inicial"),
      lastUpdateLabel: isEditing ? "Atualizada agora" : "Cadastrada agora",
      interventionType: draft.interventionType,
      description: draft.description.trim() || undefined,
      reserve,
      team: draft.team,
      notes: draft.notes.trim() || undefined,
      attachments: [],
    });
  };

  const firstError = Object.values(errors)[0];
  const draftInvestment = (Number(draft.budget) || 0) + (Number(draft.reserve) || 0);
  const formProgress = Math.round((step / steps.length) * 100);
  return <div className="work-form-page">
    <section className="work-form-heading" aria-labelledby="work-form-title">
      <button type="button" className="work-form-back" onClick={handleCancel}><ArrowRight aria-hidden="true" />Voltar para obras</button>
      <div><p className="eyebrow">Módulo 2 · Gestão de Obras</p><span className="work-form-mode">{isEditing ? work?.id : "Novo cadastro"}</span><h1 id="work-form-title">{isEditing ? "Editar obra" : "Nova obra"}</h1><p>{isEditing ? "Atualize somente o que mudou. Os dados serão gravados na base da obra." : "Cadastre o essencial agora. O restante poderá ser detalhado dentro da obra."}</p></div>
    </section>

    <nav className="work-form-stepper" aria-label="Etapas do cadastro">
      <ol>{steps.map((item) => <li key={item.number} className={`${item.number === step ? "active" : ""} ${item.number < step ? "completed" : ""}`}><button type="button" disabled={item.number > step} aria-current={item.number === step ? "step" : undefined} onClick={() => { if (item.number < step) goToStep(item.number); }}><span>{item.number < step ? <Check aria-hidden="true" /> : item.number}</span><strong>{item.title}</strong><small>{item.description}</small></button></li>)}</ol>
    </nav>

    <form className="work-form-shell" onSubmit={handleSubmit} noValidate>
      <button type="button" className="work-form-preview-toggle" aria-pressed={!previewOpen} onClick={() => setPreviewOpen((open) => !open)}>{previewOpen ? <PanelRightClose aria-hidden="true" /> : <PanelRightOpen aria-hidden="true" />}{previewOpen ? "Ocultar resumo" : "Mostrar resumo"}</button>
      <div className={`work-form-workspace ${previewOpen ? "" : "work-form-workspace-solo"}`}>
        <section className="work-form-card" aria-labelledby={`work-form-step-${step}`}>
        <header><span>0{step}</span><div><h2 id={`work-form-step-${step}`}>{steps[step - 1].title}</h2><p>{step === 1 ? "Comece pelas informações que ajudam a localizar e entender a obra." : step === 2 ? "Defina uma referência principal e o prazo planejado." : "Informe a previsão inicial e confira o resumo antes de salvar."}</p></div><small className="work-form-required-note"><b>*</b> campos obrigatórios</small></header>
        {firstError && <p className="work-form-alert" role="alert"><TriangleAlert aria-hidden="true" /><span><strong>Não foi possível continuar.</strong>{firstError}</span></p>}

        {step === 1 && <div className="work-form-grid">
          <label><span>Tipo de intervenção <b>*</b></span><select value={draft.interventionType} onChange={(event) => updateDraft("interventionType", event.target.value as WorkInterventionType)}>{WORK_INTERVENTION_OPTIONS.map((type) => <option key={type}>{type}</option>)}</select></label>
          <label><span>Prioridade <b>*</b></span><select value={draft.priority} onChange={(event) => updateDraft("priority", event.target.value as WorkPriority)}>{WORK_PRIORITY_OPTIONS.map((priority) => <option key={priority}>{priority}</option>)}</select><small>Use “Urgente” somente quando houver risco imediato ou interrupção da operação.</small></label>
          <label className="work-form-field-wide"><span>Nome da obra <b>*</b></span><input className={errors.title ? "invalid" : ""} value={draft.title} maxLength={100} onChange={(event) => updateDraft("title", event.target.value)} placeholder="Ex.: Reforma da cobertura" autoFocus aria-invalid={Boolean(errors.title)} />{errors.title && <small className="work-form-error">{errors.title}</small>}</label>
          <label><span>Imóvel <b>*</b></span><select className={errors.property ? "invalid" : ""} value={draft.property} onChange={(event) => updateProperty(event.target.value)} aria-invalid={Boolean(errors.property)}><option value="">Selecione um imóvel</option>{properties.map((property) => <option key={property.id} value={property.name}>{property.name}</option>)}</select>{errors.property && <small className="work-form-error">{errors.property}</small>}{selectedProperty && <small>{selectedProperty.address}</small>}</label>
          <label><span>Unidade <em>opcional</em></span><select className={errors.unit ? "invalid" : ""} value={draft.unit} disabled={!draft.property || availableUnits.length === 0} onChange={(event) => updateDraft("unit", event.target.value)} aria-invalid={Boolean(errors.unit)}><option value="">{!draft.property ? "Selecione primeiro o imóvel" : availableUnits.length ? "Toda a área do imóvel" : "Este imóvel não possui unidades"}</option>{availableUnits.map((unit) => <option key={unit.id}>{unit.name}</option>)}</select>{errors.unit && <small className="work-form-error">{errors.unit}</small>}{draft.property && availableUnits.length > 0 && <small>Deixe em branco quando a obra abranger todo o imóvel.</small>}</label>
          <label className="work-form-field-wide"><span>Descrição curta <em>opcional</em></span><textarea value={draft.description} maxLength={240} rows={3} onChange={(event) => updateDraft("description", event.target.value)} placeholder="Resuma o objetivo e o escopo principal." /><small>{draft.description.length}/240 caracteres</small></label>
        </div>}

        {step === 2 && <div className="work-form-grid">
          <label><span>Responsável principal <b>*</b></span><select className={errors.manager ? "invalid" : ""} value={draft.manager} onChange={(event) => updateManager(event.target.value)} aria-invalid={Boolean(errors.manager)}><option value="">Selecione uma pessoa</option>{WORK_TEAM_OPTIONS.map((member) => <option key={member.name}>{member.name}</option>)}</select>{errors.manager && <small className="work-form-error">{errors.manager}</small>}</label>
          {isEditing ? <label><span>Situação <b>*</b></span><select value={draft.status} onChange={(event) => updateDraft("status", event.target.value as WorkStatus)}>{["Planejada", "Em andamento", "Pausada", "Concluída", "Cancelada"].map((status) => <option key={status}>{status}</option>)}</select></label> : <label className="work-form-status-toggle"><span>Situação inicial</span><span><input type="checkbox" checked={draft.status === "Em andamento"} onChange={(event) => updateDraft("status", event.target.checked ? "Em andamento" : "Planejada")} /><span><strong>A obra já começou</strong><small>{draft.status === "Em andamento" ? "Será cadastrada como Em andamento." : "Será cadastrada como Planejada."}</small></span></span></label>}
          <label><span>Início previsto <b>*</b></span><input type="date" className={errors.startDateIso ? "invalid" : ""} value={draft.startDateIso} onChange={(event) => updateDraft("startDateIso", event.target.value)} aria-invalid={Boolean(errors.startDateIso)} />{errors.startDateIso && <small className="work-form-error">{errors.startDateIso}</small>}</label>
          <label><span>Conclusão prevista <b>*</b></span><input type="date" className={errors.endDateIso || errors.dateRange ? "invalid" : ""} value={draft.endDateIso} min={draft.startDateIso || undefined} onChange={(event) => updateDraft("endDateIso", event.target.value)} aria-invalid={Boolean(errors.endDateIso || errors.dateRange)} />{errors.endDateIso && <small className="work-form-error">{errors.endDateIso}</small>}{errors.dateRange && <small className="work-form-error">{errors.dateRange}</small>}</label>
          <fieldset className="work-form-team work-form-field-full"><legend>Equipe adicional <em>opcional</em></legend><p>Selecione apenas quem precisa acompanhar a execução.</p><div>{WORK_TEAM_OPTIONS.filter((member) => member.name !== draft.manager).map((member) => <label key={member.name} className={draft.team.includes(member.name) ? "selected" : ""}><input type="checkbox" checked={draft.team.includes(member.name)} onChange={() => toggleTeamMember(member.name)} /><span><strong>{member.name}</strong><small>{member.role}</small></span><Check aria-hidden="true" /></label>)}</div></fieldset>
        </div>}

        {step === 3 && <>
          <div className="work-form-grid">
            <label><span>Valor previsto <b>*</b></span><div className="work-form-money"><b>R$</b><input type="number" min="0" step="0.01" className={errors.budget ? "invalid" : ""} value={draft.budget} onChange={(event) => updateDraft("budget", event.target.value)} placeholder="0,00" aria-invalid={Boolean(errors.budget)} /></div>{errors.budget && <small className="work-form-error">{errors.budget}</small>}</label>
            <label><span>Reserva de contingência <em>opcional</em></span><div className="work-form-money"><b>R$</b><input type="number" min="0" step="0.01" className={errors.reserve ? "invalid" : ""} value={draft.reserve} onChange={(event) => updateDraft("reserve", event.target.value)} placeholder="0,00" aria-invalid={Boolean(errors.reserve)} /></div>{errors.reserve && <small className="work-form-error">{errors.reserve}</small>}</label>
            <label className="work-form-field-wide"><span>Observações <em>opcional</em></span><textarea value={draft.notes} maxLength={500} rows={4} onChange={(event) => updateDraft("notes", event.target.value)} placeholder="Registre restrições, acordos ou orientações importantes." /><small>{draft.notes.length}/500 caracteres</small></label>
          </div>
          <section className="work-form-review" aria-labelledby="work-form-review-title"><header><div><p className="eyebrow">Conferência rápida</p><h3 id="work-form-review-title">Resumo da obra</h3></div><CircleCheck aria-hidden="true" /></header><dl><div><dt>Intervenção</dt><dd>{draft.interventionType} · {draft.priority}</dd><small>{draft.title}</small></div><div><dt>Local</dt><dd>{draft.property}</dd><small>{draft.unit || "Toda a área do imóvel"}</small></div><div><dt>Responsável</dt><dd>{draft.manager}</dd><small>{draft.team.length ? `+ ${draft.team.length} na equipe` : "Sem equipe adicional"}</small></div><div><dt>Prazo</dt><dd>{draft.startDateIso ? formatExpenseDate(draft.startDateIso) : "Não informado"}</dd><small>até {draft.endDateIso ? formatExpenseDate(draft.endDateIso) : "não informado"}</small></div><div><dt>Previsão total</dt><dd>{draft.budget ? brl.format(Number(draft.budget) + Number(draft.reserve || 0)) : "Não informada"}</dd><small>Valor previsto + reserva</small></div><div><dt>Situação</dt><dd><WorkStatusBadge status={draft.status} /></dd><small>Arquivos podem ser incluídos no diário da obra</small></div></dl></section>
        </>}
        </section>

        <aside className="work-form-context" aria-label="Visão resumida do cadastro">
          <div className={`work-form-context-image ${selectedProperty ? "selected" : "empty"}`}>
            <img src={selectedProperty ? propertyCoverImages[selectedProperty.id] ?? fallbackPropertyCover : fallbackPropertyCover} alt={selectedProperty ? `Fachada de ${selectedProperty.name}` : ""} width="640" height="440" />
            <span className="work-form-context-shade" aria-hidden="true" />
            <span className="work-form-context-copy"><small>Contexto da intervenção</small><strong>{selectedProperty?.name ?? "Escolha o imóvel da obra"}</strong><em>{selectedProperty?.address ?? "A imagem e os dados do local aparecerão aqui."}</em></span>
          </div>
          <div className="work-form-context-body">
            <header><div><p className="eyebrow">Visão do cadastro</p><h2>{draft.title.trim() || (isEditing ? "Atualização da obra" : "Nova intervenção")}</h2></div><b>Etapa {step}/3</b></header>
            <span className="work-form-context-progress" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={3} aria-label={`Etapa ${step} de 3 do cadastro`}><i style={{ width: `${formProgress}%` }} /></span>
            <dl>
              <div><dt><Building2 aria-hidden="true" />Local</dt><dd><strong>{draft.property || "Ainda não selecionado"}</strong><span>{draft.unit || (selectedProperty ? `${selectedProperty.units} ${selectedProperty.units === 1 ? "unidade cadastrada" : "unidades cadastradas"}` : "Defina na primeira etapa")}</span></dd></div>
              <div><dt><CalendarClock aria-hidden="true" />Prazo</dt><dd><strong>{draft.endDateIso ? formatExpenseDate(draft.endDateIso) : "A definir"}</strong><span>{draft.startDateIso ? `Início em ${formatExpenseDate(draft.startDateIso)}` : "Datas ainda não informadas"}</span></dd></div>
              <div><dt><HandCoins aria-hidden="true" />Investimento</dt><dd><strong>{draftInvestment > 0 ? brl.format(draftInvestment) : "A definir"}</strong><span>{draft.reserve ? "Inclui reserva de contingência" : "Valor previsto + eventual reserva"}</span></dd></div>
              <div><dt><ClipboardList aria-hidden="true" />Situação</dt><dd><WorkStatusBadge status={draft.status} /><span>{draft.manager ? `Responsável: ${draft.manager}` : "Responsável ainda não definido"}</span></dd></div>
            </dl>
            <p className="work-form-context-note"><WifiOff aria-hidden="true" /><span><strong>Cadastro persistido</strong>Os dados principais e a equipe selecionada são gravados na base operacional.</span></p>
          </div>
        </aside>
      </div>

      <footer className="work-form-footer"><div><strong>Etapa {step} de 3</strong><span>{step === 3 ? "Revise e confirme o cadastro." : "Você poderá voltar sem perder o preenchimento."}</span></div><div className={step === 1 ? "single-action" : ""}>{step > 1 && <button type="button" className="secondary-button" onClick={() => goToStep(Math.max(1, step - 1))}>Voltar</button>}<button type="submit" className="primary-button button-with-icon">{step === 3 ? <><Check aria-hidden="true" />{isEditing ? "Salvar alterações" : "Cadastrar obra"}</> : <>{step === 1 ? "Continuar: responsáveis" : "Continuar: valores"}<ArrowRight aria-hidden="true" /></>}</button></div></footer>
    </form>
    {discardOpen && <ConfirmDialog title={isEditing ? "Descartar alterações?" : "Descartar cadastro?"} message="As informações preenchidas nesta obra não serão salvas." confirmLabel="Descartar" cancelLabel="Continuar editando" tone="danger" onConfirm={onCancel} onCancel={() => setDiscardOpen(false)} />}
  </div>;
}

function DashboardPage({ charges, negotiations, expenses, properties, units, contracts, onNavigate }: { charges: Charge[]; negotiations: Record<string, ChargeNegotiation>; expenses: Expense[]; properties: Property[]; units: Unit[]; contracts: Contract[]; onNavigate: (page: Page, status?: string) => void }) {
  // Competência e data-base derivadas da data atual (antes eram fixas em "08/2026").
  const now = new Date();
  const monthAbbr = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const currentCompetence = `${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
  const dataBaseLabel = `${now.getDate()} ${monthAbbr[now.getMonth()]} ${now.getFullYear()}`;
  const openCharges = charges.filter((charge) => charge.status !== "Recebida");
  const overdueCharges = charges.filter((charge) => charge.status === "Vencida");
  const partialCharges = charges.filter((charge) => charge.status === "Parcial");
  const openExpenses = expenses.filter((expense) => expense.status !== "Pago");
  const overdueExpenses = expenses.filter((expense) => expense.status === "Vencido");
  const receivableBalance = openCharges.reduce((sum, charge) => sum + operationalChargeBalance(charge, negotiations[charge.id]), 0);
  const overdueReceivable = overdueCharges.reduce((sum, charge) => sum + chargeBalance(charge), 0);
  const payableBalance = openExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const currentPeriodCharges = charges.filter((charge) => charge.competence === currentCompetence);
  const currentPeriodBilled = currentPeriodCharges.reduce((sum, charge) => sum + chargeTotal(charge), 0);
  const currentPeriodReceived = currentPeriodCharges.reduce((sum, charge) => sum + receivedTotal(charge), 0);
  const currentPeriodExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const currentPeriodPaidExpenses = expenses.filter((expense) => expense.status === "Pago").reduce((sum, expense) => sum + expense.amount, 0);
  const projectedResult = currentPeriodBilled - currentPeriodExpenses;
  const realizedResult = currentPeriodReceived - currentPeriodPaidExpenses;
  const collectionRate = currentPeriodBilled ? Math.round((currentPeriodReceived / currentPeriodBilled) * 100) : 0;
  const monthlyContractedRevenue = contracts.reduce((sum, contract) => sum + contract.rent, 0);
  const priorityValue = overdueReceivable + overdueExpenses.reduce((sum, expense) => sum + expense.amount, 0) + partialCharges.reduce((sum, charge) => sum + chargeBalance(charge), 0);
  const occupiedUnits = units.filter((unit) => unit.occupied).length;
  const availableUnits = units.length - occupiedUnits;
  const occupancyRate = units.length ? Math.round((occupiedUnits / units.length) * 100) : 0;
  const statusRows = (["Vencida", "Parcial", "Negociada", "Próxima", "Em aberto", "Recebida"] as Status[]).map((status) => ({ status, count: charges.filter((charge) => charge.status === status).length }));
  const statusColors: Record<Status, string> = { Vencida: "var(--status-vencida)", Parcial: "var(--status-parcial)", Negociada: "var(--status-negociada)", "Próxima": "var(--status-proxima)", "Em aberto": "var(--status-aberto)", Recebida: "var(--status-recebida)" };
  const statusSegments = statusRows.filter((row) => row.count > 0);
  const monthlyMap = new Map<string, { billed: number; received: number }>();
  charges.forEach((charge) => {
    const current = monthlyMap.get(charge.competence) ?? { billed: 0, received: 0 };
    current.billed += chargeTotal(charge);
    current.received += receivedTotal(charge);
    monthlyMap.set(charge.competence, current);
  });
  const monthlyRows = Array.from(monthlyMap, ([competence, values]) => ({ competence, ...values })).sort((a, b) => {
    const [monthA, yearA] = a.competence.split("/").map(Number);
    const [monthB, yearB] = b.competence.split("/").map(Number);
    return yearA * 12 + monthA - (yearB * 12 + monthB);
  });
  const monthlyMax = Math.max(...monthlyRows.flatMap((row) => [row.billed, row.received]), 1);
  const chartBilledTotal = monthlyRows.reduce((sum, row) => sum + row.billed, 0);
  const chartReceivedTotal = monthlyRows.reduce((sum, row) => sum + row.received, 0);
  const chartCollectionRate = chartBilledTotal ? Math.round((chartReceivedTotal / chartBilledTotal) * 100) : 0;
  const portfolios = Array.from(new Set(units.map((unit) => unit.portfolio))).map((portfolio) => {
    const portfolioUnits = units.filter((unit) => unit.portfolio === portfolio);
    const occupied = portfolioUnits.filter((unit) => unit.occupied).length;
    return { portfolio, occupied, total: portfolioUnits.length, rate: portfolioUnits.length ? Math.round((occupied / portfolioUnits.length) * 100) : 0 };
  });
  const availabilityByProperty = Array.from(new Set(units.filter((unit) => !unit.occupied).map((unit) => unit.property))).map((property) => ({ property, units: units.filter((unit) => unit.property === property && !unit.occupied) })).sort((left, right) => right.units.length - left.units.length);
  const featuredAvailability = availabilityByProperty[0];
  const featuredProperty = featuredAvailability ? properties.find((property) => property.name === featuredAvailability.property) : undefined;
  const attentionCount = overdueCharges.length + overdueExpenses.length + partialCharges.length;
  return <div className="dashboard-view dashboard-pulse">
    <header className="pulse-heading">
      <div><p>Pulso financeiro · {dataBaseLabel}</p><h1 id="dashboard-title">Seu portfólio, em movimento.</h1><span>Receita, ocupação e prioridades conectadas numa única leitura.</span></div>
      <span className={`pulse-health ${attentionCount ? "is-attention" : ""}`}><i aria-hidden="true" />{attentionCount ? `${attentionCount} ${attentionCount === 1 ? "prioridade" : "prioridades"}` : "Operação saudável"}</span>
    </header>

    <section className="pulse-top" aria-labelledby="dashboard-title">
      <article className="pulse-result">
        <span>Resultado projetado</span>
        <strong className={projectedResult >= 0 ? undefined : "negative"}>{brl.format(projectedResult)}</strong>
        <p>Saldo previsto da competência {currentCompetence}</p>
        <span className="pulse-orbits" aria-hidden="true"><i /><i /><b /></span>
        <dl>
          <div><dt>Entradas previstas</dt><dd>{brl.format(currentPeriodBilled)}</dd></div>
          <div><dt>Despesas registradas</dt><dd>{brl.format(currentPeriodExpenses)}</dd></div>
          <div><dt>Caixa realizado</dt><dd className={realizedResult >= 0 ? undefined : "negative"}>{brl.format(realizedResult)}</dd></div>
        </dl>
      </article>
      <div className="pulse-gauges">
        <button type="button" className="pulse-gauge" onClick={() => onNavigate("Unidades")}>
          <span className="pulse-ring pulse-ring-occupancy" style={{ "--pulse-progress": `${occupancyRate}%` } as CSSProperties}><b>{units.length ? `${occupancyRate}%` : "—"}</b></span>
          <strong>Ocupação</strong><small>{occupiedUnits} de {units.length} unidades</small><i aria-hidden="true"><ArrowRight /></i>
        </button>
        <button type="button" className="pulse-gauge" onClick={() => onNavigate("Cobranças")}>
          <span className="pulse-ring pulse-ring-collection" style={{ "--pulse-progress": `${collectionRate}%` } as CSSProperties}><b>{currentPeriodBilled ? `${collectionRate}%` : "—"}</b></span>
          <strong>Recebimento</strong><small>{brl.format(currentPeriodReceived)} recebidos</small><i aria-hidden="true"><ArrowRight /></i>
        </button>
      </div>
    </section>

    <section className="pulse-decision-grid" aria-label="Decisões da competência">
      <article className="pulse-panel pulse-chart-panel">
        <header><div><span>Fluxo da competência</span><h2>Previsto × recebido</h2></div><div className="chart-legend"><span><i className="legend-billed" />Previsto</span><span><i className="legend-received" />Recebido</span></div></header>
        {monthlyRows.length ? <div className="competence-chart" role="img" aria-label={`Comparação entre valores previstos e recebidos por competência. ${monthlyRows.map((row) => `${row.competence}: previsto ${brl.format(row.billed)}, recebido ${brl.format(row.received)}`).join("; ")}`}><div className="chart-scale" aria-hidden="true"><span>{brlCompact(monthlyMax)}</span><span>{brlCompact(monthlyMax / 2)}</span><span>R$ 0</span></div><div className="chart-plot" style={{ "--chart-columns": Math.max(monthlyRows.length, 1) } as CSSProperties}>{monthlyRows.map((row) => {
          const groupRate = row.billed ? Math.round((row.received / row.billed) * 100) : 0;
          return <div className="chart-group" key={row.competence} tabIndex={0} aria-label={`${row.competence}: previsto ${brl.format(row.billed)}, recebido ${brl.format(row.received)} (${groupRate}% recebido)`}><span className="chart-group-values" aria-hidden="true"><b>{brlCompact(row.billed)}</b><em>{brlCompact(row.received)}</em></span><div className="chart-bars"><i className="chart-bar chart-bar-billed" style={{ "--bar-height": `${(row.billed / monthlyMax) * 100}%` } as CSSProperties} /><i className="chart-bar chart-bar-received" style={{ "--bar-height": `${(row.received / monthlyMax) * 100}%` } as CSSProperties} /></div><strong aria-hidden="true"><b>{row.competence}</b><em>{row.competence.replace(/\/\d{2}(\d{2})$/, "/$1")}</em></strong><span className="chart-tooltip" role="tooltip" aria-hidden="true"><b>{row.competence}</b><span><i className="legend-billed" />Previsto<em>{brl.format(row.billed)}</em></span><span><i className="legend-received" />Recebido<em>{brl.format(row.received)}</em></span><span className="chart-tooltip-rate">{groupRate}% recebido</span></span></div>;
        })}</div></div> : <CompactEmptyState mark="FL" title="Fluxo ainda sem histórico" description="As competências aparecerão aqui após o primeiro faturamento." />}
        <footer><span>Total previsto <strong>{brl.format(chartBilledTotal)}</strong></span><span>Total recebido <strong>{brl.format(chartReceivedTotal)}</strong></span><span>Taxa <strong>{chartCollectionRate}%</strong></span></footer>
      </article>

      <article className="pulse-panel pulse-priorities" aria-labelledby="dashboard-priority-title">
        <header><div><span>Prioridades de hoje</span><h2 id="dashboard-priority-title">Valores que exigem atenção</h2></div><b>{attentionCount ? brl.format(priorityValue) : "Em dia"}</b></header>
        <div className="attention-list financial-attention">{overdueCharges.map((charge) => <button type="button" key={charge.id} onClick={() => onNavigate("Cobranças", "Vencida")}><i className="attention-danger" /><span><strong>{charge.tenant}</strong><small>{charge.id} · cobrança vencida</small></span><b>{brl.format(chargeBalance(charge))}</b></button>)}{overdueExpenses.map((expense) => <button type="button" key={expense.id} onClick={() => onNavigate("Despesas", "Vencido")}><i className="attention-danger" /><span><strong>{expense.supplier}</strong><small>{expense.id} · despesa vencida</small></span><b>{brl.format(expense.amount)}</b></button>)}{partialCharges.map((charge) => <button type="button" key={charge.id} onClick={() => onNavigate("Cobranças", "Parcial")}><i className="attention-warning" /><span><strong>{charge.tenant}</strong><small>{charge.id} · baixa parcial</small></span><b>{brl.format(chargeBalance(charge))}</b></button>)}{attentionCount === 0 && <CompactEmptyState mark="✓" tone="success" title="Operação sem urgências" description="Novas pendências financeiras aparecerão aqui em ordem de prioridade." />}</div>
      </article>

      <article className="pulse-panel pulse-property">
        <header><div><span>Imóvel em destaque</span><h2>{featuredProperty?.name ?? "Patrimônio ocupado"}</h2></div><b>{availableUnits} {availableUnits === 1 ? "disponível" : "disponíveis"}</b></header>
        {featuredAvailability && featuredProperty ? <div className="pulse-property-body"><img src={propertyCoverImages[featuredProperty.id] ?? fallbackPropertyCover} alt={`Fachada de ${featuredProperty.name}`} width="420" height="320" /><div><span>{featuredProperty.portfolio}</span><p>{featuredProperty.address}</p><small>{featuredAvailability.units.length} {featuredAvailability.units.length === 1 ? "unidade livre" : "unidades livres"} neste imóvel</small><div aria-label={`${occupancyRate}% de ocupação geral`}><i style={{ width: `${occupancyRate}%` }} /></div><button type="button" onClick={() => onNavigate("Unidades")}>Explorar disponibilidade <ArrowRight aria-hidden="true" /></button></div></div> : <CompactEmptyState mark="✓" tone="success" title="Patrimônio totalmente ocupado" description="Quando uma unidade ficar disponível, ela ganhará destaque neste espaço." />}
      </article>
    </section>

    <section className="pulse-metric-strip" aria-label="Indicadores operacionais">
      <button type="button" onClick={() => onNavigate("Contratos")}><span><BadgeDollarSign aria-hidden="true" />Receita contratada / mês</span><strong>{brl.format(monthlyContractedRevenue)}</strong><small>Valor-base dos contratos vigentes</small></button>
      <button type="button" onClick={() => onNavigate("Unidades")}><span><DoorOpen aria-hidden="true" />Unidades disponíveis</span><strong>{availableUnits}</strong><small>de {units.length} unidades cadastradas</small></button>
      <button type="button" onClick={() => onNavigate("Contratos")}><span><FileSignature aria-hidden="true" />Contratos ativos</span><strong>{contracts.length}</strong><small>Vínculos vigentes na base</small></button>
      <button type="button" onClick={() => onNavigate("Cobranças")}><span><WalletCards aria-hidden="true" />Saldo a receber</span><strong>{brl.format(receivableBalance)}</strong><small>{openCharges.length} {openCharges.length === 1 ? "cobrança em aberto" : "cobranças em aberto"}</small></button>
      <button type="button" className="is-danger" onClick={() => onNavigate("Cobranças", "Vencida")}><span><TriangleAlert aria-hidden="true" />Recebíveis vencidos</span><strong>{brl.format(overdueReceivable)}</strong><small>{overdueCharges.length} {overdueCharges.length === 1 ? "cobrança exige" : "cobranças exigem"} atenção</small></button>
      <button type="button" onClick={() => onNavigate("Despesas")}><span><ReceiptText aria-hidden="true" />Despesas em aberto</span><strong>{brl.format(payableBalance)}</strong><small>{openExpenses.length} {openExpenses.length === 1 ? "despesa pendente" : "despesas pendentes"}</small></button>
    </section>

    <section className="pulse-detail-grid" aria-label="Detalhes do portfólio">
      <article className="pulse-panel"><header><div><span>Operação patrimonial</span><h2>Ocupação por carteira</h2></div><b>{portfolios.length} {portfolios.length === 1 ? "carteira" : "carteiras"}</b></header><div className="occupancy-list">{portfolios.map((row) => <div className="occupancy-row" key={row.portfolio}><div><strong>{row.portfolio}</strong><span>{row.occupied} de {row.total} unidades</span></div><div className="occupancy-track" role="progressbar" aria-valuenow={row.rate} aria-valuemin={0} aria-valuemax={100} aria-label={`Ocupação de ${row.portfolio}`}><i style={{ width: `${row.rate}%` }} /></div><b>{row.rate}%</b></div>)}{portfolios.length === 0 && <CompactEmptyState mark="OP" title="Ocupação ainda sem dados" description="Cadastre carteiras e unidades para formar este panorama operacional." />}</div><button type="button" className="panel-link" onClick={() => onNavigate("Unidades")}>Ver todas as unidades <span aria-hidden="true"><ArrowRight /></span></button></article>
      <article className="pulse-panel"><header><div><span>Financeiro</span><h2>Carteira de cobranças</h2></div><b>{openCharges.length} em aberto</b></header><div className="status-overview"><div className="status-bar-block"><div className="status-bar-total"><strong>{charges.length}</strong><span>{charges.length === 1 ? "cobrança na carteira" : "cobranças na carteira"}</span></div><div className="status-bar" role="img" aria-label={`Distribuição por situação: ${statusSegments.map((row) => `${row.count} ${row.status}`).join(", ") || "sem cobranças"}`}>{statusSegments.map((row) => <i key={row.status} style={{ flexGrow: row.count, background: statusColors[row.status] }} />)}{charges.length === 0 && <i className="status-bar-empty" />}</div></div><div className="status-breakdown">{statusSegments.map((row) => <button type="button" key={row.status} onClick={() => onNavigate("Cobranças", row.status)}><i aria-hidden="true" style={{ background: statusColors[row.status] }} /><span>{row.status}</span><strong>{row.count}</strong></button>)}{charges.length === 0 && <CompactEmptyState mark="CO" tone="charge" title="Sem cobranças no período" description="A distribuição por situação será formada após a primeira competência." />}</div></div></article>
    </section>
  </div>;
}

function ChargesPage({ charges: rows, summaryCharges, negotiations, total, search, setSearch, portfolioFilter, setPortfolioFilter, statusFilter, setStatusFilter, onOpen, onNew, onReport }: { charges: Charge[]; summaryCharges: Charge[]; negotiations: Record<string, ChargeNegotiation>; total: number; search: string; setSearch: (value: string) => void; portfolioFilter: string; setPortfolioFilter: (value: string) => void; statusFilter: string; setStatusFilter: (value: string) => void; onOpen: (charge: Charge) => void; onNew: () => void; onReport: () => void }) {
  const pendingCharges = summaryCharges.filter((charge) => charge.status !== "Recebida");
  const pending = pendingCharges.reduce((sum, charge) => sum + operationalChargeBalance(charge, negotiations[charge.id]), 0);
  const countByStatus = (status: Status) => pendingCharges.filter((charge) => charge.status === status).length;
  const toggleStatus = (status: Status) => setStatusFilter(statusFilter === status ? "Todas" : status);
  const totalBilled = summaryCharges.reduce((sum, charge) => sum + chargeTotal(charge), 0);
  const totalReceived = summaryCharges.reduce((sum, charge) => sum + receivedTotal(charge), 0);
  const collectionRate = totalBilled ? Math.round((totalReceived / totalBilled) * 100) : 0;
  const overdueBalance = pendingCharges.filter((charge) => charge.status === "Vencida").reduce((sum, charge) => sum + operationalChargeBalance(charge, negotiations[charge.id]), 0);
  const upcomingBalance = pendingCharges.filter((charge) => charge.status === "Próxima").reduce((sum, charge) => sum + operationalChargeBalance(charge, negotiations[charge.id]), 0);
  const negotiatedBalance = pendingCharges.filter((charge) => charge.status === "Negociada").reduce((sum, charge) => sum + operationalChargeBalance(charge, negotiations[charge.id]), 0);
  const hasChargeFilters = Boolean(search.trim() || portfolioFilter !== "Todas as carteiras" || statusFilter !== "Todas");
  const clearChargeFilters = () => { setSearch(""); setPortfolioFilter("Todas as carteiras"); setStatusFilter("Todas"); };
  const cardStatuses = ["Vencida", "Próxima", "Negociada"];

  return <div className="charges-page">
    <PageHeading eyebrow="Gestão de recebíveis" title="Cobranças" description="Priorize valores em risco, acompanhe acordos e registre recebimentos por competência." action="Nova cobrança" onAction={onNew} />
    <section className="charge-command-overview" aria-label="Indicadores de cobranças">
      <div className="charge-command-balance"><span>Saldo em acompanhamento</span><strong>{brl.format(pending)}</strong><small>{pendingCharges.length} {pendingCharges.length === 1 ? "cobrança ativa" : "cobranças ativas"}</small><div><span><b>{collectionRate}% recebido</b><small>{brl.format(totalReceived)} de {brl.format(totalBilled)}</small></span><i aria-hidden="true"><b style={{ width: `${collectionRate}%` }} /></i></div></div>
      <button type="button" className="charge-command-card charge-command-overdue" aria-pressed={statusFilter === "Vencida"} onClick={() => toggleStatus("Vencida")} title="Filtrar cobranças vencidas"><span>Vencidas</span><strong>{countByStatus("Vencida")}</strong><small>{brl.format(overdueBalance)} em risco</small><span className="structure-overview-icon" aria-hidden="true"><TriangleAlert /></span></button>
      <button type="button" className="charge-command-card charge-command-upcoming" aria-pressed={statusFilter === "Próxima"} onClick={() => toggleStatus("Próxima")} title="Filtrar cobranças próximas"><span>Próximas</span><strong>{countByStatus("Próxima")}</strong><small>{brl.format(upcomingBalance)} a vencer</small><span className="structure-overview-icon" aria-hidden="true"><CalendarClock /></span></button>
      <button type="button" className="charge-command-card charge-command-negotiated" aria-pressed={statusFilter === "Negociada"} onClick={() => toggleStatus("Negociada")} title="Filtrar cobranças negociadas"><span>Em negociação</span><strong>{countByStatus("Negociada")}</strong><small>{brl.format(negotiatedBalance)} acordados</small><span className="structure-overview-icon" aria-hidden="true"><Handshake /></span></button>
    </section>
    <TableSection toolbar={<><SearchBar value={search} onChange={setSearch} placeholder="Buscar por contrato, unidade, locatário ou item" /><PortfolioFilter value={portfolioFilter} onChange={setPortfolioFilter} /><FilterSelect label="Filtrar por situação" value={cardStatuses.includes(statusFilter) ? "Todas" : statusFilter} onChange={setStatusFilter} active={statusFilter !== "Todas" && !cardStatuses.includes(statusFilter)}><option>Todas</option><option>Em aberto</option><option>Parcial</option><option>Recebida</option></FilterSelect>{hasChargeFilters && <button type="button" className="charge-clear-filters button-with-icon" onClick={clearChargeFilters}><X aria-hidden="true" />Limpar filtros</button>}<button type="button" className="secondary-button report-export-button button-with-icon" onClick={onReport}><span className="report-export-icon" aria-hidden="true"><ArrowDownToLine /></span>Exportar relatório</button><button type="button" className="primary-button charge-mobile-new button-with-icon" onClick={onNew}><Plus aria-hidden="true" />Nova cobrança</button></>} footer={<><span>{rows.length} de {total} cobranças</span><span>Inclusão, negociação e baixa manuais</span></>}>
      {rows.length > 0 ? <div className="charge-ledger" aria-label="Cobranças cadastradas">{rows.map((charge) => {
        const totalValue = chargeTotal(charge);
        const receivedValue = receivedTotal(charge);
        const balanceValue = operationalChargeBalance(charge, negotiations[charge.id]);
        const receivedRate = totalValue ? Math.min(100, Math.round((receivedValue / totalValue) * 100)) : 0;
        const statusName = charge.status.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(" ", "-");

        return <button type="button" className={`charge-ledger-row charge-ledger-${statusName}`} key={charge.id} onClick={() => onOpen(charge)} aria-label={`Abrir cobrança ${charge.id}, ${charge.status}`}>
          <span className="charge-ledger-marker" aria-hidden="true" />
          <span className="charge-ledger-identity"><span><strong>{charge.id}</strong><small>{charge.portfolio}</small></span><StatusBadge status={charge.status} /></span>
          <span className="charge-ledger-context"><small>{charge.contract} · {charge.competence}</small><strong>{charge.tenant}</strong><span>{charge.property} · {charge.units.join(", ")}</span></span>
          <span className="charge-ledger-due"><small>Vencimento principal</small><strong>{charge.items[0]?.dueDate ?? "Não informado"}</strong><span>{charge.items.length} {charge.items.length === 1 ? "item" : "itens"} · {charge.items.map((item) => item.name).join(" · ")}</span></span>
          <span className="charge-ledger-values"><span><small>Total previsto</small><b>{brl.format(totalValue)}</b></span><span><small>{negotiations[charge.id] ? "Saldo acordado" : "Saldo atual"}</small><strong>{brl.format(balanceValue)}</strong></span><i aria-hidden="true"><b style={{ width: `${receivedRate}%` }} /></i></span>
          <span className="charge-ledger-arrow" aria-hidden="true"><b>Ver detalhes</b><ArrowRight /></span>
        </button>;
      })}</div> : <EmptyState filtered={hasChargeFilters} entity="cobrança" mark="CO" tone="charge" eyebrow="Primeira competência" title="Transforme contratos em recebíveis" description="Crie a primeira cobrança para acompanhar vencimentos, baixas e negociações em um único fluxo." action="Nova cobrança" onAction={onNew} onClear={clearChargeFilters} />}
    </TableSection>
  </div>;
}

function ExpenseStatusBadge({ status }: { status: ExpenseStatus }) {
  return <span className={`status status-${status.toLocaleLowerCase("pt-BR")}`}><i aria-hidden="true" />{status}</span>;
}

function expenseTiming(expense: Expense) {
  const daysUntilDue = Math.round((Date.parse(`${expense.dueIso}T00:00:00Z`) - Date.parse(`${DEMO_DATE_ISO}T00:00:00Z`)) / DAY_IN_MS);
  if (expense.status === "Vencido") {
    const daysOverdue = Math.abs(daysUntilDue);
    return `${daysOverdue} ${daysOverdue === 1 ? "dia" : "dias"} em atraso`;
  }
  if (expense.status === "Pago") return "";
  if (daysUntilDue === 0) return "Vence hoje";
  if (daysUntilDue > 0 && daysUntilDue <= UPCOMING_WINDOW_DAYS) return `Em ${daysUntilDue} ${daysUntilDue === 1 ? "dia" : "dias"}`;
  return "";
}

function isUpcomingExpense(expense: Expense) {
  const daysUntilDue = Math.round((Date.parse(`${expense.dueIso}T00:00:00Z`) - Date.parse(`${DEMO_DATE_ISO}T00:00:00Z`)) / DAY_IN_MS);
  return expense.status === "Pendente" && daysUntilDue >= 0 && daysUntilDue <= UPCOMING_WINDOW_DAYS;
}

function ExpensesPage({ rows, total, categories, search, setSearch, statusFilter, setStatusFilter, categoryFilter, setCategoryFilter, onOpen, onNew }: { rows: Expense[]; total: number; categories: string[]; search: string; setSearch: (value: string) => void; statusFilter: string; setStatusFilter: (value: string) => void; categoryFilter: string; setCategoryFilter: (value: string) => void; onOpen: (expense: Expense) => void; onNew: () => void }) {
  type ExpenseSortKey = "urgent" | "due" | "amount" | "supplier" | "status";
  type ExpenseSortDirection = "asc" | "desc";
  const [sortKey, setSortKey] = useState<ExpenseSortKey>("urgent");
  const [sortDirection, setSortDirection] = useState<ExpenseSortDirection>("asc");
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const visibleRows = upcomingOnly ? rows.filter(isUpcomingExpense) : rows;
  const totalPayable = visibleRows.filter((expense) => expense.status !== "Pago").reduce((sum, expense) => sum + expense.amount, 0);
  const totalOverdue = visibleRows.filter((expense) => expense.status === "Vencido").reduce((sum, expense) => sum + expense.amount, 0);
  const totalPaid = visibleRows.filter((expense) => expense.status === "Pago").reduce((sum, expense) => sum + expense.amount, 0);
  const openAccounts = visibleRows.filter((expense) => expense.status !== "Pago").length;
  const overdueAccounts = visibleRows.filter((expense) => expense.status === "Vencido").length;
  const paidAccounts = visibleRows.filter((expense) => expense.status === "Pago").length;
  const nextDue = visibleRows.filter(isUpcomingExpense).length;
  const totalCommitted = totalPayable + totalPaid;
  const paymentRate = totalCommitted ? Math.round((totalPaid / totalCommitted) * 100) : 0;
  const hasExpenseFilters = Boolean(search.trim() || statusFilter !== "Todas" || categoryFilter !== "Todas as categorias" || upcomingOnly || sortKey !== "urgent" || sortDirection !== "asc");
  const toggleExpenseStatus = (status: ExpenseStatus) => { setUpcomingOnly(false); setStatusFilter(statusFilter === status ? "Todas" : status); };
  const toggleUpcoming = () => { setUpcomingOnly((current) => !current); setStatusFilter(upcomingOnly ? "Todas" : "Pendente"); };
  const handleExpenseStatusChange = (value: string) => { setUpcomingOnly(false); setStatusFilter(value); };
  const clearExpenseFilters = () => {
    setSearch("");
    setStatusFilter("Todas");
    setCategoryFilter("Todas as categorias");
    setSortKey("urgent");
    setSortDirection("asc");
    setUpcomingOnly(false);
  };
  const sortedRows = [...visibleRows].sort((first, second) => {
    if (sortKey === "urgent") {
      const statusDifference = expenseStatusPriority[first.status] - expenseStatusPriority[second.status];
      if (statusDifference) return statusDifference;
      const dueDifference = first.dueIso.localeCompare(second.dueIso);
      return first.status === "Pago" ? -dueDifference : dueDifference;
    }
    const comparison = sortKey === "due" ? first.dueIso.localeCompare(second.dueIso)
      : sortKey === "amount" ? first.amount - second.amount
      : sortKey === "supplier" ? first.supplier.localeCompare(second.supplier, "pt-BR")
      : expenseStatusPriority[first.status] - expenseStatusPriority[second.status];
    return (sortDirection === "asc" ? comparison : -comparison) || first.id.localeCompare(second.id);
  });
  const selectSort = (value: string) => {
    const [nextKey, nextDirection] = value.split(":") as [ExpenseSortKey, ExpenseSortDirection];
    setSortKey(nextKey);
    setSortDirection(nextDirection);
  };
  return <div className="expenses-page">
    <PageHeading eyebrow="Contas a pagar" title="Despesas" description="Antecipe vencimentos, controle compromissos e acompanhe pagamentos em uma visão financeira." action="Nova despesa" onAction={onNew} />
    <section className="expense-command-overview" aria-label="Resumo financeiro das despesas" aria-live="polite">
      <div className="expense-command-payable"><span>Total a pagar</span><strong>{brl.format(totalPayable)}</strong><small>{openAccounts} {openAccounts === 1 ? "compromisso em aberto" : "compromissos em aberto"}</small><div><span><b>{paymentRate}% pago</b><small>{brl.format(totalPaid)} de {brl.format(totalCommitted)}</small></span><i aria-hidden="true"><b style={{ width: `${paymentRate}%` }} /></i></div></div>
      <button type="button" className="expense-command-card expense-command-overdue" aria-pressed={statusFilter === "Vencido"} onClick={() => toggleExpenseStatus("Vencido")}><span>Em atraso</span><strong>{brl.format(totalOverdue)}</strong><small>{overdueAccounts} {overdueAccounts === 1 ? "despesa vencida" : "despesas vencidas"}</small><span className="structure-overview-icon" aria-hidden="true"><TriangleAlert /></span></button>
      <button type="button" className="expense-command-card expense-command-paid" aria-pressed={statusFilter === "Pago"} onClick={() => toggleExpenseStatus("Pago")}><span>Total pago</span><strong>{brl.format(totalPaid)}</strong><small>{paidAccounts} {paidAccounts === 1 ? "despesa quitada" : "despesas quitadas"}</small><span className="structure-overview-icon" aria-hidden="true"><CircleCheck /></span></button>
      <button type="button" className="expense-command-card expense-command-upcoming" aria-pressed={upcomingOnly} onClick={toggleUpcoming}><span>Próximos 7 dias</span><strong>{nextDue}</strong><small>vencimentos a priorizar</small><span className="structure-overview-icon" aria-hidden="true"><CalendarClock /></span></button>
    </section>
    <TableSection toolbar={<><SearchBar value={search} onChange={setSearch} placeholder="Buscar por fornecedor, descrição ou despesa" /><FilterSelect label="Filtrar despesas por status" value={statusFilter} onChange={handleExpenseStatusChange} active={statusFilter !== "Todas" || upcomingOnly}><option>Todas</option><option>Pendente</option><option>Pago</option><option>Vencido</option></FilterSelect><FilterSelect label="Filtrar despesas por categoria" value={categoryFilter} onChange={setCategoryFilter} active={categoryFilter !== "Todas as categorias"}><option>Todas as categorias</option>{categories.map((category) => <option key={category}>{category}</option>)}</FilterSelect><FilterSelect label="Ordenar despesas" value={`${sortKey}:${sortDirection}`} onChange={selectSort} active={`${sortKey}:${sortDirection}` !== "urgent:asc"} variant="sort" wide><option value="urgent:asc">Mais urgentes</option><option value="due:asc">Vencimento: mais próximo</option><option value="due:desc">Vencimento: mais distante</option><option value="amount:desc">Valor: maior primeiro</option><option value="amount:asc">Valor: menor primeiro</option><option value="supplier:asc">Fornecedor: A–Z</option><option value="supplier:desc">Fornecedor: Z–A</option><option value="status:asc">Status: críticos primeiro</option><option value="status:desc">Status: pagos primeiro</option></FilterSelect><button type="button" className="secondary-button expense-clear-filters button-with-icon" onClick={clearExpenseFilters} disabled={!hasExpenseFilters}><RotateCcw aria-hidden="true" />Limpar filtros</button><button type="button" className="primary-button expense-mobile-new button-with-icon" onClick={onNew}><Plus aria-hidden="true" />Nova despesa</button></>} footer={<><span>{sortedRows.length} de {total} despesas</span><span>{hasExpenseFilters ? "Resumo do resultado filtrado" : "Visão geral da base"}</span></>}>
      {sortedRows.length > 0 ? <div className="expense-ledger" aria-label="Despesas cadastradas">{sortedRows.map((expense) => {
        const timing = expenseTiming(expense);
        const stateClass = expense.status === "Vencido" ? "expense-ledger-overdue" : timing ? "expense-ledger-soon" : expense.status === "Pago" ? "expense-ledger-paid" : "expense-ledger-pending";
        return <button type="button" className={`expense-ledger-row ${stateClass}`} key={expense.id} onClick={() => onOpen(expense)} aria-label={`Abrir despesa ${expense.id}, ${expense.status}`}>
          <span className="expense-ledger-marker" aria-hidden="true" />
          <span className="expense-ledger-identity"><span><strong>{expense.id}</strong><small>{expense.category}</small></span><ExpenseStatusBadge status={expense.status} /></span>
          <span className="expense-ledger-context"><small>Fornecedor / beneficiário</small><strong>{expense.supplier}</strong><span>{expense.description}</span></span>
          <span className="expense-ledger-due"><small>Vencimento</small><strong>{expense.dueDate}</strong><span className={expense.status === "Vencido" ? "timing-overdue" : "timing-soon"}>{timing || (expense.status === "Pago" ? `Pago em ${expense.paidDate}` : "Dentro do prazo")}</span></span>
          <span className="expense-ledger-value"><small>Valor da despesa</small><strong>{brl.format(expense.amount)}</strong><span>{expense.status === "Pago" ? "Compromisso quitado" : "Pagamento pendente"}</span></span>
          <span className="expense-ledger-arrow" aria-hidden="true"><ArrowRight /></span>
        </button>;
      })}</div> : <EmptyState filtered={hasExpenseFilters} entity="despesa" mark="DE" tone="expense" eyebrow="Controle financeiro" title="Registre o primeiro compromisso" description="Inclua uma despesa para antecipar vencimentos e acompanhar o ciclo de pagamentos da operação." action="Nova despesa" onAction={onNew} onClear={clearExpenseFilters} />}
    </TableSection>
  </div>;
}

function PortfoliosPage({ portfolios, properties, units, search, setSearch, onNew, onEdit, onViewProperties }: { portfolios: Portfolio[]; properties: Property[]; units: Unit[]; search: string; setSearch: (value: string) => void; onNew: () => void; onEdit: (portfolio: Portfolio) => void; onViewProperties: (portfolio: Portfolio) => void }) {
  const [view, setView] = useState<"cards" | "table">("cards");
  const normalizePortfolioSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  const query = normalizePortfolioSearch(search);
  const documentQuery = query.replace(/\D/g, "");
  const rows = portfolios.filter((portfolio) => normalizePortfolioSearch(`${portfolio.id} ${portfolio.name} ${portfolio.holder} ${portfolio.document}`).includes(query) || (/^[\d.\s/-]+$/.test(query) && documentQuery.length > 0 && portfolio.document.replace(/\D/g, "").includes(documentQuery)));
  const occupiedUnits = units.filter((unit) => unit.occupied).length;
  const availableUnits = units.length - occupiedUnits;
  const occupancy = units.length ? Math.round((occupiedUnits / units.length) * 100) : 0;

  return <div className="portfolios-page">
    <PageHeading eyebrow="Estrutura patrimonial" title="Carteiras" description="Organize a titularidade e acompanhe os imóveis e a ocupação de cada carteira." action="Nova carteira" onAction={onNew} />

    <section className="portfolio-overview" aria-label="Visão consolidada das carteiras">
      <div className="portfolio-overview-intro"><span>Mapa patrimonial <b>Base consolidada</b></span><strong><em>{properties.length}</em> {properties.length === 1 ? "imóvel" : "imóveis"} <b>sob gestão</b></strong><small>Estrutura distribuída em {portfolios.length} {portfolios.length === 1 ? "carteira ativa" : "carteiras ativas"}.</small><div aria-hidden="true"><i /><i /><i /></div></div>
      <div className="portfolio-overview-metric"><i aria-hidden="true"><BriefcaseBusiness /></i><span>Carteiras</span><strong>{portfolios.length}</strong><small>núcleos patrimoniais</small></div>
      <div className="portfolio-overview-metric"><i aria-hidden="true"><DoorOpen /></i><span>Disponibilidade</span><strong>{availableUnits}</strong><small>de {units.length} unidades livres</small></div>
      <div className="portfolio-overview-occupancy"><i aria-hidden="true"><Landmark /></i><span>Ocupação geral</span><strong>{units.length ? `${occupancy}%` : "—"}</strong><small>{units.length ? `${occupiedUnits} de ${units.length} unidades` : "Sem unidades"}</small><span className="portfolio-overview-progress" aria-hidden="true"><b style={{ width: `${occupancy}%` }} /></span></div>
    </section>

    <section className="portfolio-controls" aria-label="Busca e visualização de carteiras">
      <div className="portfolio-controls-heading"><span>Inventário</span><strong>Carteiras cadastradas</strong></div>
      <div className="portfolio-search"><SearchBar value={search} onChange={setSearch} placeholder="Carteira, titular ou CPF/CNPJ" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca de carteiras"><X aria-hidden="true" /></button>}</div>
      <span role="status">{rows.length} de {portfolios.length} {portfolios.length === 1 ? "carteira" : "carteiras"}</span>
      <div className="portfolio-view-switch" role="group" aria-label="Forma de visualização"><button type="button" aria-pressed={view === "cards"} aria-controls="portfolio-results" onClick={() => setView("cards")}><LayoutDashboard aria-hidden="true" />Cards</button><button type="button" aria-pressed={view === "table"} aria-controls="portfolio-results" onClick={() => setView("table")}><ClipboardList aria-hidden="true" />Tabela</button></div>
    </section>

    <div id="portfolio-results">
    {rows.length > 0 ? view === "cards" ? <section className="portfolio-card-grid" aria-label="Carteiras cadastradas">{rows.map((portfolio) => {
      const portfolioProperties = properties.filter((property) => property.portfolio === portfolio.name);
      const portfolioUnits = units.filter((unit) => unit.portfolio === portfolio.name);
      const portfolioOccupied = portfolioUnits.filter((unit) => unit.occupied).length;
      const portfolioOccupancy = portfolioUnits.length ? Math.round((portfolioOccupied / portfolioUnits.length) * 100) : 0;
      const monogram = portfolio.name.split(" ").map((word) => word[0]).join("").slice(0, 2).toUpperCase();
      const tone = portfolios.indexOf(portfolio) % 2 === 0 ? "atlas" : "horizon";
      const portfolioPosition = String(portfolios.indexOf(portfolio) + 1).padStart(2, "0");

      return <article className={`portfolio-card portfolio-card-${tone}`} key={portfolio.id} aria-labelledby={`portfolio-title-${portfolio.id}`}>
        {portfolioProperties.length > 0 ? <div className="portfolio-gallery">
          <span><img src={propertyCoverImages[portfolioProperties[0].id] ?? fallbackPropertyCover} alt={`${portfolioProperties[0].name}, imóvel de ${portfolio.name}`} width="640" height="560" loading="lazy" /></span>
          <span className="portfolio-card-id">{portfolio.id}</span>
          <span className="portfolio-card-monogram" aria-hidden="true">{monogram}</span>
          <span className="portfolio-gallery-caption"><small>Posição / {portfolioPosition}</small><strong>{portfolioProperties.length} {portfolioProperties.length === 1 ? "imóvel vinculado" : "imóveis vinculados"}</strong></span>
        </div> : <div className="portfolio-empty-cover"><span>{monogram}</span><strong>Carteira pronta para receber imóveis</strong><small>Cadastre um imóvel e vincule-o a esta carteira.</small></div>}

        <div className="portfolio-card-body">
          <header><div><span className="portfolio-card-kicker">Carteira / {portfolioPosition}</span><h2 id={`portfolio-title-${portfolio.id}`}>{portfolio.name}</h2></div><button type="button" className="secondary-button portfolio-edit button-with-icon" aria-label={`Editar ${portfolio.name}`} onClick={() => onEdit(portfolio)}><PencilLine aria-hidden="true" />Editar</button></header>
          <div className="portfolio-holder"><span>Titular</span><strong>{portfolio.holder}</strong><small>{portfolio.document.replace(/\D/g, "").length === 11 ? "CPF" : "CNPJ"} · {portfolio.document}</small></div>
          <div className="portfolio-card-metrics">
            <span>Imóveis<strong>{portfolioProperties.length}</strong></span>
            <span>Unidades<strong>{portfolioUnits.length}</strong></span>
            <span>Ocupação<strong>{portfolioUnits.length ? `${portfolioOccupancy}%` : "—"}</strong></span>
          </div>
          <div className="portfolio-occupancy-row"><span><strong>{portfolioUnits.length ? `${portfolioOccupied} ocupadas` : "Sem unidades cadastradas"}</strong><small>{portfolioUnits.length > 0 && `${portfolioUnits.length - portfolioOccupied} disponíveis`}</small></span>{portfolioUnits.length > 0 && <i role="progressbar" aria-label={`Ocupação de ${portfolio.name}`} aria-valuenow={portfolioOccupancy} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${portfolioOccupied} de ${portfolioUnits.length} unidades ocupadas`}><b style={{ width: `${portfolioOccupancy}%` }} /></i>}</div>
          <div className="portfolio-property-list"><header><span>Imóveis vinculados</span>{portfolioProperties.length > 0 && <button type="button" onClick={() => onViewProperties(portfolio)} aria-label={`Ver imóveis de ${portfolio.name}`}>Ver imóveis <ArrowRight aria-hidden="true" /></button>}</header><div>{portfolioProperties.map((property) => <small key={property.id}>{property.name}</small>)}{portfolioProperties.length === 0 && <small>Nenhum imóvel vinculado</small>}</div></div>
        </div>
      </article>;
    })}</section> : <section className="portfolio-table-view" aria-labelledby="portfolio-table-title">
      <header><div><h2 id="portfolio-table-title">Visão cadastral</h2><p>Titulares e estrutura das carteiras, lado a lado.</p></div><small>Deslize para ver todas as colunas</small></header>
      <div className="portfolio-table-scroll" role="region" aria-label="Tabela de carteiras, com rolagem horizontal" tabIndex={0}><table className="compact-table"><caption className="sr-only">Carteiras, titulares, documentos e imóveis vinculados</caption><thead><tr><th scope="col">Carteira</th><th scope="col">Titular</th><th scope="col">CPF / CNPJ</th><th scope="col">Imóveis</th><th scope="col">Unidades</th><th scope="col">Ações</th></tr></thead><tbody>{rows.map((portfolio) => <tr key={portfolio.id}><td><strong>{portfolio.name}</strong><small>{portfolio.id}</small></td><td>{portfolio.holder}</td><td>{portfolio.document}</td><td>{properties.filter((property) => property.portfolio === portfolio.name).length}</td><td>{units.filter((unit) => unit.portfolio === portfolio.name).length}</td><td><button type="button" className="row-action" aria-label={`Editar ${portfolio.name}`} onClick={() => onEdit(portfolio)}>Editar</button></td></tr>)}</tbody></table></div>
    </section> : <div className="portfolio-empty-result"><EmptyState filtered={Boolean(query)} entity="carteira" mark="CA" tone="portfolio" eyebrow="Estrutura patrimonial" title="Comece organizando o patrimônio" description="Crie uma carteira para reunir titularidade, imóveis e indicadores de ocupação em uma visão consolidada." action="Nova carteira" onAction={onNew} onClear={() => setSearch("")} /></div>}
    </div>
  </div>;
}

function PropertiesPage({ properties, units, search, setSearch, portfolioFilter, setPortfolioFilter, onNew, onOpen }: { properties: Property[]; units: Unit[]; search: string; setSearch: (value: string) => void; portfolioFilter: string; setPortfolioFilter: (value: string) => void; onNew: () => void; onOpen: (property: Property) => void }) {
  const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const query = normalizeSearch(search);
  const hasFilters = Boolean(query || portfolioFilter !== "Todas as carteiras");
  const clearFilters = () => { setSearch(""); setPortfolioFilter("Todas as carteiras"); };
  const rows = useIncompleteFirst("imoveis", properties.filter((property) => normalizeSearch(`${property.name} ${property.address} ${property.id} ${property.portfolio}`).includes(query) && (portfolioFilter === "Todas as carteiras" || property.portfolio === portfolioFilter)));
  const visibleUnits = units.filter((unit) => rows.some((property) => property.name === unit.property && property.portfolio === unit.portfolio));
  const occupiedUnits = visibleUnits.filter((unit) => unit.occupied).length;
  const availableUnits = visibleUnits.length - occupiedUnits;
  const occupancy = visibleUnits.length ? Math.round((occupiedUnits / visibleUnits.length) * 100) : 0;
  const visiblePortfolios = new Set(rows.map((property) => property.portfolio)).size;
  const [view, setView] = useState<"cards" | "table">("cards");

  return <div className="properties-page"><PageHeading eyebrow="Estrutura patrimonial" title="Imóveis" description="Explore os empreendimentos, consulte a ocupação e acesse os dados de cada imóvel." action="Novo imóvel" onAction={onNew} />
    <section className="property-insight-strip" aria-label="Resumo dos imóveis exibidos">
      <div className="property-insight-main"><span>{hasFilters ? "Resultado dos filtros" : "Patrimônio em foco"}</span><strong><em>{rows.length}</em> {rows.length === 1 ? "imóvel" : "imóveis"}</strong><small>Em {visiblePortfolios} {visiblePortfolios === 1 ? "carteira" : "carteiras"}</small><div className="structure-overview-spark" aria-hidden="true"><i /><i /><i /></div></div>
      <div><i className="structure-overview-icon" aria-hidden="true"><DoorOpen /></i><span>Unidades</span><strong>{visibleUnits.length}</strong><small>estrutura locável</small></div>
      <div className="property-insight-available"><i className="structure-overview-icon" aria-hidden="true"><KeyRound /></i><span>Disponíveis</span><strong>{availableUnits}</strong><small>unidades livres</small></div>
      <div className="property-insight-occupancy"><i className="structure-overview-icon" aria-hidden="true"><Landmark /></i><span>Ocupação</span><strong>{visibleUnits.length ? `${occupancy}%` : "—"}</strong><small>{visibleUnits.length ? `${occupiedUnits} de ${visibleUnits.length} ocupadas` : "sem unidades"}</small><i className="structure-overview-progress" aria-hidden="true"><b style={{ width: `${occupancy}%` }} /></i></div>
    </section>
    <TableSection toolbar={<><SearchBar value={search} onChange={setSearch} placeholder="Buscar imóvel, endereço ou ID" /><PortfolioFilter value={portfolioFilter} onChange={setPortfolioFilter} /><div className="property-toolbar-end">{hasFilters && <button type="button" className="property-clear-filters" onClick={clearFilters}><X aria-hidden="true" />Limpar filtros</button>}<div className="property-view-switch" role="group" aria-label="Forma de visualização"><button type="button" aria-pressed={view === "cards"} aria-controls="property-results" onClick={() => setView("cards")}><LayoutDashboard aria-hidden="true" />Cards</button><button type="button" aria-pressed={view === "table"} aria-controls="property-results" onClick={() => setView("table")}><ClipboardList aria-hidden="true" />Tabela</button></div></div></>} footer={<><span>{rows.length} de {properties.length} imóveis</span><span>Imagens ilustrativas</span></>}>
      <div id="property-results">
      {rows.length > 0 ? view === "cards" ? <div className="property-card-grid" aria-label="Imóveis cadastrados">{rows.map((property) => {
        const propertyUnits = units.filter((unit) => unit.property === property.name && unit.portfolio === property.portfolio);
        const propertyOccupied = propertyUnits.filter((unit) => unit.occupied).length;
        const propertyAvailable = propertyUnits.length - propertyOccupied;
        const propertyOccupancy = propertyUnits.length ? Math.round((propertyOccupied / propertyUnits.length) * 100) : 0;

        return <button type="button" className="property-card" key={property.id} onClick={() => onOpen(property)} aria-label={`Abrir detalhes de ${property.name}. ${propertyUnits.length ? `Ocupação de ${propertyOccupancy}%` : "Sem unidades cadastradas"}`}>
          <span className="property-card-media">
            <img src={propertyCoverImages[property.id] ?? fallbackPropertyCover} alt={`Fachada ilustrativa de ${property.name}`} width="640" height="400" loading="lazy" />
            <span className="property-card-id">{property.id}</span>
            <span className={`property-card-availability ${!propertyUnits.length ? "property-card-no-units" : propertyAvailable === 0 ? "property-card-full" : ""}`}>{!propertyUnits.length ? "Sem unidades" : propertyAvailable === 0 ? "Ocupação total" : `${propertyAvailable} ${propertyAvailable === 1 ? "disponível" : "disponíveis"}`}</span>
          </span>
          <span className="property-card-body">
            <strong>{property.name}</strong>
            <MissingDataBadge entidade="imoveis" id={property.databaseId} />
            <span className="property-card-address"><i aria-hidden="true" />{property.address}</span>
            <span className="property-card-meta">
              <b>{property.portfolio}</b>
              <span>{propertyUnits.length} {propertyUnits.length === 1 ? "unidade" : "unidades"}</span>
            </span>
            <span className="property-card-occupancy">
              <span><strong>{propertyUnits.length ? `${propertyOccupancy}% de ocupação` : "Ocupação não calculada"}</strong><small>{propertyUnits.length ? `${propertyOccupied} de ${propertyUnits.length} ${propertyUnits.length === 1 ? "unidade ocupada" : "unidades ocupadas"}` : "Cadastre as unidades do imóvel"}</small></span>
              <i aria-hidden="true"><b style={{ width: `${propertyOccupancy}%` }} /></i>
            </span>
            <span className="property-card-link">Ver detalhes <ArrowRight aria-hidden="true" /></span>
          </span>
        </button>;
      })}</div> : <table className="compact-table properties-table">
        <caption className="sr-only">Imóveis cadastrados: endereço, carteira, unidades vinculadas e ocupação</caption>
        <thead><tr><th scope="col">Imóvel</th><th scope="col">Endereço</th><th scope="col">Carteira</th><th scope="col">Unidades</th><th scope="col">Ocupação</th><th scope="col">Ações</th></tr></thead>
        <tbody>{rows.map((property) => {
          const propertyUnits = units.filter((unit) => unit.property === property.name && unit.portfolio === property.portfolio);
          const propertyOccupied = propertyUnits.filter((unit) => unit.occupied).length;
          const propertyOccupancy = propertyUnits.length ? Math.round((propertyOccupied / propertyUnits.length) * 100) : 0;
          return <tr key={property.id}>
            <td className="properties-table-name"><strong>{property.name}</strong><small>{property.id}</small><MissingDataBadge entidade="imoveis" id={property.databaseId} /></td>
            <td>{property.address}</td>
            <td>{property.portfolio}</td>
            <td>{propertyUnits.length}</td>
            <td className="properties-table-occupancy">{propertyUnits.length ? `${propertyOccupancy}%` : "—"}</td>
            <td><button type="button" className="row-action" onClick={() => onOpen(property)} aria-label={`Ver detalhes de ${property.name}`}>Ver detalhes</button></td>
          </tr>;
        })}</tbody>
      </table> : <EmptyState filtered={Boolean(search.trim() || portfolioFilter !== "Todas as carteiras")} entity="imóvel" mark="IM" tone="property" eyebrow="Ativo imobiliário" title="Dê forma visual ao patrimônio" description="Cadastre o primeiro empreendimento para organizar localização, imagens, documentos e unidades vinculadas." action="Novo imóvel" onAction={onNew} onClear={() => { setSearch(""); setPortfolioFilter("Todas as carteiras"); }} />}
      </div>
    </TableSection>
  </div>;
}

function UnitsPage({ units, properties, search, setSearch, portfolioFilter, setPortfolioFilter, onNew, onOpen, onEdit }: { units: Unit[]; properties: Property[]; search: string; setSearch: (value: string) => void; portfolioFilter: string; setPortfolioFilter: (value: string) => void; onNew: () => void; onOpen: (unit: Unit) => void; onEdit: (unit: Unit) => void }) {
  const [availabilityFilter, setAvailabilityFilter] = useState("Todas");
  const [view, setView] = useState<"cards" | "table">("cards");
  const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const query = normalizeSearch(search);
  const hasFilters = Boolean(query || portfolioFilter !== "Todas as carteiras" || availabilityFilter !== "Todas");
  const clearFilters = () => { setSearch(""); setPortfolioFilter("Todas as carteiras"); setAvailabilityFilter("Todas"); };
  const rows = useIncompleteFirst("unidades", units.filter((unit) => normalizeSearch(`${unit.name} ${unit.property} ${unit.id} ${unit.portfolio} ${unit.code ?? ""}`).includes(query) && (portfolioFilter === "Todas as carteiras" || unit.portfolio === portfolioFilter) && (availabilityFilter === "Todas" || (availabilityFilter === "Ocupadas" ? unit.occupied : !unit.occupied))));
  const occupiedUnits = rows.filter((unit) => unit.occupied).length;
  const availableUnits = rows.length - occupiedUnits;
  const occupancy = rows.length ? Math.round((occupiedUnits / rows.length) * 100) : 0;
  const totalArea = rows.reduce((total, unit) => total + unit.area, 0);
  const visibleProperties = new Set(rows.map((unit) => JSON.stringify([unit.portfolio, unit.property]))).size;

  return <div className="units-page"><PageHeading eyebrow="Estrutura locável" title="Unidades" description="Consulte os espaços disponíveis, suas áreas e os vínculos com cada imóvel." action="Nova unidade" onAction={onNew} />
    <section className="unit-overview" aria-label="Resumo das unidades exibidas">
      <div className="unit-overview-intro"><span>{hasFilters ? "Resultado dos filtros" : "Mapa de disponibilidade"}</span><strong><em>{rows.length}</em> {rows.length === 1 ? "unidade" : "unidades"}</strong><small>Em {visibleProperties} {visibleProperties === 1 ? "imóvel" : "imóveis"}</small><div className="structure-overview-spark" aria-hidden="true"><i /><i /><i /></div></div>
      <div><i className="structure-overview-icon" aria-hidden="true"><LayoutDashboard /></i><span>Área privativa</span><strong className="unit-overview-area"><b>{decimal.format(totalArea)}</b> <em>m²</em></strong><small>soma das unidades</small></div>
      <div className="unit-overview-available"><i className="structure-overview-icon" aria-hidden="true"><DoorOpen /></i><span>Disponíveis</span><strong>{availableUnits}</strong><small>unidades livres</small></div>
      <div className="unit-overview-occupancy"><i className="structure-overview-icon" aria-hidden="true"><Landmark /></i><span>Ocupação</span><strong>{rows.length ? `${occupancy}%` : "—"}</strong><small>{rows.length ? `${occupiedUnits} ${occupiedUnits === 1 ? "ocupada" : "ocupadas"}` : "sem unidades"}</small><i className="structure-overview-progress" aria-hidden="true"><b style={{ width: `${occupancy}%` }} /></i></div>
    </section>
    <TableSection toolbar={<><SearchBar value={search} onChange={setSearch} placeholder="Buscar unidade, imóvel ou ID" /><PortfolioFilter value={portfolioFilter} onChange={setPortfolioFilter} /><label className="unit-availability-filter"><span className="sr-only">Filtrar por situação</span><select value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value)}><option value="Todas">Todas as situações</option><option>Disponíveis</option><option>Ocupadas</option></select></label><div className="unit-toolbar-end">{hasFilters && <button type="button" className="unit-clear-filters" onClick={clearFilters}><X aria-hidden="true" />Limpar filtros</button>}<div className="unit-view-switch" role="group" aria-label="Forma de visualização"><button type="button" aria-pressed={view === "cards"} aria-controls="unit-results" onClick={() => setView("cards")}><LayoutDashboard aria-hidden="true" />Cards</button><button type="button" aria-pressed={view === "table"} aria-controls="unit-results" onClick={() => setView("table")}><ClipboardList aria-hidden="true" />Tabela</button></div></div></>} footer={<><span>{rows.length} de {units.length} unidades</span><span>Imagens ilustrativas dos imóveis</span></>}>
      <div id="unit-results">
      {rows.length > 0 ? view === "cards" ? <div className="unit-card-grid" aria-label="Unidades cadastradas">{rows.map((unit) => {
        const property = properties.find((record) => record.name === unit.property && record.portfolio === unit.portfolio);
        const propertyImage = property ? propertyCoverImages[property.id] : undefined;

        return <article className={`unit-card ${unit.occupied ? "unit-card-occupied" : "unit-card-available"}`} key={unit.id}>
          <button type="button" className="unit-card-open" onClick={() => onOpen(unit)} aria-label={`Abrir detalhes de ${unit.name} em ${unit.property}, ${unit.occupied ? "ocupada" : "disponível"}`}>
            <span className="unit-card-media">
              <img src={propertyImage ?? fallbackPropertyCover} alt="" width="520" height="260" loading="lazy" />
              <span className="unit-card-id">{unit.id}</span>
              <span className={`unit-status ${unit.occupied ? "occupied" : "available"}`}>{unit.occupied ? "Ocupada" : "Disponível"}</span>
            </span>
            <span className="unit-card-body">
              <span className="unit-card-property">{unit.property}</span>
              <strong>{unit.name}</strong>
              <MissingDataBadge entidade="unidades" id={unit.databaseId} />
              <span className="unit-card-metrics">
                <span><small>Área privativa</small><b>{decimal.format(unit.area)} m²</b></span>
                <span><small>Carteira</small><b>{unit.portfolio}</b></span>
              </span>
            </span>
          </button>
          <footer><button type="button" className="unit-card-detail" onClick={() => onOpen(unit)} aria-label={`Ver detalhes de ${unit.name} em ${unit.property}`}>Ver detalhes <ArrowRight aria-hidden="true" /></button><button type="button" className="unit-card-edit" onClick={() => onEdit(unit)} aria-label={`Editar ${unit.name} em ${unit.property}`}><PencilLine aria-hidden="true" />Editar</button></footer>
        </article>;
      })}</div> : <table className="compact-table units-table">
        <caption className="sr-only">Unidades cadastradas: imóvel, carteira, área privativa e situação</caption>
        <thead><tr><th scope="col">Unidade</th><th scope="col">Imóvel</th><th scope="col">Carteira</th><th scope="col">Área privativa</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>{rows.map((unit) => <tr key={unit.id}>
          <td className="units-table-name"><strong>{unit.name}</strong><small>{unit.id}</small><MissingDataBadge entidade="unidades" id={unit.databaseId} /></td>
          <td>{unit.property}</td>
          <td>{unit.portfolio}</td>
          <td className="units-table-area">{decimal.format(unit.area)} m²</td>
          <td><span className={`unit-status ${unit.occupied ? "occupied" : "available"}`}>{unit.occupied ? "Ocupada" : "Disponível"}</span></td>
          <td><div className="units-table-actions"><button type="button" className="row-action" onClick={() => onOpen(unit)} aria-label={`Ver detalhes de ${unit.name} em ${unit.property}`}>Ver detalhes</button><button type="button" className="row-action row-action-quiet" onClick={() => onEdit(unit)} aria-label={`Editar ${unit.name} em ${unit.property}`}>Editar</button></div></td>
        </tr>)}</tbody>
      </table> : <EmptyState filtered={hasFilters} entity="unidade" mark="UN" tone="unit" eyebrow="Mapa de disponibilidade" title="Mapeie os espaços locáveis" description="Adicione unidades para visualizar metragem, ocupação e disponibilidade dentro de cada empreendimento." action="Nova unidade" onAction={onNew} onClear={clearFilters} />}
      </div>
    </TableSection>
  </div>;
}

function TenantsPage({ tenants, agencies, contracts, charges, search, setSearch, onNew, onNewAgency, onOpen, onEdit }: { tenants: Tenant[]; agencies: RealEstateAgency[]; contracts: Contract[]; charges: Charge[]; search: string; setSearch: (value: string) => void; onNew: () => void; onNewAgency: () => void; onOpen: (tenant: Tenant) => void; onEdit: (tenant: Tenant) => void }) {
  const [relationshipFilter, setRelationshipFilter] = useState("Todos");
  const [agencyFilter, setAgencyFilter] = useState("Todas as imobiliárias");
  const [agencyExpanded, setAgencyExpanded] = useState(false);
  const [view, setView] = useState<"cards" | "table">("cards");
  const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const query = normalizeSearch(search);
  const documentQuery = /^[\d.\/\-\s]+$/.test(query) ? documentDigits(query) : "";
  const hasFilters = Boolean(query || relationshipFilter !== "Todos" || agencyFilter !== "Todas as imobiliárias");
  const clearFilters = () => { setSearch(""); setRelationshipFilter("Todos"); setAgencyFilter("Todas as imobiliárias"); };
  const activeTenantNames = new Set(contracts.map((contract) => contract.tenant));
  const activeTenants = tenants.filter((tenant) => activeTenantNames.has(tenant.name));
  const unlinkedTenants = tenants.filter((tenant) => !activeTenantNames.has(tenant.name));
  const tenantsWithoutAgency = tenants.filter((tenant) => !tenant.responsibleAgencyId);
  const monthlyRevenue = contracts.reduce((total, contract) => total + contract.rent, 0);
  const rows = useIncompleteFirst("locatarios", tenants.filter((tenant) => {
    const agency = agencies.find((record) => record.id === tenant.responsibleAgencyId);
    const matchesSearch = normalizeSearch(`${tenant.name} ${tenant.tradeName ?? ""} ${tenant.document} ${tenant.id} ${agency?.name ?? ""} ${agency?.tradeName ?? ""}`).includes(query) || Boolean(documentQuery && documentDigits(tenant.document).includes(documentQuery));
    const hasContract = activeTenantNames.has(tenant.name);
    const matchesRelationship = relationshipFilter === "Todos" || (relationshipFilter === "Com contrato" ? hasContract : !hasContract);
    const matchesAgency = agencyFilter === "Todas as imobiliárias" || (agencyFilter === "Sem imobiliária" ? !tenant.responsibleAgencyId : tenant.responsibleAgencyId === agencyFilter);
    return matchesSearch && matchesRelationship && matchesAgency;
  }));
  const toggleRelationship = (filter: "Com contrato" | "Sem contrato") => setRelationshipFilter(relationshipFilter === filter ? "Todos" : filter);

  return <div className="tenants-page"><PageHeading eyebrow="Relacionamentos de locação" title="Locatários" description="Acompanhe vínculos, ocupação e situação financeira de cada relacionamento." action="Novo locatário" onAction={onNew} />
    <section className="tenant-overview" aria-label="Resumo dos locatários">
      <div className="tenant-overview-intro"><span>Base completa</span><strong><em>{tenants.length}</em> {tenants.length === 1 ? "locatário" : "locatários"}</strong><small>total cadastrado</small><div className="structure-overview-spark" aria-hidden="true"><i /><i /><i /></div></div>
      <div className="tenant-overview-revenue"><i className="structure-overview-icon" aria-hidden="true"><BadgeDollarSign /></i><span>Aluguel contratado / mês</span><strong>{brl.format(monthlyRevenue)}</strong><small>todos os contratos ativos</small></div>
      <button type="button" className="tenant-overview-active" aria-pressed={relationshipFilter === "Com contrato"} onClick={() => toggleRelationship("Com contrato")}><span className="structure-overview-icon" aria-hidden="true"><CircleCheck /></span><span>Com contrato</span><strong>{activeTenants.length}</strong><small>{relationshipFilter === "Com contrato" ? "Filtro aplicado" : "Filtrar locatários"}</small></button>
      <button type="button" className="tenant-overview-unlinked" aria-pressed={relationshipFilter === "Sem contrato"} onClick={() => toggleRelationship("Sem contrato")}><span className="structure-overview-icon" aria-hidden="true"><Plus /></span><span>Sem contrato</span><strong>{unlinkedTenants.length}</strong><small>{relationshipFilter === "Sem contrato" ? "Filtro aplicado" : "Filtrar locatários"}</small></button>
    </section>
    <section className={`tenant-agency-hub ${tenantsWithoutAgency.length > 0 ? "tenant-agency-hub-alert" : ""}`} aria-labelledby="tenant-agency-title">
      <header><span className="tenant-agency-hub-icon" aria-hidden="true"><Building2 /></span><div><h2 id="tenant-agency-title">Imobiliárias responsáveis</h2><span>{agencies.length} {agencies.length === 1 ? "cadastrada" : "cadastradas"}{tenantsWithoutAgency.length > 0 ? ` · ${tenantsWithoutAgency.length} ${tenantsWithoutAgency.length === 1 ? "locatário sem responsável" : "locatários sem responsável"}` : " · todos os locatários vinculados"}</span></div><div className="tenant-agency-actions"><button type="button" className="secondary-button" aria-expanded={agencyExpanded} aria-controls="tenant-agency-list tenant-agency-summary" onClick={() => setAgencyExpanded(!agencyExpanded)}>{agencyExpanded ? "Recolher rede" : "Ver imobiliárias"}</button><button type="button" className="secondary-button button-with-icon" onClick={onNewAgency}><Plus aria-hidden="true" />Nova imobiliária</button></div></header>
      <div className="tenant-agency-grid" id="tenant-agency-list" hidden={!agencyExpanded}>{agencies.map((agency) => {
        const linkedTenants = tenants.filter((tenant) => tenant.responsibleAgencyId === agency.id);
        const selected = agencyFilter === agency.id;
        return <button type="button" className="tenant-agency-card" aria-pressed={selected} onClick={() => setAgencyFilter(selected ? "Todas as imobiliárias" : agency.id)} key={agency.id}><span className="tenant-agency-monogram" aria-hidden="true">{tenantInitials(agency.tradeName || agency.name)}</span><span className="tenant-agency-copy"><small>{agency.id} · {agency.creci}</small><strong>{agency.tradeName || agency.name}</strong><span>{agency.contactName} · {agency.phone || agency.email}</span></span><span className="tenant-agency-count"><strong>{linkedTenants.length}</strong><small>{linkedTenants.length === 1 ? "locatário" : "locatários"}</small></span></button>;
      })}</div>
      <footer id="tenant-agency-summary" hidden={!agencyExpanded}><span><CircleCheck aria-hidden="true" />{tenants.length - tenantsWithoutAgency.length} de {tenants.length} locatários possuem imobiliária responsável</span>{tenantsWithoutAgency.length > 0 && <button type="button" onClick={() => setAgencyFilter(agencyFilter === "Sem imobiliária" ? "Todas as imobiliárias" : "Sem imobiliária")} aria-pressed={agencyFilter === "Sem imobiliária"}><TriangleAlert aria-hidden="true" />{tenantsWithoutAgency.length} sem responsável</button>}</footer>
    </section>
    <TableSection toolbar={<><SearchBar value={search} onChange={setSearch} placeholder="Buscar nome, CPF/CNPJ ou ID" /><FilterSelect label="Filtrar por vínculo" value={relationshipFilter} onChange={setRelationshipFilter} active={relationshipFilter !== "Todos"}><option value="Todos">Todos os vínculos</option><option>Com contrato</option><option>Sem contrato</option></FilterSelect><FilterSelect label="Filtrar por imobiliária" value={agencyFilter} onChange={setAgencyFilter} active={agencyFilter !== "Todas as imobiliárias"}><option>Todas as imobiliárias</option>{agencies.map((agency) => <option value={agency.id} key={agency.id}>{agency.tradeName || agency.name}</option>)}<option>Sem imobiliária</option></FilterSelect><div className="tenant-toolbar-end">{hasFilters && <button type="button" className="tenant-clear-filters" onClick={clearFilters}><X aria-hidden="true" />Limpar filtros</button>}<div className="tenant-view-switch" role="group" aria-label="Forma de visualização"><button type="button" aria-pressed={view === "cards"} aria-controls="tenant-results" onClick={() => setView("cards")}><LayoutDashboard aria-hidden="true" />Cards</button><button type="button" aria-pressed={view === "table"} aria-controls="tenant-results" onClick={() => setView("table")}><ClipboardList aria-hidden="true" />Tabela</button></div></div></>} footer={<><span>{rows.length} de {tenants.length} locatários</span><span>{hasFilters ? "Resultados filtrados" : "Base completa"}</span></>}>
      <div id="tenant-results">
      {rows.length > 0 ? view === "cards" ? <div className="tenant-card-grid" aria-label="Locatários cadastrados">{rows.map((tenant) => {
        const tenantContracts = contracts.filter((contract) => contract.tenant === tenant.name);
        const tenantCharges = charges.filter((charge) => charge.tenant === tenant.name);
        const attentionCharges = tenantCharges.filter((charge) => charge.status === "Vencida" || charge.status === "Parcial");
        const openBalance = tenantCharges.filter((charge) => charge.status !== "Recebida").reduce((total, charge) => total + chargeBalance(charge), 0);
        const tenantRevenue = tenantContracts.reduce((total, contract) => total + contract.rent, 0);
        const mainContract = tenantContracts[0];
        const relationshipStatus = attentionCharges.length ? "Pendências" : !mainContract ? "Sem contrato" : "Ativo";
        const relationshipClass = attentionCharges.length ? "attention" : !mainContract ? "unlinked" : "active";
        const responsibleAgency = agencies.find((agency) => agency.id === tenant.responsibleAgencyId);

        return <article className={`tenant-card tenant-card-${relationshipClass}`} key={tenant.id}>
          <button type="button" className="tenant-card-open" onClick={() => onOpen(tenant)} aria-label={`Abrir detalhes de ${tenant.name}`}>
            <span className="tenant-card-head"><span className="tenant-card-avatar" aria-hidden="true">{tenantInitials(tenant.name)}</span><span className="tenant-card-identity"><span><b>{tenant.type === "PJ" ? "Pessoa jurídica" : "Pessoa física"}</b><small>{tenant.id}</small></span><strong>{tenant.name}</strong><small>{tenant.document}</small><MissingDataBadge entidade="locatarios" id={tenant.databaseId} /></span><span className={`tenant-relationship-badge tenant-relationship-${relationshipClass}`}><i aria-hidden="true" />{relationshipStatus}</span></span>
            <span className={`tenant-card-agency ${responsibleAgency ? "" : "tenant-card-agency-missing"}`}><span aria-hidden="true"><Building2 /></span><span><small>Imobiliária responsável</small><strong>{responsibleAgency ? responsibleAgency.tradeName || responsibleAgency.name : "Não definida"}</strong></span>{responsibleAgency && <b>{responsibleAgency.creci}</b>}</span>
            {mainContract ? <>
              <span className="tenant-card-contract"><span><small>{tenantContracts.length > 1 ? `1 de ${tenantContracts.length} contratos` : "Contrato vigente"}</small><strong>{mainContract.id}</strong></span><span><small>Empreendimento</small><strong>{mainContract.property}</strong></span><span><small>{mainContract.units.length === 1 ? "Unidade" : "Unidades"}</small><strong>{mainContract.units.join(" · ")}</strong></span></span>
            </> : <span className="tenant-card-empty-link"><i aria-hidden="true"><Plus /></i><span><strong>Sem contrato ativo</strong><small>Cadastro pronto para um novo vínculo de locação.</small></span></span>}
            {(mainContract || tenantCharges.length > 0) && <span className="tenant-card-financial"><span><small>Aluguel contratado / mês</small><strong>{brl.format(tenantRevenue)}</strong></span><span><small>Saldo em aberto</small><strong className={attentionCharges.length ? "tenant-value-attention" : ""}>{brl.format(openBalance)}</strong></span><span><small>Cobranças</small><strong>{tenantCharges.length}</strong></span></span>}
          </button>
          <footer><span>{mainContract ? `${tenantContracts.length} ${tenantContracts.length === 1 ? "contrato ativo" : "contratos ativos"}` : "Sem contrato ativo"}</span><button type="button" className="tenant-card-edit" aria-label={`Editar cadastro de ${tenant.name}`} onClick={() => onEdit(tenant)}>Editar cadastro</button></footer>
        </article>;
      })}</div> : <table className="compact-table tenants-table">
        <caption className="sr-only">Locatários: tipo, imobiliária responsável, contrato, saldo em aberto e situação</caption>
        <thead><tr><th scope="col">Locatário</th><th scope="col">Tipo</th><th scope="col">Imobiliária</th><th scope="col">Contrato</th><th scope="col">Saldo em aberto</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>{rows.map((tenant) => {
          const tenantContracts = contracts.filter((contract) => contract.tenant === tenant.name);
          const tenantCharges = charges.filter((charge) => charge.tenant === tenant.name);
          const attentionCharges = tenantCharges.filter((charge) => charge.status === "Vencida" || charge.status === "Parcial");
          const openBalance = tenantCharges.filter((charge) => charge.status !== "Recebida").reduce((total, charge) => total + chargeBalance(charge), 0);
          const mainContract = tenantContracts[0];
          const responsibleAgency = agencies.find((agency) => agency.id === tenant.responsibleAgencyId);
          const relationshipStatus = attentionCharges.length ? "Pendências" : !mainContract ? "Sem contrato" : "Ativo";
          const relationshipClass = attentionCharges.length ? "attention" : !mainContract ? "unlinked" : "active";
          return <tr key={tenant.id}>
            <td className="tenants-table-name"><strong>{tenant.name}</strong><small>{tenant.id} · {tenant.document}</small><MissingDataBadge entidade="locatarios" id={tenant.databaseId} /></td>
            <td>{tenant.type === "PJ" ? "Pessoa jurídica" : "Pessoa física"}</td>
            <td>{responsibleAgency ? responsibleAgency.tradeName || responsibleAgency.name : "—"}</td>
            <td>{mainContract ? `${mainContract.id} · ${mainContract.property}` : "Sem contrato"}</td>
            <td className={`tenants-table-balance ${attentionCharges.length ? "tenant-value-attention" : ""}`}>{brl.format(openBalance)}</td>
            <td><span className={`tenant-relationship-badge tenant-relationship-${relationshipClass}`}><i aria-hidden="true" />{relationshipStatus}</span></td>
            <td><div className="tenants-table-actions"><button type="button" className="row-action" onClick={() => onOpen(tenant)} aria-label={`Ver detalhes de ${tenant.name}`}>Ver detalhes</button><button type="button" className="row-action row-action-quiet" onClick={() => onEdit(tenant)} aria-label={`Editar cadastro de ${tenant.name}`}>Editar</button></div></td>
          </tr>;
        })}</tbody>
      </table> : <EmptyState filtered={hasFilters} entity="locatário" mark="LO" tone="tenant" eyebrow="Base de relacionamentos" title="Cadastre o primeiro locatário" description="Construa uma base pronta para conectar pessoas e empresas aos contratos e à operação financeira." action="Novo locatário" onAction={onNew} onClear={clearFilters} />}
      </div>
    </TableSection>
  </div>;
}

function AgencyModal({ agencies, onClose, onSave }: { agencies: RealEstateAgency[]; onClose: () => void; onSave: (agency: Omit<RealEstateAgency, "id" | "databaseId">) => void | Promise<void> }) {
  const [document, setDocument] = useState("");
  const [documentError, setDocumentError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const closeModal = () => { if (!saving) onClose(); };
  const { onFormChange, requestClose, discardDialog } = useDiscardGuard(closeModal, "Os dados desta imobiliária não serão salvos.");
  const validateDocument = (value: string) => {
    if (documentDigits(value).length !== 14) return "Informe um CNPJ completo.";
    if (!hasValidCnpj(value)) return "CNPJ inválido. Confira os dígitos.";
    return agencies.some((agency) => documentDigits(agency.document) === documentDigits(value)) ? "CNPJ já cadastrado para outra imobiliária." : "";
  };
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const nextDocumentError = validateDocument(document);
    if (nextDocumentError) {
      setDocumentError(nextDocumentError);
      const documentField = event.currentTarget.elements.namedItem("agencyDocument");
      if (documentField instanceof HTMLElement) documentField.focus();
      return;
    }
    if (!String(data.get("agencyPhone") ?? "").trim() && !String(data.get("agencyEmail") ?? "").trim()) {
      setFormError("Informe ao menos um canal de contato da imobiliária.");
      return;
    }
    const invalidField = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")).find((field) => !field.checkValidity());
    if (invalidField) {
      setFormError("Revise os campos obrigatórios antes de salvar.");
      invalidField.focus();
      return;
    }
    setFormError("");
    setSaving(true);
    window.setTimeout(async () => {
      try {
        await onSave({ name: String(data.get("agencyName") ?? "").trim(), tradeName: String(data.get("agencyTradeName") ?? "").trim(), document, creci: String(data.get("agencyCreci") ?? "").trim(), contactName: String(data.get("agencyContactName") ?? "").trim(), phone: String(data.get("agencyPhone") ?? "").trim(), email: String(data.get("agencyEmail") ?? "").trim(), notes: String(data.get("agencyNotes") ?? "").trim() });
      } catch (error) {
        setSaving(false);
        setFormError(error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente.");
      }
    }, 450);
  };

  return <div className="modal-layer" role="dialog" aria-modal="true" aria-label="Nova imobiliária"><button type="button" className="drawer-backdrop" onClick={requestClose} aria-label="Fechar formulário" /><form className="receipt-modal entity-modal agency-modal" noValidate onSubmit={handleSubmit} onInputCapture={() => formError && setFormError("")} onChange={onFormChange}><header className="entity-form-hero"><span className="entity-form-mark" aria-hidden="true">IM</span><div><p>Rede de administração</p><h2>Nova imobiliária</h2><span>Cadastre a empresa que será responsável pelo relacionamento com locatários.</span></div><b>Novo cadastro</b><button type="button" className="close-button" onClick={requestClose} aria-label="Fechar formulário"><X aria-hidden="true" /></button></header><div className="entity-modal-body"><InlineFieldError message={formError} /><div className="form-grid entity-grid">
    <EntityFormSection index="01" title="Identificação da imobiliária" description="Use os dados jurídicos e comerciais que identificam a empresa."><label className="full-field">Razão social<input name="agencyName" placeholder="Ex.: Nexo Administração de Imóveis Ltda." required /></label><label>Nome fantasia<input name="agencyTradeName" placeholder="Ex.: Nexo Imóveis" /></label><label>CNPJ<input name="agencyDocument" inputMode="numeric" maxLength={18} value={document} onChange={(event) => { setDocument(maskTenantDocument(event.target.value, "PJ")); setDocumentError(""); }} onBlur={() => document && setDocumentError(validateDocument(document))} aria-invalid={documentError ? "true" : undefined} required /><small className={documentError ? "field-error" : "field-help"}>{documentError || "O CNPJ será validado contra duplicidades."}</small></label><label>Registro CRECI<input name="agencyCreci" placeholder="Ex.: CRECI-MG 12.345-J" required /></label></EntityFormSection>
    <EntityFormSection index="02" title="Contato responsável" description="Defina quem receberá as comunicações operacionais."><label className="full-field">Responsável na imobiliária<input name="agencyContactName" placeholder="Nome do contato principal" required /></label><label>Telefone / WhatsApp<input name="agencyPhone" type="tel" placeholder="(31) 99999-9999" /></label><label>E-mail<input name="agencyEmail" type="email" placeholder="atendimento@imobiliaria.com.br" /></label></EntityFormSection>
    <EntityFormSection index="03" title="Observações" description="Registre orientações úteis para a rotina de administração."><label className="full-field">Observações internas<textarea name="agencyNotes" rows={3} placeholder="Carteiras atendidas, horários ou instruções de contato" /></label></EntityFormSection>
  </div></div><footer className="entity-form-footer"><div><span aria-hidden="true"><Check /></span><p><strong>Cadastro independente</strong><small>A imobiliária ficará disponível no cadastro dos locatários.</small></p></div><button type="button" className="secondary-button" onClick={requestClose} disabled={saving}>Cancelar</button><button type="submit" className="primary-button button-with-icon" disabled={saving} aria-busy={saving}><Check aria-hidden="true" />{saving ? "Salvando…" : "Salvar imobiliária"}</button></footer></form>
    {discardDialog}
  </div>;
}

function ContractsPage({ contracts: contractOptions, charges, search, setSearch, portfolioFilter, setPortfolioFilter, onNew, onOpen }: { contracts: Contract[]; charges: Charge[]; search: string; setSearch: (value: string) => void; portfolioFilter: string; setPortfolioFilter: (value: string) => void; onNew: () => void; onOpen: (contract: Contract) => void }) {
  const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const query = normalizeSearch(search);
  const hasFilters = Boolean(query || portfolioFilter !== "Todas as carteiras");
  const clearFilters = () => { setSearch(""); setPortfolioFilter("Todas as carteiras"); };
  const rows = useIncompleteFirst("contratos", contractOptions.filter((contract) => normalizeSearch(`${contract.id} ${contract.property} ${contract.tenant} ${contract.portfolio} ${contract.units.join(" ")}`).includes(query) && (portfolioFilter === "Todas as carteiras" || contract.portfolio === portfolioFilter)));
  const monthlyRevenue = rows.reduce((total, contract) => total + contract.rent, 0);
  const linkedUnits = rows.reduce((total, contract) => total + contract.units.length, 0);
  const visibleContractIds = new Set(rows.map((contract) => contract.id));
  const generatedCharges = charges.filter((charge) => visibleContractIds.has(charge.contract)).length;
  const [view, setView] = useState<"cards" | "table">("cards");

  return <div className="contracts-page"><PageHeading eyebrow="Locações" title="Contratos" description="Consulte vigências, unidades locadas e condições de cada contrato." action="Novo contrato" onAction={onNew} />
    <section className="contract-overview" aria-label="Resumo dos contratos exibidos">
      <div className="contract-overview-intro"><span>{hasFilters ? "Resultado dos filtros" : "Carteira contratual"}</span><strong><em>{rows.length}</em> {rows.length === 1 ? "contrato" : "contratos"}</strong><small>{hasFilters ? "nesta seleção" : "nesta base"}</small><span className="structure-overview-spark" aria-hidden="true"><i /><i /><i /></span></div>
      <div className="contract-overview-rent"><span>Aluguel contratado / mês</span><strong>{brl.format(monthlyRevenue)}</strong><small>sem encargos adicionais</small><span className="structure-overview-icon" aria-hidden="true"><BadgeDollarSign /></span></div>
      <div><span>Unidades</span><strong>{linkedUnits}</strong><small>vinculadas aos contratos</small><span className="structure-overview-icon" aria-hidden="true"><DoorOpen /></span></div>
      <div className="contract-overview-billing"><span>Cobranças</span><strong>{generatedCharges}</strong><small>lançamentos cadastrados</small><span className="structure-overview-icon" aria-hidden="true"><WalletCards /></span></div>
    </section>
    <TableSection toolbar={<><SearchBar value={search} onChange={setSearch} placeholder="Buscar contrato, imóvel ou locatário" /><PortfolioFilter value={portfolioFilter} onChange={setPortfolioFilter} /><div className="contract-toolbar-end">{hasFilters && <button type="button" className="contract-clear-filters" onClick={clearFilters}><X aria-hidden="true" />Limpar filtros</button>}<div className="contract-view-switch" role="group" aria-label="Forma de visualização"><button type="button" aria-pressed={view === "cards"} aria-controls="contract-results" onClick={() => setView("cards")}><LayoutDashboard aria-hidden="true" />Cards</button><button type="button" aria-pressed={view === "table"} aria-controls="contract-results" onClick={() => setView("table")}><ClipboardList aria-hidden="true" />Tabela</button></div></div></>} footer={<><span>{rows.length} de {contractOptions.length} contratos</span><span>{hasFilters ? "Resultados filtrados" : "Base completa"}</span></>}>
      <div id="contract-results">
      {rows.length > 0 ? view === "cards" ? <div className="contract-card-grid" aria-label="Contratos ativos">{rows.map((contract) => {
        const term = contractTermInfo(contract.period);
        const contractCharges = charges.filter((charge) => charge.contract === contract.id).length;

        return <button type="button" className="contract-card" key={contract.id} onClick={() => onOpen(contract)} aria-label={`Abrir ${contract.id}, contrato de ${contract.tenant}`}>
          <span className="contract-card-accent" aria-hidden="true" />
          <span className="contract-card-head"><span><b>{contract.id}</b><small>{contract.portfolio}</small></span><span className={`contract-active-badge contract-badge-${term.tone}`}>{contractTermBadgeLabel(term)}</span></span>
          <span className="contract-card-tenant"><small>Locatário</small><strong>{contract.tenant}</strong><span>{contract.property}</span><MissingDataBadge entidade="contratos" id={contract.databaseId} /></span>
          <span className="contract-card-units"><small>{contract.units.length} {contract.units.length === 1 ? "unidade vinculada" : "unidades vinculadas"}</small><span>{contract.units.map((unit) => <b key={unit}>{unit}</b>)}</span></span>
          <span className="contract-card-value"><span><small>Aluguel base / mês</small><strong>{brl.format(contract.rent)}</strong></span><span><small>Vencimento</small><strong>Dia {contract.due}</strong></span></span>
          <span className="contract-card-period"><span className="contract-card-period-start"><small>Desde</small><b>{term.startLabel || "Não informado"}</b></span><span className={`contract-card-period-end contract-term-${term.tone}`}><small>Vigência até</small><b>{term.endLabel}</b></span></span>
          <span className="contract-card-billing">{contractCharges} {contractCharges === 1 ? "cobrança vinculada" : "cobranças vinculadas"} · {contract.adjustmentIndex === "Sem reajuste" ? "Sem reajuste" : `Reajuste: ${contract.adjustment}`}</span>
          <span className="contract-card-footer"><span>Ver detalhes</span><ArrowRight aria-hidden="true" /></span>
        </button>;
      })}</div> : <table className="compact-table contracts-table">
        <caption className="sr-only">Contratos: locatário, imóvel, unidades vinculadas, aluguel e vigência</caption>
        <thead><tr><th scope="col">Contrato</th><th scope="col">Locatário</th><th scope="col">Unidades</th><th scope="col">Aluguel / mês</th><th scope="col">Vigência</th><th scope="col">Ações</th></tr></thead>
        <tbody>{rows.map((contract) => {
          const term = contractTermInfo(contract.period);
          return <tr key={contract.id}>
            <td className="contracts-table-id"><strong>{contract.id}</strong><small>{contract.portfolio}</small></td>
            <td className="contracts-table-tenant"><strong>{contract.tenant}</strong><small>{contract.property}</small></td>
            <td>{contract.units.length}</td>
            <td className="contracts-table-rent">{brl.format(contract.rent)}</td>
            <td className={`contracts-table-term contract-term-${term.tone}`}><strong>{term.endShort}</strong>{term.monthsLeft !== null && <small>{contractTermBadgeLabel(term)}</small>}</td>
            <td><button type="button" className="row-action" onClick={() => onOpen(contract)} aria-label={`Ver detalhes do contrato ${contract.id}`}>Ver detalhes</button></td>
          </tr>;
        })}</tbody>
      </table> : <EmptyState filtered={hasFilters} entity="contrato" mark="CT" tone="contract" eyebrow="Instrumento de locação" title="Conecte patrimônio e locatário" description="Crie o primeiro contrato para definir unidades, vigência, valores e a composição das futuras cobranças." action="Novo contrato" onAction={onNew} onClear={clearFilters} />}
      </div>
    </TableSection>
    <InfoNote text="Os itens e valores ficam previstos no contrato, enquanto cada competência continua sendo incluída manualmente em Cobranças." />
  </div>;
}

function InfoNote({ text }: { text: string }) { return <aside className="info-note"><span>i</span><p>{text}</p></aside>; }

function RegistryDetailDrawer({ detail, properties, units, contracts, charges, documents, categorizedDocuments, documentState, onClose, onEdit }: { detail: RegistryDetail; properties: Property[]; units: Unit[]; contracts: Contract[]; charges: Charge[]; documents: LocalDocument[]; categorizedDocuments?: CategorizedDocuments; documentState: "idle" | "loading" | "ready" | "error"; onClose: () => void; onEdit?: () => void }) {
  let eyebrow = "Detalhes do cadastro";
  const title = detail.record.name;
  let fields: Array<{ label: string; value: ReactNode }>;
  const propertyUnits = detail.kind === "property" ? units.filter((unit) => unit.property === detail.record.name && unit.portfolio === detail.record.portfolio) : [];
  const propertyOccupied = propertyUnits.filter((unit) => unit.occupied).length;
  const propertyAvailable = propertyUnits.length - propertyOccupied;
  const propertyOccupancy = propertyUnits.length ? Math.round((propertyOccupied / propertyUnits.length) * 100) : 0;
  const unitProperty = detail.kind === "unit" ? properties.find((property) => property.name === detail.record.property && property.portfolio === detail.record.portfolio) : undefined;
  const unitContract = detail.kind === "unit" ? contracts.find((contract) => contract.property === detail.record.property && contract.portfolio === detail.record.portfolio && contract.units.includes(detail.record.name)) : undefined;
  const tenantContracts = detail.kind === "tenant" ? contracts.filter((contract) => contract.tenant === detail.record.name) : [];
  const tenantCharges = detail.kind === "tenant" ? charges.filter((charge) => charge.tenant === detail.record.name) : [];
  const tenantMonthlyRevenue = tenantContracts.reduce((total, contract) => total + contract.rent, 0);
  const tenantLinkedUnits = tenantContracts.reduce((total, contract) => total + contract.units.length, 0);
  const tenantOpenCharges = tenantCharges.filter((charge) => charge.status !== "Recebida");
  const tenantOpenBalance = tenantOpenCharges.reduce((total, charge) => total + chargeBalance(charge), 0);
  const tenantAttentionCharges = tenantCharges.filter((charge) => charge.status === "Vencida" || charge.status === "Parcial");

  if (detail.kind === "property") {
    eyebrow = "Detalhes do imóvel";
    fields = [
      { label: "Tipo de imóvel", value: detail.record.propertyType || "Não informado" },
      { label: "Gestor responsável", value: detail.record.manager || "Não definido" },
      { label: "Inscrição municipal", value: detail.record.municipalRegistration || "Não informada" },
      { label: "Matrícula", value: detail.record.registryNumber || "Não informada" },
      { label: "Cartório", value: detail.record.registryOffice || "Não informado" },
      { label: "Observações", value: detail.record.notes || "Nenhuma observação" },
    ];
  } else if (detail.kind === "unit") {
    eyebrow = "Detalhes da unidade";
    fields = [
      { label: "Tipo", value: detail.record.unitType || "Não informado" },
      { label: "Código", value: detail.record.code || detail.record.name },
      { label: "Bloco / pavimento", value: [detail.record.block, detail.record.floor].filter(Boolean).join(" · ") || "Não informado" },
      { label: "Área total", value: detail.record.totalArea ? `${decimal.format(detail.record.totalArea)} m²` : "Não informada" },
      { label: "Inscrição municipal", value: detail.record.municipalRegistration || "Não informada" },
      { label: "Observações", value: detail.record.notes || "Nenhuma observação" },
    ];
  } else {
    eyebrow = "Detalhes do locatário";
    fields = [
      { label: detail.record.type === "PJ" ? "CNPJ" : "CPF", value: detail.record.document },
      ...(detail.record.type === "PJ" ? [{ label: "Nome fantasia", value: detail.record.tradeName || "Não informado" }] : []),
      { label: "Contato", value: detail.record.contactName || "Não informado" },
      { label: "Telefone / WhatsApp", value: detail.record.phone || "Não informado" },
      { label: "E-mail", value: detail.record.email || "Não informado" },
      { label: "Canal preferencial", value: detail.record.preferredChannel || "Não definido" },
      { label: "Endereço de cobrança", value: detail.record.billingAddress || "Não informado" },
      { label: "Observações internas", value: detail.record.notes || "Nenhuma observação" },
    ];
  }

  return <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={`${eyebrow}: ${title}`}><button type="button" className="drawer-backdrop" onClick={onClose} /><aside className={`drawer wide-drawer registry-detail-drawer ${detail.kind === "property" ? "property-detail-drawer" : detail.kind === "unit" ? "unit-detail-drawer" : "tenant-detail-drawer"}`}>{detail.kind === "property" ? <header className="property-detail-hero">
    <img src={propertyCoverImages[detail.record.id] ?? fallbackPropertyCover} alt={`Fachada ilustrativa de ${detail.record.name}`} width="800" height="520" />
    <div className="property-detail-hero-top"><div><p className="eyebrow eyebrow-light">Detalhes do imóvel</p><small>Imagem ilustrativa</small></div><button type="button" className="close-button" onClick={onClose} aria-label="Fechar detalhes"><X aria-hidden="true" /></button></div>
    <div className="property-detail-hero-copy"><span>{detail.record.id}</span><h2 title={detail.record.name}>{detail.record.name}</h2><p title={detail.record.address}>{detail.record.address}</p></div>
  </header> : detail.kind === "unit" ? <header className="unit-detail-hero">
    <img src={(unitProperty && propertyCoverImages[unitProperty.id]) ?? fallbackPropertyCover} alt="" width="800" height="480" />
    <div className="property-detail-hero-top"><div><p className="eyebrow eyebrow-light">Detalhes da unidade</p><small>Imagem ilustrativa do imóvel</small></div><button type="button" className="close-button" onClick={onClose} aria-label="Fechar detalhes"><X aria-hidden="true" /></button></div>
    <div className="property-detail-hero-copy unit-detail-hero-copy"><div><span>{detail.record.id}</span><span className={`unit-detail-hero-status ${detail.record.occupied ? "occupied" : "available"}`}>{detail.record.occupied ? "Ocupada" : "Disponível"}</span></div><h2 title={detail.record.name}>{detail.record.name}</h2><p title={detail.record.property}>{detail.record.property}</p></div>
  </header> : <header className={`tenant-detail-hero ${tenantContracts.length ? tenantAttentionCharges.length ? "tenant-detail-hero-attention" : "tenant-detail-hero-active" : "tenant-detail-hero-unlinked"}`}>
    <div className="tenant-detail-hero-top"><p className="eyebrow eyebrow-light">Relacionamento de locação</p><button type="button" className="close-button" onClick={onClose} aria-label="Fechar detalhes"><X aria-hidden="true" /></button></div>
    <div className="tenant-detail-hero-copy"><span className="tenant-detail-avatar" aria-hidden="true">{tenantInitials(detail.record.name)}</span><div><span>{detail.record.id} · {detail.record.type === "PJ" ? "Pessoa jurídica" : "Pessoa física"}</span><h2 title={detail.record.name}>{detail.record.name}</h2><p>{tenantContracts.length ? `${tenantContracts.length} ${tenantContracts.length === 1 ? "contrato ativo" : "contratos ativos"} · ${tenantLinkedUnits} ${tenantLinkedUnits === 1 ? "unidade vinculada" : "unidades vinculadas"}` : "Cadastro disponível para novo vínculo"}</p></div></div>
    <i className="tenant-detail-status" aria-hidden="true">{tenantContracts.length ? tenantAttentionCharges.length ? "!" : "✓" : "+"}</i>
  </header>}<div className="drawer-body">
    <MissingDataNotice entidade={detail.kind === "property" ? "imoveis" : detail.kind === "unit" ? "unidades" : "locatarios"} id={detail.record.databaseId} editHint="Use “Editar” para completar os dados; o aviso some sozinho quando o campo é preenchido." />
    {detail.kind === "property" && <section className="property-detail-summary" aria-label={`Ocupação de ${detail.record.name}`}>
      <div><span>Carteira</span><strong title={detail.record.portfolio}>{detail.record.portfolio}</strong></div>
      <div><span>Unidades</span><strong>{propertyUnits.length}</strong></div>
      <div><span>Ocupadas</span><strong>{propertyOccupied}</strong></div>
      <div className="property-detail-availability"><span>Disponíveis</span><strong>{propertyAvailable}</strong></div>
      <div className="property-detail-progress"><span><strong>{propertyUnits.length ? `${propertyOccupancy}% de ocupação` : "Ocupação não calculada"}</strong><small>{!propertyUnits.length ? "Este imóvel ainda não possui unidades cadastradas." : propertyAvailable ? `${propertyAvailable} ${propertyAvailable === 1 ? "unidade disponível" : "unidades disponíveis"}` : "Empreendimento totalmente ocupado"}</small></span><i role="progressbar" aria-label="Ocupação do imóvel" aria-valuemin={0} aria-valuemax={100} aria-valuenow={propertyUnits.length ? propertyOccupancy : undefined} aria-valuetext={propertyUnits.length ? `${propertyOccupancy}%` : "Sem unidades cadastradas"}><b style={{ width: `${propertyOccupancy}%` }} /></i></div>
    </section>}
    {detail.kind === "unit" && <>
      <section className="unit-detail-summary" aria-label={`Resumo de ${detail.record.name}`}>
        <div className={detail.record.occupied ? "unit-detail-occupied" : "unit-detail-available"}><span>Situação atual</span><strong>{detail.record.occupied ? "Ocupada" : "Disponível"}</strong><small>{detail.record.occupied ? "espaço em utilização" : "pronta para locação"}</small></div>
        <div><span>Área privativa</span><strong>{decimal.format(detail.record.area)} <small>m²</small></strong><small>metragem cadastrada</small></div>
        <div><span>Empreendimento</span><strong title={detail.record.property}>{detail.record.property}</strong><small title={unitProperty?.address ?? "Endereço não informado"}>{unitProperty?.address ?? "Endereço não informado"}</small></div>
        <div><span>Carteira</span><strong title={detail.record.portfolio}>{detail.record.portfolio}</strong><small>vínculo patrimonial</small></div>
      </section>
      {unitContract ? <section className="unit-current-lease" aria-label={`Locação vigente ${unitContract.id}`}>
        <header><span>Locação vigente</span><b>{unitContract.id}</b></header>
        <div><span>Locatário<strong>{unitContract.tenant}</strong></span><span>Aluguel do contrato / mês<strong>{brl.format(unitContract.rent)}</strong></span></div>
        {unitContract.units.length > 1 && <p className="unit-contract-scope">Valor total do contrato, que abrange {unitContract.units.length} unidades: {unitContract.units.join(", ")}. Não representa o aluguel individual desta unidade.</p>}
        <footer><span>{unitContract.period}</span><span>Vencimento no dia {unitContract.due}</span></footer>
      </section> : <aside className="unit-availability-note"><span aria-hidden="true">{detail.record.occupied ? <Info /> : <Plus />}</span><div><strong>{detail.record.occupied ? "Ocupada no cadastro" : "Disponível para nova locação"}</strong><p>{detail.record.occupied ? "Nenhum contrato vinculado a esta unidade foi localizado nesta base." : "Esta unidade pode ser selecionada ao cadastrar um novo contrato."}</p></div></aside>}
      <div className="unit-detail-section-title"><span>Dados cadastrais</span><small>Informações estruturais da unidade</small></div>
    </>}
    {detail.kind === "tenant" && <>
      <section className="tenant-detail-summary" aria-label={`Resumo do relacionamento com ${detail.record.name}`}>
        <div className="tenant-detail-revenue"><span>Aluguel contratado / mês</span><strong>{brl.format(tenantMonthlyRevenue)}</strong><small>soma dos contratos ativos</small></div>
        <div><span>Contratos ativos</span><strong>{tenantContracts.length}</strong><small>{tenantContracts.length ? "vínculos em andamento" : "sem vínculo vigente"}</small></div>
        <div><span>Unidades vinculadas</span><strong>{tenantLinkedUnits}</strong><small>espaços ocupados</small></div>
        <div className={tenantAttentionCharges.length ? "tenant-detail-attention" : ""}><span>Saldo em aberto</span><strong>{brl.format(tenantOpenBalance)}</strong><small>{tenantAttentionCharges.length ? `${tenantAttentionCharges.length} ${tenantAttentionCharges.length === 1 ? "cobrança exige" : "cobranças exigem"} atenção` : `${tenantOpenCharges.length} ${tenantOpenCharges.length === 1 ? "cobrança aberta" : "cobranças abertas"}`}</small></div>
      </section>
      {tenantContracts.length ? <section className="tenant-contract-panel" aria-labelledby="tenant-contracts-title"><header><div><span>Relacionamentos ativos</span><h3 id="tenant-contracts-title">Contratos e ocupação</h3></div><b>{tenantContracts.length}</b></header><div>{tenantContracts.map((contract) => <article key={contract.id}><span className="tenant-contract-id"><small>Contrato</small><strong>{contract.id}</strong></span><span><small>Empreendimento</small><strong title={contract.property}>{contract.property}</strong></span><span><small>Aluguel base</small><strong>{brl.format(contract.rent)}</strong></span><footer><span>{contract.units.join(" · ")}</span><span>Vence dia {contract.due}</span></footer></article>)}</div></section> : <aside className="tenant-unlinked-note"><span aria-hidden="true"><Plus /></span><div><strong>Pronto para um novo contrato</strong><p>Este locatário está cadastrado, mas ainda não possui uma unidade vinculada.</p></div></aside>}
      <section className="tenant-financial-panel" aria-labelledby="tenant-financial-title"><header><div><span>Saúde financeira</span><h3 id="tenant-financial-title">Cobranças do relacionamento</h3></div><b className={tenantAttentionCharges.length ? "has-attention" : ""}>{tenantAttentionCharges.length ? "Requer atenção" : tenantCharges.length ? "Sem atrasos" : "Sem histórico"}</b></header>{tenantCharges.length ? <><p className="tenant-balance-caption">{tenantCharges.length} {tenantCharges.length === 1 ? "cobrança" : "cobranças"} · valores representam o saldo a receber</p><div>{tenantCharges.map((charge) => <span key={charge.id}><StatusBadge status={charge.status} /><strong>{charge.id}</strong><small>{charge.competence}</small><b>{brl.format(chargeBalance(charge))}</b></span>)}</div></> : <CompactEmptyState mark="CO" tone="tenant" title="Relacionamento sem histórico financeiro" description="As cobranças vinculadas a este locatário aparecerão aqui por competência." />}</section>
      <div className="tenant-detail-section-title"><span>Dados cadastrais</span><small>Identificação do relacionamento</small></div>
    </>}
    {detail.kind === "property" && <h3 className="property-data-heading">Dados cadastrais</h3>}
    <dl className="detail-list registry-detail-list">{fields.map((field) => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
    {categorizedDocuments ? <section className="registry-documents" aria-labelledby="registry-documents-title"><div className="section-title"><h3 id="registry-documents-title">Documentos e imagens</h3><span>{documentState === "loading" ? "Carregando…" : documentState === "error" ? "Indisponíveis" : `${flattenCategorizedDocuments(categorizedDocuments).length} anexos`}</span></div>{documentState === "loading" ? <div className="document-empty"><span className="spinner" aria-hidden="true" /><div><strong>Carregando documentos</strong><small>Consultando os arquivos persistidos deste imóvel.</small></div></div> : documentState === "error" ? <div className="document-empty" role="alert"><span aria-hidden="true">!</span><div><strong>Documentos indisponíveis</strong><small>Feche e abra novamente o imóvel para tentar outra vez.</small></div></div> : <CategorizedDocumentCollection documents={categorizedDocuments} />}</section> : <section className="registry-documents" aria-labelledby="registry-documents-title"><div className="section-title"><h3 id="registry-documents-title">Documentos e imagens</h3><span>{documents.length ? `${documents.length} ${documents.length === 1 ? "anexo" : "anexos"}` : "Sem anexos"}</span></div><DocumentCollection documents={documents} emptyDescription="Nenhuma imagem ou arquivo persistido neste cadastro." /></section>}
  </div><footer className={`drawer-footer ${detail.kind === "tenant" ? "tenant-detail-footer" : ""}`}><button type="button" className="secondary-button" onClick={onClose}>Fechar</button>{onEdit && <button type="button" className="primary-button button-with-icon" onClick={onEdit} disabled={detail.kind === "property" && documentState !== "ready"}><PencilLine aria-hidden="true" />Editar cadastro</button>}</footer></aside></div>;
}

function ChargeDrawer({ charge, negotiation, receipts, onClose, onReceipt, onNegotiate }: { charge: Charge; negotiation?: ChargeNegotiation; receipts: ReceiptDraft[]; onClose: () => void; onReceipt: () => void; onNegotiate: () => void }) {
  const lastInstallment = negotiation?.schedule.at(-1);
  const totalValue = chargeTotal(charge);
  const receivedValue = receivedTotal(charge);
  const balanceValue = operationalChargeBalance(charge, negotiation);
  const receivedRate = totalValue ? Math.min(100, Math.round((receivedValue / totalValue) * 100)) : 0;
  const statusName = charge.status.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(" ", "-");

  return <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={`Detalhes da cobrança ${charge.id}`}><button type="button" className="drawer-backdrop" onClick={onClose} aria-label="Fechar detalhes" /><aside className="drawer wide-drawer charge-detail-drawer">
    <header className={`charge-detail-hero charge-detail-hero-${statusName}`}>
      <div className="charge-detail-hero-top"><p className="eyebrow eyebrow-light">Cobrança {charge.id}</p><button type="button" className="close-button" onClick={onClose} aria-label="Fechar detalhes"><X aria-hidden="true" /></button></div>
      <div className="charge-detail-hero-copy"><div><StatusBadge status={charge.status} /><span>{charge.competence}</span></div><h2 title={charge.tenant}>{charge.tenant}</h2><p title={`${charge.contract} · ${charge.property}`}>{charge.contract} · {charge.property}</p></div>
      <i className="charge-detail-orbit" aria-hidden="true">R$</i>
    </header>
    <div className="drawer-body">
    <section className="charge-detail-summary" aria-label={`Resumo financeiro de ${charge.id}`}>
      <div><span>Total previsto</span><strong>{brl.format(totalValue)}</strong><small>{charge.items.length} {charge.items.length === 1 ? "item lançado" : "itens lançados"}</small></div>
      <div className="charge-detail-received"><span>Recebido</span><strong>{brl.format(receivedValue)}</strong><small>{receivedRate}% do total</small></div>
      <div className="charge-detail-balance"><span>{negotiation ? "Saldo acordado" : "Saldo atual"}</span><strong>{brl.format(balanceValue)}</strong><small>{negotiation ? "valor da negociação" : "a receber"}</small></div>
      <div className="charge-detail-progress"><span><b>{receivedRate}% recebido</b><small>{charge.status === "Recebida" ? "Cobrança integralmente quitada" : "Progresso das baixas registradas"}</small></span><i aria-hidden="true"><b style={{ width: `${receivedRate}%` }} /></i></div>
    </section>
    {negotiation && <section className="negotiation-card" aria-labelledby="negotiation-card-title"><div className="section-title"><h3 id="negotiation-card-title">Acordo de negociação</h3><span>{negotiation.id}</span></div><div className="negotiation-card-values"><span>Total acordado<strong>{brl.format(negotiation.negotiatedTotal)}</strong></span><span>Entrada prevista<strong>{brl.format(negotiation.downPayment)}</strong></span><span>Parcelamento<strong>{negotiation.installmentCount}× de {brl.format(negotiation.schedule[0]?.amount ?? 0)}</strong></span></div><dl className="negotiation-card-meta"><div><dt>Motivo</dt><dd>{negotiation.reason === "Outro" ? negotiation.otherReason || "Outro" : negotiation.reason}</dd></div><div><dt>Forma de pagamento</dt><dd>{negotiation.paymentMethod}</dd></div><div><dt>Ajustes</dt><dd>Desconto {brl.format(negotiation.discount)} · multa {brl.format(negotiation.surchargeBreakdown?.fine ?? 0)} · juros {brl.format(negotiation.surchargeBreakdown?.interest ?? 0)} · correção {brl.format(negotiation.surchargeBreakdown?.correction ?? 0)}</dd></div><div><dt>Período</dt><dd>{formatExpenseDate(negotiation.firstDueDate)}{lastInstallment && negotiation.installmentCount > 1 ? ` — ${formatExpenseDate(lastInstallment.dueDate)}` : ""}</dd></div>{negotiation.contactName && <div><dt>Contato</dt><dd>{negotiation.contactName} · {negotiation.contactChannel}</dd></div>}{negotiation.agreementDocumentName && <div><dt>Documento</dt><dd>{negotiation.agreementDocumentName}</dd></div>}</dl>{negotiation.notes && <p>{negotiation.notes}</p>}</section>}
    <section className="charge-detail-context" aria-labelledby="charge-context-title"><header><div><span>Origem da cobrança</span><h3 id="charge-context-title">Vínculos e competência</h3></div><b>{charge.competence}</b></header><div><span>Contrato<strong title={charge.contract}>{charge.contract}</strong></span><span>Carteira<strong title={charge.portfolio}>{charge.portfolio}</strong></span><span>Locatário<strong title={charge.tenant}>{charge.tenant}</strong></span><span>Imóvel<strong title={charge.property}>{charge.property}</strong></span><span>Tipo<strong>{charge.inclusionType || "Normal"}</strong></span><span>Pagamento<strong>{charge.paymentMethod || "Não definido"}</strong></span></div><footer>{charge.units.map((unit) => <span key={unit}>{unit}</span>)}</footer></section>
    <section className="charge-items-block"><div className="section-title"><h3>Composição da cobrança</h3><span>{charge.items.length} itens</span></div><div className="charge-items">{charge.items.map((item) => <article className="charge-item" key={`${item.name}-${item.dueDate}`}><div className="charge-item-head"><strong>{item.name}</strong><span>Vence {item.dueDate}</span></div>{(item.reference || item.supportDocumentName) && <p className="charge-item-reference-line">{[item.reference, item.supportDocumentName].filter(Boolean).join(" · ")}</p>}<div className="charge-item-values"><span>Previsto <b>{brl.format(item.amount)}</b></span><span>Recebido <b>{brl.format(item.received)}</b></span><span>Saldo <b>{brl.format(item.amount - item.received)}</b></span></div></article>)}</div></section>
    <section className="history-block"><div className="section-title"><h3>Histórico de recebimentos</h3><span>{receipts.length ? `${receipts.length} ${receipts.length === 1 ? "registro" : "registros"}` : receivedTotal(charge) ? "Registro demonstrativo" : "Sem registros"}</span></div>{receipts.length ? receipts.map((receipt) => <div className="history-entry" key={receipt.id}><i aria-hidden="true" /><div><strong>{brl.format(receipt.amount)}</strong><span>{formatExpenseDate(receipt.receiptDate)} · {receipt.paymentMethod} · {receipt.financialAccount}</span>{receipt.creditDate !== receipt.receiptDate && <small>Crédito em {formatExpenseDate(receipt.creditDate)}</small>}{(receipt.discount > 0 || receipt.interest > 0) && <small>Ajustes: desconto {brl.format(receipt.discount)} · acréscimo {brl.format(receipt.interest)} · liquidado {brl.format(receipt.amount + receipt.discount - receipt.interest)}</small>}{receipt.reference && <small>Referência {receipt.reference}</small>}{receipt.thirdPartyPayer && <small>Pagador {receipt.thirdPartyPayer}</small>}{receipt.proofName && <small>Comprovante {receipt.proofName}</small>}{receipt.note && <small>{receipt.note}</small>}</div></div>) : receivedTotal(charge) ? <div className="history-entry"><i aria-hidden="true" /><div><strong>{brl.format(receivedTotal(charge))}</strong><span>10 ago 2026 · Baixa manual distribuída por item</span></div></div> : <CompactEmptyState mark="↓" tone="charge" title="Aguardando a primeira baixa" description="Recebimentos parciais ou integrais serão organizados aqui em ordem cronológica." />}</section>
  </div><footer className="drawer-footer charge-drawer-footer charge-detail-footer"><button type="button" className="secondary-button drawer-footer-close" onClick={onClose}>Fechar</button>{charge.status !== "Recebida" && <><button type="button" className="secondary-button negotiation-action-button button-with-icon" onClick={onNegotiate}><Handshake aria-hidden="true" />{negotiation ? "Renegociar condições" : "Negociar cobrança"}</button><button type="button" className="primary-button button-with-icon" onClick={onReceipt}><HandCoins aria-hidden="true" />Registrar recebimento</button></>}</footer></aside></div>;
}

function ContractDrawer({ contract, charges, onClose, onCharge, onEdit }: { contract: Contract; charges: Charge[]; onClose: () => void; onCharge: () => void; onEdit?: () => void }) {
  const [startDate, endDate] = contract.period.split(" — ");
  const contractCharges = charges.filter((charge) => charge.contract === contract.id);

  return <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={`Detalhes do contrato ${contract.id}`}><button type="button" className="drawer-backdrop" onClick={onClose} aria-label="Fechar detalhes" /><aside className="drawer wide-drawer contract-detail-drawer">
    <header className="contract-detail-hero">
      <div className="contract-detail-hero-top"><p className="eyebrow eyebrow-light">Instrumento de locação</p><button type="button" className="close-button" onClick={onClose} aria-label="Fechar detalhes"><X aria-hidden="true" /></button></div>
      <div className="contract-detail-hero-copy"><div><span>{contract.id}</span><b>Contrato ativo</b></div><h2 title={contract.tenant}>{contract.tenant}</h2><p title={`${contract.property} · ${contract.portfolio}`}>{contract.property} · {contract.portfolio}</p></div>
      <i className="contract-detail-seal" aria-hidden="true"><Check /></i>
    </header>
    <div className="drawer-body">
      <MissingDataNotice entidade="contratos" id={contract.databaseId} editHint={onEdit ? "Use “Editar contrato” para corrigir as condições; o aviso some sozinho quando o dado é preenchido." : "Peça a quem tem permissão de editar contratos para corrigir estes pontos."} />
      <section className="contract-detail-summary" aria-label={`Resumo financeiro de ${contract.id}`}>
        <div className="contract-detail-rent"><span>Aluguel base</span><strong>{brl.format(contract.rent)}</strong><small>valor mensal contratado</small></div>
        <div><span>Vencimento</span><strong>Dia {contract.due}</strong><small>de cada competência</small></div>
        <div><span>Reajuste</span><strong>{contract.adjustmentIndex === "Sem reajuste" ? "Sem reajuste" : contract.adjustment}</strong><small>{contract.adjustmentIndex === "Sem reajuste" ? "conforme cadastro" : "mês de referência"}</small></div>
        <div><span>Cobranças</span><strong>{contractCharges.length}</strong><small>lançamentos vinculados</small></div>
      </section>
      <section className="contract-period-panel" aria-labelledby="contract-period-title">
        <header><div><span>Vigência contratual</span><h3 id="contract-period-title">Período do acordo</h3></div></header>
        <div className="contract-period-line"><span><i aria-hidden="true" /><small>Início</small><strong>{startDate}</strong></span><i aria-hidden="true" /><span><i aria-hidden="true" /><small>Término</small><strong>{endDate}</strong></span></div>
      </section>
      <section className="contract-relationships" aria-labelledby="contract-relationships-title">
        <header><div><span>Vínculos do contrato</span><h3 id="contract-relationships-title">Estrutura locada</h3></div><small>{contract.units.length} {contract.units.length === 1 ? "unidade" : "unidades"}</small></header>
        <div className="contract-relationship-main"><span>Imóvel<strong title={contract.property}>{contract.property}</strong></span><span>Locatário<strong title={contract.tenant}>{contract.tenant}</strong></span></div>
        <div className="contract-relationship-units">{contract.units.map((unit) => <span key={unit}>{unit}</span>)}</div>
      </section>
      <section className="contract-composition" aria-labelledby="contract-composition-title"><div className="section-title"><h3 id="contract-composition-title">Composição prevista</h3><span>{contract.charges.length} itens</span></div><div>{contract.charges.map((item, index) => <span key={item}><i>{String(index + 1).padStart(2, "0")}</i><strong title={item}>{item}</strong></span>)}</div></section>
      <dl className="detail-list registry-detail-list"><div><dt>Finalidade</dt><dd>{contract.purpose || "Não informada"}</dd></div><div><dt>Índice de reajuste</dt><dd>{contract.adjustmentIndex || "Não informado"}{contract.adjustmentPeriod ? ` · ${contract.adjustmentPeriod} meses` : ""}</dd></div><div><dt>Encargos por atraso</dt><dd>{contract.lateFee == null ? "Multa não informada" : `${contract.lateFee}% de multa`} · {contract.monthlyInterest == null ? "Juros não informados" : `${contract.monthlyInterest}% a.m.`}</dd></div><div><dt>Pagamento</dt><dd>{contract.paymentMethod || "Não definido"}{contract.paymentReference ? ` · ${contract.paymentReference}` : ""}</dd></div><div><dt>Garantia</dt><dd>{contract.guaranteeType || "Não informada"}{contract.guaranteeDetails ? ` · ${contract.guaranteeDetails}` : ""}</dd></div><div><dt>Documento</dt><dd>{contract.documentName || "Não anexado"}</dd></div></dl>
      {contract.notes && <section className="contract-notes"><h3>Observações internas</h3><p>{contract.notes}</p></section>}
      <section className="contract-linked-charges" aria-labelledby="contract-linked-charges-title"><header><h3 id="contract-linked-charges-title">Cobranças vinculadas</h3><span>{contractCharges.length}</span></header>{contractCharges.length ? <><p>Valores abaixo representam o saldo a receber de cada lançamento.</p><div>{contractCharges.map((charge) => <article key={charge.id}><span><strong>{charge.id}</strong><small>Competência {charge.competence}</small></span><StatusBadge status={charge.status} /><b>{brl.format(chargeBalance(charge))}</b></article>)}</div></> : <p>Nenhuma cobrança foi cadastrada para este contrato. Use “Criar cobrança” para incluir uma competência.</p>}</section>
      <aside className="contract-edit-policy" aria-label="Disponibilidade de alterações"><span aria-hidden="true"><Info /></span><div><strong>{onEdit ? "Condições editáveis" : "Cadastro disponível para consulta"}</strong><p>{onEdit ? "Vigência, valores, reajuste, garantia e documento podem ser corrigidos. Imóvel, locatário, unidades e composição exigem aditivo; o encerramento ainda não está disponível." : "Seu perfil pode consultar este contrato, mas não editá-lo. O encerramento ainda não está disponível nesta versão."}</p></div></aside>
      <InfoNote text="Consultar o contrato não cria competências automaticamente. Use “Criar cobrança” quando quiser faturar um novo período." />
    </div>
    <footer className="drawer-footer contract-detail-footer"><button type="button" className="secondary-button" onClick={onClose}>Fechar</button>{onEdit && <button type="button" className="secondary-button button-with-icon" onClick={onEdit}><PencilLine aria-hidden="true" />Editar contrato</button>}<button type="button" className="primary-button button-with-icon" onClick={onCharge}><BadgeDollarSign aria-hidden="true" />Criar cobrança</button></footer>
  </aside></div>;
}

const MONTH_OPTIONS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
/** Keeps a stored value selectable even when it is not one of the standard options (imported contracts). */
const optionsWith = (options: string[], current?: string) => current && !options.includes(current) ? [...options, current] : options;

/**
 * Edits the terms of an issued contract. Property, tenant, units and composition are immutable after
 * issuance (DB triggers; changing them needs an amendment), so only the terms are offered here.
 * Optional selects start with an empty option so unknown imported values stay unknown.
 */
function ContractEditModal({ contract, onClose, onSave }: { contract: Contract; onClose: () => void; onSave: (data: FormData, files?: File[]) => Promise<void> }) {
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [guaranteeType, setGuaranteeType] = useState(contract.guaranteeType ?? "");
  const [adjustmentIndex, setAdjustmentIndex] = useState(contract.adjustmentIndex ?? "");
  const [documentName, setDocumentName] = useState(contract.documentName ?? "");
  const [documentFiles, setDocumentFiles] = useState<File[]>([]);
  const closeModal = () => { if (!saving) onClose(); };
  const { onFormChange, requestClose, discardDialog } = useDiscardGuard(closeModal, "As alterações deste contrato não serão salvas.");
  const withoutAdjustment = adjustmentIndex === "Sem reajuste";
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const invalidField = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity());
    if (invalidField) { setFormError("Revise os campos obrigatórios antes de salvar."); invalidField.focus(); return; }
    const data = new FormData(form);
    if (String(data.get("contractEnd")) < String(data.get("contractStart"))) { setFormError("O término deve ser posterior ao início."); return; }
    data.set("contractDocumentName", documentName);
    setFormError("");
    setSaving(true);
    try { await onSave(data, documentFiles); }
    catch (error) { setSaving(false); setFormError(error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente."); }
  };

  return <div className="modal-layer" role="dialog" aria-modal="true" aria-label={`Editar contrato ${contract.id}`}><button type="button" className="drawer-backdrop" onClick={requestClose} aria-label="Fechar formulário" /><form className="receipt-modal entity-modal entity-contract-modal contract-edit-modal" noValidate onSubmit={(event) => void handleSubmit(event)} onInputCapture={() => formError && setFormError("")} onChange={onFormChange}>
    <header className="entity-form-hero"><span className="entity-form-mark" aria-hidden="true">CT</span><div><p>{contract.id} · {contract.property}</p><h2>Editar contrato</h2><span>{contract.tenant}</span></div><b>Modo de edição</b><button type="button" className="close-button" onClick={requestClose} aria-label="Fechar formulário"><X aria-hidden="true" /></button></header>
    <div className="entity-modal-body"><InlineFieldError message={formError} />
      <MissingDataNotice entidade="contratos" id={contract.databaseId} editHint="Corrija os campos abaixo; o aviso some sozinho quando o dado é preenchido." />
      <aside className="contract-edit-policy" aria-label="O que pode ser alterado"><span aria-hidden="true"><Info /></span><div><strong>Vínculos preservados</strong><p>Imóvel, locatário, unidades ({contract.units.join(", ")}) e composição não mudam depois da emissão. Cobranças já emitidas mantêm os próprios valores.</p></div></aside>
      <div className="form-grid entity-grid">
        <EntityFormSection index="01" title="Vigência" description="Datas do instrumento assinado. O término deve ser posterior ao início.">
          <label>Início da vigência<input name="contractStart" type="date" defaultValue={contract.startIso} required /></label>
          <label>Fim da vigência<input name="contractEnd" type="date" defaultValue={contract.endIso} required /></label>
          <label>Data de assinatura (opcional)<input name="contractSignatureDate" type="date" defaultValue={contract.signatureDate ?? ""} /></label>
          <label>Data de ocupação (opcional)<input name="contractOccupancyDate" type="date" defaultValue={contract.occupancyDate ?? ""} /></label>
          <label className="full-field">Finalidade<select name="contractPurpose" defaultValue={contract.purpose ?? ""}><option value="">Não informada</option>{optionsWith(["Comercial", "Residencial", "Industrial", "Mista", "Outra"], contract.purpose).map((option) => <option key={option}>{option}</option>)}</select></label>
        </EntityFormSection>
        <EntityFormSection index="02" title="Valores e pagamento" description="Novos valores valem para as próximas cobranças.">
          <label>Aluguel base mensal<span className="input-with-suffix"><input name="contractRent" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={contract.rent > 0 ? contract.rent.toFixed(2) : ""} required /><span className="input-suffix" aria-hidden="true">R$</span></span></label>
          <label>Dia de vencimento<input name="contractDueDay" type="number" min="1" max="31" defaultValue={contract.due} required /></label>
          <label>Referência do pagamento<select name="contractPaymentReference" defaultValue={contract.paymentReference ?? ""}><option value="">Não informada</option>{optionsWith(["Mês corrente", "Mês vencido", "Mês antecipado"], contract.paymentReference).map((option) => <option key={option}>{option}</option>)}</select></label>
          <label>Forma preferencial<select name="contractPaymentMethod" defaultValue={contract.paymentMethod ?? ""}><option value="">Não informada</option>{optionsWith(["Boleto", "Pix", "Transferência", "Débito automático", "Outra"], contract.paymentMethod).map((option) => <option key={option}>{option}</option>)}</select></label>
          <label>Canal de envio<select name="contractDeliveryChannel" defaultValue={contract.deliveryChannel ?? ""}><option value="">Não informado</option>{optionsWith(["E-mail", "WhatsApp", "Portal", "Correspondência"], contract.deliveryChannel).map((option) => <option key={option}>{option}</option>)}</select></label>
          <label>Primeira cobrança<select name="contractFirstChargeRule" defaultValue={contract.firstChargeRule ?? ""}><option value="">Não informada</option>{optionsWith(["Proporcional desde a ocupação", "Mês integral da vigência", "Competência seguinte", "Definida manualmente"], contract.firstChargeRule).map((option) => <option key={option}>{option}</option>)}</select></label>
        </EntityFormSection>
        <EntityFormSection index="03" title="Reajuste e encargos por atraso" description="Deixe a multa em branco se o contrato não a informar; use 0 quando não houver multa.">
          <label>Índice de reajuste<select name="contractAdjustmentIndex" value={adjustmentIndex} onChange={(event) => setAdjustmentIndex(event.target.value)}><option value="">Não informado</option>{optionsWith(["IPCA", "IGP-M", "INPC", "Índice contratual", "Sem reajuste"], contract.adjustmentIndex).map((option) => <option key={option}>{option}</option>)}</select></label>
          <label>Periodicidade (meses)<input name="contractAdjustmentPeriod" type="number" min="1" max="120" defaultValue={contract.adjustmentPeriod ?? ""} disabled={withoutAdjustment} /></label>
          <label>Mês-base<select name="contractAdjustmentMonth" defaultValue={contract.adjustment || ""} disabled={withoutAdjustment}><option value="">Não informado</option>{MONTH_OPTIONS.map((month) => <option key={month}>{month}</option>)}</select></label>
          <label>Multa por atraso<span className="input-with-suffix"><input name="contractLateFee" type="number" min="0" step="0.01" defaultValue={contract.lateFee ?? ""} /><span className="input-suffix" aria-hidden="true">%</span></span></label>
          <label>Juros ao mês<span className="input-with-suffix"><input name="contractMonthlyInterest" type="number" min="0" step="0.01" defaultValue={contract.monthlyInterest ?? ""} /><span className="input-suffix" aria-hidden="true">%</span></span></label>
        </EntityFormSection>
        <EntityFormSection index="04" title="Garantia e documento" description="Escolha “Sem garantia” quando o contrato não tiver garantia.">
          <label>Modalidade de garantia<select name="contractGuaranteeType" value={guaranteeType} onChange={(event) => setGuaranteeType(event.target.value)}><option value="">Não informada</option>{optionsWith(["Sem garantia", "Caução", "Fiador", "Seguro-fiança", "Título de capitalização", "Outra"], contract.guaranteeType).map((option) => <option key={option}>{option}</option>)}</select></label>
          {guaranteeType && guaranteeType !== "Sem garantia" && <label className="full-field">Detalhes da garantia<textarea name="contractGuaranteeDetails" rows={3} defaultValue={contract.guaranteeDetails ?? ""} placeholder="Valor, garantidor, validade ou referência da apólice" /></label>}
          <FileField className="full-field" label="Contrato assinado" optional hint="Informar o documento indica que as condições foram conferidas com o instrumento assinado." accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" value={documentName ? [documentName] : []} onChange={(names) => setDocumentName(names[0] ?? "")} onFilesChange={setDocumentFiles} />
          <label className="full-field">Observações internas<textarea name="contractNotes" rows={3} defaultValue={contract.notes ?? ""} /></label>
        </EntityFormSection>
      </div>
    </div>
    <footer className="entity-form-footer"><div><span aria-hidden="true"><Check /></span><p><strong>Alteração auditada</strong><small>Fica registrada nos logs com o usuário responsável.</small></p></div><button type="button" className="secondary-button" onClick={requestClose} disabled={saving}>Cancelar</button><button type="submit" className="primary-button button-with-icon" disabled={saving} aria-busy={saving}><Check aria-hidden="true" />{saving ? "Salvando…" : "Salvar alterações"}</button></footer>
  </form>
    {discardDialog}
  </div>;
}

function ExpenseDrawer({ expense, onClose, onStatusChange }: { expense: Expense; onClose: () => void; onStatusChange: (status: ExpenseStatus, paidIso: string) => void }) {
  const timing = expenseTiming(expense);
  const [status, setStatus] = useState<ExpenseStatus>(expense.status);
  const [paidIso, setPaidIso] = useState(expense.status === "Pago" ? DEMO_DATE_ISO : "");
  const statusChanged = status !== expense.status || (status === "Pago" && !expense.paidDate);
  const statusName = expense.status.toLowerCase();

  return <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={`Detalhes da despesa ${expense.id}`}><button type="button" className="drawer-backdrop" onClick={onClose} aria-label="Fechar detalhes" /><aside className="drawer wide-drawer expense-detail-drawer">
    <header className={`expense-detail-hero expense-detail-hero-${statusName}`}>
      <div className="expense-detail-hero-top"><p className="eyebrow eyebrow-light">Compromisso financeiro</p><button type="button" className="close-button" onClick={onClose} aria-label="Fechar detalhes"><X aria-hidden="true" /></button></div>
      <div className="expense-detail-hero-copy"><div><span>{expense.id}</span><ExpenseStatusBadge status={expense.status} /></div><h2 title={expense.supplier}>{expense.supplier}</h2><p title={expense.description}>{expense.description}</p></div>
      <i className="expense-detail-orbit" aria-hidden="true"><ArrowDownToLine /></i>
    </header>
    <div className="drawer-body">
      <section className="expense-detail-summary" aria-label={`Resumo financeiro de ${expense.id}`}>
        <div className="expense-detail-amount"><span>Valor da despesa</span><strong>{brl.format(expense.amount)}</strong><small>{expense.status === "Pago" ? "compromisso quitado" : "valor a desembolsar"}</small></div>
        <div><span>Categoria</span><strong title={expense.category}>{expense.category}</strong><small>classificação financeira</small></div>
        <div><span>Situação</span><strong>{expense.status}</strong><small>{timing || (expense.status === "Pago" ? "Pagamento concluído" : "Dentro do prazo")}</small></div>
      </section>
      <section className="expense-detail-timeline" aria-labelledby="expense-timeline-title"><header><div><span>Agenda financeira</span><h3 id="expense-timeline-title">Vencimento e pagamento</h3></div>{timing && <b className={expense.status === "Vencido" ? "expense-timeline-overdue" : "expense-timeline-soon"}>{timing}</b>}</header><div><span className="expense-timeline-due"><i aria-hidden="true" /><small>Vencimento</small><strong>{expense.dueDate}</strong></span><i aria-hidden="true" /><span className={expense.status === "Pago" ? "expense-timeline-complete" : ""}><i aria-hidden="true" /><small>Pagamento</small><strong>{expense.paidDate ?? "Ainda não realizado"}</strong></span></div></section>
      <dl className="detail-list registry-detail-list"><div><dt>Competência</dt><dd>{expense.competence || "Não informada"}</dd></div><div><dt>Alocação</dt><dd>{expense.allocationType || "Geral da operação"}{expense.allocationId ? ` · ${expense.allocationId}` : ""}</dd></div><div><dt>Documento</dt><dd>{[expense.documentType, expense.documentNumber].filter(Boolean).join(" · ") || "Não informado"}{expense.issueDate ? ` · emitido em ${formatExpenseDate(expense.issueDate)}` : ""}</dd></div><div><dt>Lançamento</dt><dd>{expense.entryType || "Única"}{expense.recurrence ? ` · ${expense.recurrence}` : ""}</dd></div><div><dt>Previsão</dt><dd>{expense.plannedDate ? formatExpenseDate(expense.plannedDate) : "Não informada"}</dd></div><div><dt>Pagamento</dt><dd>{[expense.paymentMethod, expense.financialAccount].filter(Boolean).join(" · ") || (expense.paidDate ? `Registrado em ${expense.paidDate}` : "Ainda não realizado")}</dd></div><div><dt>Anexo</dt><dd>{expense.attachmentName || "Não anexado"}</dd></div></dl>
      {expense.notes && <p className="detail-note">{expense.notes}</p>}
      {expense.status === "Vencido" && <aside className="expense-alert"><span>!</span><div><strong>Pagamento em atraso</strong><p>Esta despesa está vencida e precisa de acompanhamento.</p></div></aside>}
      {expense.status === "Pendente" && timing && <aside className="expense-alert expense-alert-soon"><span>•</span><div><strong>Vencimento próximo</strong><p>Priorize a conferência desta despesa.</p></div></aside>}
      <section className="expense-status-editor" aria-labelledby="expense-status-title"><div><h3 id="expense-status-title">Atualizar situação</h3><p>Registre a evolução operacional deste compromisso.</p></div><label>Status<select value={status} onChange={(event) => { const nextStatus = event.target.value as ExpenseStatus; setStatus(nextStatus); if (nextStatus === "Pago" && !paidIso) setPaidIso(DEMO_DATE_ISO); }}><option>Pendente</option><option>Vencido</option><option>Pago</option></select></label>{status === "Pago" && <label>Data do pagamento<input type="date" value={paidIso} onChange={(event) => setPaidIso(event.target.value)} required /></label>}</section>
    </div>
    <footer className="drawer-footer expense-detail-footer"><button type="button" className="secondary-button" onClick={onClose}>Fechar</button><button type="button" className="primary-button button-with-icon" disabled={!statusChanged || (status === "Pago" && !paidIso)} onClick={() => onStatusChange(status, paidIso)}><CircleCheck aria-hidden="true" />Salvar status</button></footer>
  </aside></div>;
}

function ReportExportModal({ initialPortfolio, portfolioOptions, propertyOptions, tenantOptions, chargeOptions, onClose, onExported }: { initialPortfolio: string; portfolioOptions: Portfolio[]; propertyOptions: Property[]; tenantOptions: Tenant[]; chargeOptions: Charge[]; onClose: () => void; onExported: (filename: string) => void }) {
  const latestCompetence = useMemo(() => Array.from(new Set(chargeOptions.map((charge) => charge.competence))).sort((left, right) => {
    const [leftMonth, leftYear] = left.split("/").map(Number);
    const [rightMonth, rightYear] = right.split("/").map(Number);
    return leftYear * 12 + leftMonth - (rightYear * 12 + rightMonth);
  }).at(-1) ?? `${String(new Date().getMonth() + 1).padStart(2, "0")}/${new Date().getFullYear()}`, [chargeOptions]);
  const initialScope = portfolioOptions.some((portfolio) => portfolio.name === initialPortfolio) ? initialPortfolio : ALL_REPORT_PORTFOLIOS;
  const [portfolioScope, setPortfolioScope] = useState(initialScope);
  const [competenceInput, setCompetenceInput] = useState(competenceToInputValue(latestCompetence));
  const competence = inputValueToCompetence(competenceInput);
  const selectedPortfolio = portfolioOptions.find((portfolio) => portfolio.name === portfolioScope);
  const automaticFilename = suggestedAccountingReportFilename(competence || latestCompetence, selectedPortfolio?.name);
  const [filenameOverride, setFilenameOverride] = useState<string | null>(null);
  const filename = filenameOverride ?? automaticFilename;
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [generatedDownload, setGeneratedDownload] = useState<AccountingReportDownload | null>(null);

  useEffect(() => () => {
    if (generatedDownload) URL.revokeObjectURL(generatedDownload.objectUrl);
  }, [generatedDownload]);

  const preview = useMemo(() => {
    try {
      return {
        model: buildAccountingReportModel({
          competence,
          portfolioScope,
          portfolios: portfolioOptions,
          properties: propertyOptions,
          tenants: tenantOptions,
          charges: chargeOptions,
        }),
        error: "",
      };
    } catch (error) {
      return { model: null, error: error instanceof Error ? error.message : "Não foi possível preparar o relatório." };
    }
  }, [chargeOptions, competence, portfolioOptions, portfolioScope, propertyOptions, tenantOptions]);

  const noRowsMessage = preview.model && preview.model.rows.length === 0
    ? "Não há cobranças com item de aluguel para esse escopo e competência."
    : "";

  const handleExport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!preview.model || preview.model.rows.length === 0) return;
    const safeFilename = filename.trim().replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-");
    if (!safeFilename) {
      setExportError("Informe um nome válido para o arquivo.");
      return;
    }

    setExportError("");
    setExporting(true);
    try {
      const { createAccountingReportWorkbook, downloadAccountingReport } = await import("./accounting-report-workbook");
      const bytes = await createAccountingReportWorkbook(preview.model);
      const finalFilename = safeFilename.toLowerCase().endsWith(".xlsx") ? safeFilename : `${safeFilename}.xlsx`;
      const download = downloadAccountingReport(bytes, finalFilename);
      setGeneratedDownload(download);
      setExporting(false);
      onExported(download.filename);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Não foi possível gerar o relatório. Tente novamente.");
      setExporting(false);
    }
  };

  return <div className="modal-layer" role="dialog" aria-modal="true" aria-label="Exportar relatório contábil"><button type="button" className="drawer-backdrop" onClick={onClose} aria-label="Fechar exportação" /><form className="receipt-modal report-modal" onSubmit={handleExport}><ModalHeader eyebrow="Relatório contábil" title="Exportar relação de aluguéis" onClose={onClose} /><div className="report-modal-body"><p className="report-intro">Gere uma planilha no mesmo formato do modelo contábil, por carteira ou com todas as carteiras reunidas.</p><InlineFieldError message={exportError || preview.error || noRowsMessage} /><div className="form-grid report-form-grid"><label className="full-field">Escopo do relatório<select value={portfolioScope} onChange={(event) => { setPortfolioScope(event.target.value); setGeneratedDownload(null); setExportError(""); }}><option value={ALL_REPORT_PORTFOLIOS}>Todas as carteiras · relatório geral</option>{portfolioOptions.map((portfolio) => <option value={portfolio.name} key={portfolio.id}>{portfolio.name} · {portfolio.holder}</option>)}</select></label><label>Competência<input type="month" value={competenceInput} onChange={(event) => { setCompetenceInput(event.target.value); setGeneratedDownload(null); setExportError(""); }} required /></label><label>Nome do arquivo<input value={filename} onChange={(event) => { setFilenameOverride(event.target.value); setGeneratedDownload(null); setExportError(""); }} spellCheck={false} required /></label></div>{preview.model && <section className="report-preview" aria-live="polite"><div className="section-title"><h3>Prévia da exportação</h3><span>{preview.model.isGeneral ? "Relatório geral" : "Carteira específica"}</span></div><div className="report-preview-values"><span>Competência<strong>{preview.model.month.toLocaleLowerCase("pt-BR")} de {preview.model.year}</strong></span><span>Locações<strong>{preview.model.rows.length}</strong></span><span>Total de aluguéis<strong>{brl.format(preview.model.total)}</strong></span></div><p><span aria-hidden="true">i</span> Somente o item <strong>Aluguel</strong> entra no relatório. O arquivo é criado e baixado localmente, sem envio de dados.</p></section>}{generatedDownload && <aside className="report-download-ready" role="status"><span aria-hidden="true">✓</span><div><strong>Arquivo gerado com sucesso</strong><p>{generatedDownload.filename}</p></div><a className="secondary-button" href={generatedDownload.objectUrl} download={generatedDownload.filename}>Baixar novamente</a></aside>}</div><footer><button type="button" className="secondary-button" onClick={onClose} disabled={exporting}>{generatedDownload ? "Fechar" : "Cancelar"}</button><button className="primary-button" disabled={exporting || !preview.model || preview.model.rows.length === 0} aria-busy={exporting}>{exporting ? "Gerando planilha…" : generatedDownload ? "Gerar novamente" : "Gerar e baixar .xlsx"}</button></footer></form></div>;
}

function NegotiationModal({ charge, negotiation, onClose, onSave }: { charge: Charge; negotiation?: ChargeNegotiation; onClose: () => void; onSave: (negotiation: ChargeNegotiation) => void }) {
  const originalBalance = chargeBalance(charge);
  // Uma substituição aplica novos ajustes sobre o saldo remanescente. Repetir os
  // ajustes da versão anterior cobraria desconto/acréscimo duas vezes.
  const [discount, setDiscount] = useState("");
  const [fine, setFine] = useState("");
  const [interest, setInterest] = useState("");
  const [correction, setCorrection] = useState("");
  const [downPayment, setDownPayment] = useState("");
  const [downPaymentDueDate, setDownPaymentDueDate] = useState(negotiation?.downPaymentDueDate ?? DEMO_DATE_ISO);
  const [installmentCount, setInstallmentCount] = useState(String(negotiation?.installmentCount ?? 3));
  const [firstDueDate, setFirstDueDate] = useState(negotiation?.firstDueDate ?? addDaysIso(DEMO_DATE_ISO, 30));
  const [reason, setReason] = useState(negotiation?.reason ?? "");
  const [otherReason, setOtherReason] = useState(negotiation?.otherReason ?? "");
  const [paymentMethod, setPaymentMethod] = useState(negotiation?.paymentMethod ?? "Boleto bancário");
  const [contactName, setContactName] = useState(negotiation?.contactName ?? "");
  const [contactChannel, setContactChannel] = useState(negotiation?.contactChannel ?? "WhatsApp");
  const [agreementDocumentName, setAgreementDocumentName] = useState(negotiation?.agreementDocumentName ?? "");
  const [agreementDocumentFiles, setAgreementDocumentFiles] = useState<File[]>([]);
  const [notes, setNotes] = useState(negotiation?.notes ?? "");
  const [formError, setFormError] = useState("");
  const [step, setStep] = useState(1);
  const stepDescriptions = [
    "Separe desconto, encargos e uma entrada prevista para o acordo.",
    "Monte o parcelamento, os vencimentos e o motivo da negociação.",
    "Registre com quem o acordo foi tratado e anexe a evidência.",
    "Confira o resumo do acordo antes de confirmar.",
  ];
  const negotiationStepTitles = ["Condições da negociação", "Parcelamento do acordo", "Contato e formalização", "Revisão da negociação"];
  const negotiationStepHeadings = ["Como o saldo será renegociado?", "Organize parcelas e vencimentos", "Formalize o acordo", "Confira antes de confirmar"];
  const negotiationStepLabels = ["Condições", "Parcelas", "Acordo", "Revisão"];
  const negotiationStepMeta = ["Desconto e encargos", "Calendário e motivo", "Contato e evidência", "Conferência final"];
  const { onFormChange, requestClose, discardDialog } = useDiscardGuard(onClose, "Os termos da negociação não serão salvos.");
  const surcharge = Number(fine || 0) + Number(interest || 0) + Number(correction || 0);
  const terms: NegotiationTerms = {
    originalBalance,
    discount: discount === "" ? 0 : Number(discount),
    surcharge,
    downPayment: downPayment === "" ? 0 : Number(downPayment),
    installmentCount: Number(installmentCount),
    firstDueDate,
  };
  const totals = calculateNegotiationTotals(terms);
  const termsError = validateNegotiationTerms(terms, DEMO_DATE_ISO);
  const schedule = termsError ? [] : buildNegotiationSchedule(firstDueDate, terms.installmentCount, totals.financedAmount);
  const firstInstallment = schedule[0]?.amount ?? 0;
  const clearError = () => setFormError("");
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step < 4) {
      const currentSection = event.currentTarget.querySelector<HTMLElement>(`.negotiation-step-${step}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      if (step === 1) {
        if (termsError) { setFormError(termsError); return; }
        if (terms.downPayment > 0 && !downPaymentDueDate) { setFormError("Informe o vencimento da entrada."); return; }
      }
      if (step === 2) {
        if (termsError) { setFormError(termsError); return; }
        if (!reason) { setFormError("Selecione o motivo da negociação."); return; }
        if (reason === "Outro" && !otherReason.trim()) { setFormError("Descreva o motivo da negociação."); return; }
        if (!paymentMethod) { setFormError("Selecione a forma de pagamento."); return; }
      }
      setFormError("");
      setStep((current) => Math.min(4, current + 1));
      return;
    }
    const error = termsError || (!reason ? "Selecione o motivo da negociação." : "") || (reason === "Outro" && !otherReason.trim() ? "Descreva o motivo da negociação." : "") || (terms.downPayment > 0 && !downPaymentDueDate ? "Informe o vencimento da entrada." : "") || (!paymentMethod ? "Selecione a forma de pagamento." : "");
    if (error) {
      setFormError(error);
      return;
    }
    onSave({
      ...terms,
      id: negotiation?.id ?? `NEG-${charge.id.replace("COB-", "")}`,
      chargeId: charge.id,
      negotiatedTotal: totals.negotiatedTotal,
      financedAmount: totals.financedAmount,
      schedule,
      reason,
      otherReason: otherReason.trim(),
      paymentMethod,
      downPaymentDueDate: terms.downPayment > 0 ? downPaymentDueDate : "",
      contactName: contactName.trim(),
      contactChannel,
      surchargeBreakdown: { fine: Number(fine || 0), interest: Number(interest || 0), correction: Number(correction || 0) },
      agreementDocumentName,
      agreementDocumentFile: agreementDocumentFiles[0],
      notes: notes.trim(),
      createdAt: negotiation?.createdAt ?? DEMO_DATE_ISO,
      updatedAt: DEMO_DATE_ISO,
    });
  };

  return <div className="modal-layer" role="dialog" aria-modal="true" aria-label={`Negociar cobrança ${charge.id}`}><button type="button" className="drawer-backdrop" onClick={requestClose} aria-label="Fechar negociação" /><form className="receipt-modal entity-modal entity-negotiation-modal entity-wizard-modal negotiation-modal entity-structure-modal entity-negotiation-structure-modal" style={{ "--structure-step-count": negotiationStepLabels.length } as CSSProperties} noValidate onSubmit={handleSubmit} onChange={onFormChange}>
    <aside className="structure-form-rail" aria-label="Etapas da negociação"><div className="structure-form-rail-brand"><span aria-hidden="true">L·R</span><strong>Acordo guiado</strong></div><div className="structure-form-rail-title"><p>Recuperação de recebível</p><h2>{negotiation ? "Nova versão" : "Novo acordo"}</h2><span>Quatro etapas para recalcular, parcelar e formalizar a negociação.</span></div><ol>{negotiationStepLabels.map((label, index) => { const railStep = index + 1; const state = railStep < step ? "is-done" : railStep === step ? "is-active" : ""; return <li className={state} key={label} aria-current={railStep === step ? "step" : undefined}><i aria-hidden="true" /><strong>{label}</strong><small>{railStep < step ? "Concluída" : railStep === step ? `Etapa atual · ${railStep} de ${negotiationStepLabels.length}` : negotiationStepMeta[index]}</small></li>; })}</ol><p className="structure-form-rail-note">Os termos permanecem no formulário enquanto você avança ou retorna entre as etapas.</p></aside>
    <header className="entity-form-hero"><span className="entity-form-mark" aria-hidden="true">NG</span><div><h2>{negotiationStepTitles[step - 1]}</h2><span>{stepDescriptions[step - 1]}</span></div><b>{negotiation ? "Nova versão" : charge.id}</b><button type="button" className="close-button" onClick={requestClose} aria-label="Fechar negociação"><X aria-hidden="true" /></button></header><nav className="portfolio-form-progress" aria-label="Progresso da negociação" role="progressbar" aria-valuemin={1} aria-valuemax={stepDescriptions.length} aria-valuenow={step}>{stepDescriptions.map((_, index) => <span key={index} aria-label={`Etapa ${index + 1}`} className={index + 1 <= step ? "is-complete" : ""} aria-current={index + 1 === step ? "step" : undefined} />)}</nav><div className="entity-modal-body negotiation-modal-body"><header className="structure-form-step-intro"><p>{String(step).padStart(2, "0")} · {negotiationStepLabels[step - 1]}</p><h3>{negotiationStepHeadings[step - 1]}</h3><span>{stepDescriptions[step - 1]}</span></header><div className="negotiation-structure-content">
    <div className="negotiation-context"><div><span>Locatário</span><strong>{charge.tenant}</strong></div><div><span>Competência</span><strong>{charge.competence}</strong></div><div><span>Saldo atual</span><strong>{brl.format(originalBalance)}</strong></div></div>
    <InlineFieldError message={formError || termsError} />
    <section className="negotiation-section negotiation-step negotiation-step-1" hidden={step !== 1} aria-labelledby="negotiation-values-title"><div className="negotiation-section-heading"><span aria-hidden="true">01</span><div><h3 id="negotiation-values-title">Condições financeiras</h3><p>Separe desconto, encargos e uma entrada prevista para manter a memória de cálculo.</p></div></div><div className="negotiation-fields-grid">
      <label>Desconto<input type="number" inputMode="decimal" min="0" max={originalBalance} step="0.01" placeholder="0,00" value={discount} onChange={(event) => { setDiscount(event.target.value); clearError(); }} /><small>Reduz o saldo original.</small></label>
      <label>Multa<input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0,00" value={fine} onChange={(event) => { setFine(event.target.value); clearError(); }} /></label>
      <label>Juros<input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0,00" value={interest} onChange={(event) => { setInterest(event.target.value); clearError(); }} /></label>
      <label>Correção monetária<input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0,00" value={correction} onChange={(event) => { setCorrection(event.target.value); clearError(); }} /></label>
      <label>Entrada prevista<input type="number" inputMode="decimal" min="0" max={Math.max(0, totals.negotiatedTotal - 0.01)} step="0.01" placeholder="0,00" value={downPayment} onChange={(event) => { setDownPayment(event.target.value); clearError(); }} /><small>Não será registrada como recebida automaticamente.</small></label>
      {terms.downPayment > 0 && <label>Vencimento da entrada<input type="date" min={DEMO_DATE_ISO} value={downPaymentDueDate} onChange={(event) => { setDownPaymentDueDate(event.target.value); clearError(); }} required /></label>}
    </div></section>
    <section className="negotiation-section negotiation-step negotiation-step-2" hidden={step !== 2} aria-labelledby="negotiation-installments-title"><div className="negotiation-section-heading"><span aria-hidden="true">02</span><div><h3 id="negotiation-installments-title">Parcelamento e vencimentos</h3><p>Monte o calendário mensal para o saldo após a entrada.</p></div></div><div className="negotiation-fields-grid negotiation-installment-fields">
      <label>Número de parcelas<input type="number" inputMode="numeric" min="1" max="24" step="1" value={installmentCount} onChange={(event) => { setInstallmentCount(event.target.value); clearError(); }} required /></label>
      <label>Primeiro vencimento<input type="date" min={DEMO_DATE_ISO} value={firstDueDate} onChange={(event) => { setFirstDueDate(event.target.value); clearError(); }} required /></label>
      <label>Forma de pagamento<select value={paymentMethod} onChange={(event) => { setPaymentMethod(event.target.value); clearError(); }} required><option>Boleto bancário</option><option>Pix</option><option>Transferência bancária</option><option>Débito automático</option></select></label>
      <label>Motivo da negociação<select value={reason} onChange={(event) => { setReason(event.target.value); clearError(); }} required><option value="" disabled>Selecione o motivo</option><option>Atraso temporário</option><option>Readequação de fluxo</option><option>Contestação parcial</option><option>Acordo comercial</option><option>Outro</option></select></label>
      {reason === "Outro" && <label className="full-field">Descrição do motivo<input value={otherReason} onChange={(event) => { setOtherReason(event.target.value); clearError(); }} required /></label>}
    </div></section>
    <section className="negotiation-section negotiation-step negotiation-step-3" hidden={step !== 3} aria-labelledby="negotiation-record-title"><div className="negotiation-section-heading"><span aria-hidden="true">03</span><div><h3 id="negotiation-record-title">Contato e formalização</h3><p>Registre com quem o acordo foi tratado e a evidência correspondente.</p></div></div><div className="negotiation-fields-grid"><label>Contato responsável<input value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="Nome da pessoa que aprovou" /></label><label>Canal do acordo<select value={contactChannel} onChange={(event) => setContactChannel(event.target.value)}><option>WhatsApp</option><option>E-mail</option><option>Telefone</option><option>Presencial</option><option>Portal</option></select></label><FileField className="full-field" label="Documento do acordo" optional hint="Termo, e-mail ou evidência do aceite." accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" value={agreementDocumentName ? [agreementDocumentName] : []} onChange={(names) => setAgreementDocumentName(names[0] ?? "")} onFilesChange={setAgreementDocumentFiles} /><label className="standalone-label negotiation-notes full-field">Observações<textarea rows={3} maxLength={500} placeholder="Registre condições adicionais ou o histórico do contato." value={notes} onChange={(event) => { setNotes(event.target.value); clearError(); }} /><small>{notes.length}/500 caracteres</small></label></div></section>
    {step === 4 && <section className="negotiation-preview" aria-labelledby="negotiation-preview-title"><div className="section-title"><h3 id="negotiation-preview-title">Resumo do acordo</h3><span>{schedule.length ? `${schedule.length} ${schedule.length === 1 ? "parcela" : "parcelas"}` : "Revise as condições"}</span></div><div className="negotiation-preview-values"><span>Saldo original<strong>{brl.format(originalBalance)}</strong></span><span>Desconto<strong className="negotiation-discount">− {brl.format(terms.discount)}</strong></span><span>Acréscimos<strong>+ {brl.format(terms.surcharge)}</strong></span><span>Total acordado<strong>{brl.format(totals.negotiatedTotal)}</strong></span><span>Entrada prevista<strong>{brl.format(terms.downPayment)}</strong></span><span>Saldo parcelado<strong>{brl.format(totals.financedAmount)}</strong></span></div>{schedule.length > 0 && <div className="negotiation-schedule"><div className="negotiation-schedule-heading"><span>Calendário previsto</span><strong>{terms.installmentCount}× a partir de {brl.format(firstInstallment)}</strong></div><ol>{schedule.map((installment) => <li key={installment.number}><span>{String(installment.number).padStart(2, "0")}</span><strong>{formatExpenseDate(installment.dueDate)}</strong><b>{brl.format(installment.amount)}</b></li>)}</ol></div>}<div className="negotiation-preview-meta"><span>Motivo: {reason || "não informado"}{reason === "Outro" && otherReason.trim() ? ` — ${otherReason.trim()}` : ""}</span><span>Pagamento: {paymentMethod}{contactName.trim() ? ` · ${contactName.trim()}` : ""}</span></div></section>}
  </div></div><footer className="entity-form-footer portfolio-wizard-footer"><div className="structure-form-validation-note"><i aria-hidden="true" /><span>Valores recalculados sem alterar as regras de validação.</span></div><button type="button" className="secondary-button button-with-icon" onClick={step === 1 ? requestClose : () => setStep((current) => Math.max(1, current - 1))}>{step === 1 ? "Cancelar" : <><ArrowRight aria-hidden="true" style={{ transform: "rotate(180deg)" }} />Voltar</>}</button><button className="primary-button button-with-icon" disabled={step === 4 && Boolean(termsError)} title={step === 4 && termsError ? termsError : undefined}>{step === 4 ? <><CircleCheck aria-hidden="true" />{negotiation ? "Salvar nova versão" : "Confirmar negociação"}</> : <>Continuar<ArrowRight aria-hidden="true" /></>}</button></footer></form>
    {discardDialog}
  </div>;
}

function ReceiptModal({ charge, onClose, onSave }: { charge: Charge; onClose: () => void; onSave: (receipt: ReceiptDraft) => void }) {
  const pendingItems = charge.items.map((item, itemIndex) => ({ item, itemIndex })).filter(({ item }) => item.amount > item.received);
  const currentBalance = chargeBalance(charge);
  const [receivedAmount, setReceivedAmount] = useState("");
  const [allocations, setAllocations] = useState(pendingItems.map(() => 0));
  const [receiptDate, setReceiptDate] = useState(DEMO_DATE_ISO);
  const [creditDate, setCreditDate] = useState(DEMO_DATE_ISO);
  const [paymentMethod, setPaymentMethod] = useState("Pix");
  const [financialAccount, setFinancialAccount] = useState(FINANCIAL_ACCOUNT_OPTIONS[0]);
  const [reference, setReference] = useState("");
  const [discount, setDiscount] = useState("");
  const [interest, setInterest] = useState("");
  const [thirdPartyPayer, setThirdPartyPayer] = useState("");
  const [proofName, setProofName] = useState("");
  const [proofFiles, setProofFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const stepDescriptions = [
    "Informe o valor recebido, os ajustes e a comprovação.",
    "Revise a distribuição do valor entre os itens da cobrança.",
  ];
  const { onFormChange, requestClose, discardDialog } = useDiscardGuard(onClose, "Os dados do recebimento não serão salvos.");
  const receivedValue = Number(receivedAmount);
  const discountValue = Number(discount || 0);
  const interestValue = Number(interest || 0);
  const principalToSettle = receivedValue + discountValue - interestValue;
  const allocationTotal = allocations.reduce((sum, value) => sum + Number(value || 0), 0);
  const invalidAllocation = allocations.some((value, index) => value < 0 || value > pendingItems[index].item.amount - pendingItems[index].item.received);
  const receiptError = receivedAmount === "" ? ""
    : !Number.isFinite(receivedValue) || receivedValue <= 0 ? "Informe um valor recebido maior que zero."
    : discountValue < 0 || interestValue < 0 ? "Desconto e acréscimo não podem ser negativos."
    : principalToSettle <= 0 ? "Os ajustes resultam em uma baixa inválida."
    : principalToSettle > currentBalance ? `O valor liquidado não pode superar o saldo de ${brl.format(currentBalance)}.`
    : invalidAllocation ? "A distribuição não pode superar o saldo de nenhum item."
    : allocationTotal <= 0 ? "Distribua um valor maior que zero entre os itens."
    : allocationTotal > currentBalance ? `O total distribuído não pode superar o saldo de ${brl.format(currentBalance)}.`
    : Math.abs(allocationTotal - principalToSettle) > 0.009 ? "A soma distribuída deve ser igual ao valor liquidado após os ajustes."
    : "";
  const canConfirm = receivedAmount !== "" && allocationTotal > 0 && allocationTotal <= currentBalance && !receiptError;
  const canAdvance = receivedAmount !== "" && Number.isFinite(receivedValue) && receivedValue > 0
    && discountValue >= 0 && interestValue >= 0
    && Number.isFinite(principalToSettle) && principalToSettle > 0 && principalToSettle <= currentBalance;
  const distributeAmount = (amount: number) => {
    let remainingCents = Math.round(Math.max(0, Math.min(amount, currentBalance)) * 100);
    return pendingItems.map(({ item }) => {
      const itemBalanceCents = Math.round((item.amount - item.received) * 100);
      const allocatedCents = Math.min(remainingCents, itemBalanceCents);
      remainingCents -= allocatedCents;
      return allocatedCents / 100;
    });
  };
  const changeReceivedAmount = (value: string) => {
    const amount = Number(value) + discountValue - interestValue;
    setReceivedAmount(value);
    setAllocations(value === "" || !Number.isFinite(amount) ? pendingItems.map(() => 0) : distributeAmount(amount));
  };
  const changeAdjustment = (kind: "discount" | "interest", value: string) => {
    const nextDiscount = kind === "discount" ? Number(value || 0) : discountValue;
    const nextInterest = kind === "interest" ? Number(value || 0) : interestValue;
    if (kind === "discount") setDiscount(value); else setInterest(value);
    const amount = Number(receivedAmount || 0) + nextDiscount - nextInterest;
    setAllocations(receivedAmount === "" || !Number.isFinite(amount) ? pendingItems.map(() => 0) : distributeAmount(amount));
  };
  const handleReceiptSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 1) {
      if (canAdvance) { setAllocations(distributeAmount(principalToSettle)); setStep(2); }
      return;
    }
    if (!canConfirm) return;
    onSave({
      id: `REC-${charge.id.replace(/\D/g, "")}-${String(receivedTotal(charge) + receivedValue).replace(/\D/g, "")}`,
      chargeId: charge.id,
      receiptDate,
      creditDate,
      amount: receivedValue,
      discount: discountValue,
      interest: interestValue,
      paymentMethod,
      financialAccount,
      reference,
      thirdPartyPayer,
      proofName,
      proofFile: proofFiles[0],
      note,
      allocations: allocations.map((amount, index) => ({ itemIndex: pendingItems[index].itemIndex, amount })).filter((allocation) => allocation.amount > 0),
    });
  };
  return <div className="modal-layer" role="dialog" aria-modal="true" aria-label="Registrar recebimento"><button type="button" className="drawer-backdrop" onClick={requestClose} aria-label="Fechar formulário" /><form className="receipt-modal entity-modal entity-receipt-modal entity-wizard-modal allocation-modal" onSubmit={handleReceiptSubmit} onChange={onFormChange}><header className="entity-form-hero"><span className="entity-form-mark" aria-hidden="true">RE</span><div><h2>Registrar recebimento</h2><span>{stepDescriptions[step - 1]}</span></div><b>Baixa manual</b><button type="button" className="close-button" onClick={requestClose} aria-label="Fechar formulário"><X aria-hidden="true" /></button></header><nav className="portfolio-form-progress" aria-label={`Etapa ${step} de 2`} role="progressbar" aria-valuemin={1} aria-valuemax={2} aria-valuenow={step}>{stepDescriptions.map((_, index) => <span key={index} aria-label={`Etapa ${index + 1}`} className={index + 1 <= step ? "is-complete" : ""} aria-current={index + 1 === step ? "step" : undefined} />)}</nav><div className="entity-modal-body receipt-wizard-body">
    <div className="receipt-summary"><div><span>Valor da cobrança</span><strong>{brl.format(chargeTotal(charge))}</strong></div><div><span>Já recebido</span><strong>{brl.format(receivedTotal(charge))}</strong></div><div><span>Saldo atual</span><strong>{brl.format(currentBalance)}</strong></div></div><InlineFieldError message={receiptError} />
    {step === 1 && <>
    <section className="receipt-form-section"><div className="section-title"><h3>Dados do recebimento</h3><span>Informações para conciliação e auditoria</span></div><div className="form-grid"><label>Data do recebimento<input type="date" value={receiptDate} onChange={(event) => setReceiptDate(event.target.value)} required /></label><label>Data do crédito<input type="date" value={creditDate} onChange={(event) => setCreditDate(event.target.value)} required /></label><label>Valor recebido<input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0,00" value={receivedAmount} onChange={(event) => changeReceivedAmount(event.target.value)} required autoFocus /></label><label>Forma de pagamento<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} required>{PAYMENT_METHOD_OPTIONS.map((method) => <option key={method}>{method}</option>)}</select></label><label>Conta financeira<select value={financialAccount} onChange={(event) => setFinancialAccount(event.target.value)} required>{FINANCIAL_ACCOUNT_OPTIONS.map((account) => <option key={account}>{account}</option>)}</select></label><label>Identificador / referência<input value={reference} placeholder="NSU, E2E do Pix ou código bancário" onChange={(event) => setReference(event.target.value)} /></label></div></section>
    <section className="receipt-form-section"><div className="section-title"><h3>Ajustes</h3><span>O valor liquidado será distribuído nos itens</span></div><div className="form-grid"><label>Desconto concedido<input type="number" min="0" step="0.01" value={discount} placeholder="0,00" onChange={(event) => changeAdjustment("discount", event.target.value)} /></label><label>Juros / acréscimo<input type="number" min="0" step="0.01" value={interest} placeholder="0,00" onChange={(event) => changeAdjustment("interest", event.target.value)} /></label></div><div className="receipt-adjustment-total"><span>Valor liquidado na cobrança</span><strong>{brl.format(Number.isFinite(principalToSettle) ? Math.max(0, principalToSettle) : 0)}</strong></div></section>
    <section className="receipt-form-section"><div className="section-title"><h3>Comprovação e observações</h3><span>Campos complementares</span></div><div className="form-grid"><label>Pagador diferente do locatário<input value={thirdPartyPayer} placeholder="Nome ou documento, se aplicável" onChange={(event) => setThirdPartyPayer(event.target.value)} /></label><FileField label="Comprovante" optional accept=".pdf,.jpg,.jpeg,.png" value={proofName ? [proofName] : []} onChange={(names) => setProofName(names[0] ?? "")} onFilesChange={setProofFiles} /><label className="full-field">Observação<textarea placeholder="Ex.: pagamento parcial, complemento..." rows={3} value={note} onChange={(event) => setNote(event.target.value)} /></label></div></section>
    </>}
    {step === 2 && <>
    <section className="allocation-block"><div className="section-title"><h3>Revisão da distribuição</h3><span>Ajuste quanto cada item recebe · {brl.format(principalToSettle)} a liquidar</span></div>{pendingItems.map(({ item }, index) => <label className="allocation-row" key={`${item.name}-${index}`}><span><strong>{item.name}</strong><small>Saldo {brl.format(item.amount - item.received)}</small></span><input aria-label={`Valor para ${item.name}`} type="number" min="0" step="0.01" max={item.amount - item.received} placeholder="0,00" value={allocations[index] || ""} onChange={(event) => setAllocations((values) => values.map((value, position) => position === index ? Number(event.target.value) : value))} /></label>)}<div className="allocation-total"><span>Total distribuído</span><strong>{brl.format(allocationTotal)}</strong></div></section>
    <div className="receipt-adjustment-total"><span>Valor liquidado na cobrança</span><strong>{brl.format(Math.max(0, principalToSettle))}</strong></div>
    <div className="post-balance"><span>Saldo após esta baixa</span><strong>{brl.format(Math.max(0, currentBalance - allocationTotal))}</strong></div>
    <aside className="receipt-review" role="status"><span aria-hidden="true"><Check /></span><div><strong>Confira antes de confirmar</strong><p>{brl.format(receivedValue)} recebido via {paymentMethod}, liquidando {brl.format(allocationTotal)} em {allocations.filter((value) => value > 0).length} {allocations.filter((value) => value > 0).length === 1 ? "item" : "itens"}. O saldo ficará em {brl.format(Math.max(0, currentBalance - allocationTotal))}.</p></div></aside>
    </>}
  </div><footer className="entity-form-footer portfolio-wizard-footer">{step === 1 ? <button type="button" className="secondary-button button-with-icon" onClick={requestClose}>Cancelar</button> : <button type="button" className="secondary-button button-with-icon" onClick={() => setStep(1)}><ArrowRight aria-hidden="true" style={{ transform: "rotate(180deg)" }} />Voltar aos dados</button>}<button className="primary-button button-with-icon" disabled={step === 1 ? !canAdvance : !canConfirm}>{step === 1 ? <>Continuar<ArrowRight aria-hidden="true" /></> : <><CircleCheck aria-hidden="true" />Confirmar recebimento</>}</button></footer></form>
    {discardDialog}
  </div>;
}

function ModalHeader({ eyebrow, title, onClose }: { eyebrow: string; title: string; onClose: () => void }) { return <header><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div><button type="button" className="close-button" onClick={onClose} aria-label="Fechar"><X aria-hidden="true" /></button></header>; }
function ModalFooter({ onClose, action, pending = false, disabled = false, disabledReason }: { onClose: () => void; action: string; pending?: boolean; disabled?: boolean; disabledReason?: string }) { return <footer className="entity-form-footer"><div><span aria-hidden="true"><Check /></span><p><strong>Cadastro protegido</strong><small>Os campos obrigatórios são validados antes de salvar.</small></p></div><button type="button" className="secondary-button" onClick={onClose} disabled={pending}>Cancelar</button><button className="primary-button button-with-icon" disabled={pending || disabled} aria-busy={pending} title={disabled ? disabledReason : undefined}>{pending ? <><span className="spinner button-spinner" aria-hidden="true" />Salvando…</> : <><CircleCheck aria-hidden="true" />{action}</>}</button></footer>; }

function EntityFormSection({ index, title, description, children, className = "", hidden = false, hideHeader = false }: { index: string; title: string; description: string; children: ReactNode; className?: string; hidden?: boolean; hideHeader?: boolean }) {
  return <section className={`entity-form-section full-field ${className}`} hidden={hidden}>{!hideHeader && <header><span>{index}</span><div><h3>{title}</h3><p>{description}</p></div></header>}<div className="entity-form-section-fields">{children}</div></section>;
}

function EntityForm({ kind, portfolio, property, unit, tenant, documents: initialDocuments = [], categorizedDocuments: initialCategorizedDocuments = createEmptyCategorizedDocuments(), chargeSourceContract, portfolioOptions, propertyOptions, unitOptions, tenantOptions, agencyOptions, contractOptions, chargeOptions, supplierOptions = [], onClose, onSave }: { kind: Exclude<FormKind, null>; portfolio?: Portfolio | null; property?: Property | null; unit?: Unit | null; tenant?: Tenant | null; documents?: LocalDocument[]; categorizedDocuments?: CategorizedDocuments; chargeSourceContract?: Contract | null; portfolioOptions: Portfolio[]; propertyOptions: Property[]; unitOptions: Unit[]; tenantOptions: Tenant[]; agencyOptions: RealEstateAgency[]; contractOptions: Contract[]; chargeOptions: Charge[]; supplierOptions?: string[]; onClose: () => void; onSave: (data: FormData, documents?: FormDocuments) => void | Promise<void> }) {
  const initialUnitType = unit?.unitType || UNIT_TYPE_OPTIONS.find((type) => unit?.name.startsWith(`${type.replace(" comercial", "")} `)) || "Sala comercial";
  const initialUnitCode = unit?.code ?? unit?.name.replace(new RegExp(`^${initialUnitType.replace(" comercial", "")}\\s+`, "i"), "") ?? "";
  const initialChargeContract = chargeSourceContract ?? contractOptions[0];
  const currentCompetenceInput = currentMonthInputValue();
  const initialChargeCompetence = initialChargeContract?.startIso?.slice(0, 7);
  const defaultChargeCompetence = initialChargeCompetence && initialChargeCompetence > currentCompetenceInput ? initialChargeCompetence : currentCompetenceInput;
  const baseConfig = {
    portfolio: ["Estrutura patrimonial", "Nova Carteira", "Salvar carteira"], property: ["Estrutura patrimonial", "Novo imóvel", "Salvar imóvel"], unit: ["Estrutura locável", "Nova unidade", "Salvar unidade"], tenant: ["Cadastro essencial", "Novo locatário", "Salvar locatário"], contract: ["Locação", "Novo contrato", "Salvar contrato"], charge: ["Inclusão manual", "Nova cobrança", "Salvar cobrança"], expense: ["Controle financeiro", "Nova despesa", "Salvar despesa"],
  }[kind];
  const config = kind === "portfolio" && portfolio ? [baseConfig[0], `Editar ${portfolio.name}`, "Salvar alterações"] : kind === "property" && property ? [baseConfig[0], `Editar ${property.name}`, "Salvar alterações"] : kind === "unit" && unit ? [baseConfig[0], `Editar ${unit.name}`, "Salvar alterações"] : kind === "tenant" && tenant ? [baseConfig[0], `Editar ${tenant.name}`, "Salvar alterações"] : baseConfig;
  const presentation = {
    portfolio: { mark: "CA", label: "Organização patrimonial", description: "Centralize a titularidade e a estrutura que reúne imóveis e unidades." },
    property: { mark: "IM", label: "Ativo imobiliário", description: "Identifique o empreendimento e mantenha seu acervo documental organizado." },
    unit: { mark: "UN", label: "Estrutura locável", description: "Cadastre o espaço, sua metragem e a disponibilidade para locação." },
    tenant: { mark: "LO", label: "Relacionamento", description: "Registre a pessoa ou empresa que poderá ser vinculada aos contratos." },
    contract: { mark: "CT", label: "Instrumento de locação", description: "Conecte patrimônio, locatário, vigência e condições financeiras." },
    charge: { mark: "CO", label: "Gestão de recebíveis", description: "Gere uma competência e confira cada item antes da inclusão." },
    expense: { mark: "DE", label: "Compromisso financeiro", description: "Registre origem, vencimento, valor e situação da obrigação." },
  }[kind];
  const [portfolioOwnerType, setPortfolioOwnerType] = useState<Tenant["type"]>(documentDigits(portfolio?.document ?? "").length === 11 ? "PF" : "PJ");
  const [portfolioDocument, setPortfolioDocument] = useState(withoutPlaceholder(portfolio?.document));
  const [portfolioStep, setPortfolioStep] = useState(1);
  const [portfolioReview, setPortfolioReview] = useState<Record<string, string>>({});
  const [propertyStep, setPropertyStep] = useState(1);
  const [propertyReview, setPropertyReview] = useState<Record<string, string>>({});
  const [unitStep, setUnitStep] = useState(1);
  const [unitReview, setUnitReview] = useState<Record<string, string>>({});
  const [tenantStep, setTenantStep] = useState(1);
  const [tenantReview, setTenantReview] = useState<Record<string, string>>({});
  const [tenantType, setTenantType] = useState<Tenant["type"]>(tenant?.type ?? "PJ");
  const [tenantDocument, setTenantDocument] = useState(withoutPlaceholder(tenant?.document));
  const [tenantDocumentError, setTenantDocumentError] = useState("");
  const [contractStep, setContractStep] = useState(1);
  const [contractReview, setContractReview] = useState<Record<string, string>>({});
  const [contractPortfolio, setContractPortfolio] = useState(portfolioOptions[0]?.name ?? "");
  const [contractProperty, setContractProperty] = useState("");
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [contractStart, setContractStart] = useState("");
  const [contractRent, setContractRent] = useState("");
  const [contractAdjustmentIndex, setContractAdjustmentIndex] = useState("IPCA");
  const [contractGuaranteeType, setContractGuaranteeType] = useState("Sem garantia");
  const [contractDocumentName, setContractDocumentName] = useState("");
  const [contractDocumentFiles, setContractDocumentFiles] = useState<File[]>([]);
  const [contractRules, setContractRules] = useState<ContractChargeRule[]>([
    { name: "Aluguel", responsibility: "Locatário", calculation: "Valor fixo", amount: 0, dueRule: "Mesmo dia do aluguel", recurrence: "Mensal", proofRequired: false },
    { name: "IPTU", responsibility: "Locatário", calculation: "Valor variável", amount: 0, dueRule: "Mesmo dia do aluguel", recurrence: "Mensal", proofRequired: true },
    { name: "Condomínio", responsibility: "Locatário", calculation: "Valor variável", amount: 0, dueRule: "Conforme documento", recurrence: "Mensal", proofRequired: true },
  ]);
  const [chargeStep, setChargeStep] = useState(1);
  const [chargeReview, setChargeReview] = useState<Record<string, string>>({});
  const [chargeContractId, setChargeContractId] = useState(initialChargeContract?.id ?? "");
  const [chargeCompetence, setChargeCompetence] = useState(defaultChargeCompetence);
  const [chargeItems, setChargeItems] = useState<ChargeDraftItem[]>(() => initialChargeContract ? buildChargeItemsFromContract(initialChargeContract, defaultChargeCompetence) : []);
  const [chargeDocumentNames, setChargeDocumentNames] = useState<string[]>([]);
  const [chargeDocumentFiles, setChargeDocumentFiles] = useState<File[]>([]);
  const [chargeItemFiles, setChargeItemFiles] = useState<Record<number, File[]>>({});
  const [chargeItemsDirty, setChargeItemsDirty] = useState(false);
  const [chargeInclusionType, setChargeInclusionType] = useState("Normal");
  const [expenseStep, setExpenseStep] = useState(1);
  const [expenseReview, setExpenseReview] = useState<Record<string, string>>({});
  const [expenseAllocationType, setExpenseAllocationType] = useState("Geral da operação");
  const [expenseEntryType, setExpenseEntryType] = useState("Única");
  const [expenseAlreadyPaid, setExpenseAlreadyPaid] = useState(false);
  const [expenseAttachmentName, setExpenseAttachmentName] = useState("");
  const [expenseAttachmentFiles, setExpenseAttachmentFiles] = useState<File[]>([]);
  const [documents, setDocuments] = useState<LocalDocument[]>(initialDocuments);
  const [categorizedDocuments, setCategorizedDocuments] = useState<CategorizedDocuments>(initialCategorizedDocuments);
  const initialDocumentIds = useRef(new Set([...initialDocuments, ...flattenCategorizedDocuments(initialCategorizedDocuments)].map((document) => document.id)));
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmPrompt, setConfirmPrompt] = useState<ConfirmPrompt | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const contractProperties = propertyOptions.filter((record) => record.portfolio === contractPortfolio);
  const contractUnits = unitOptions.filter((record) => record.property === contractProperty && record.portfolio === contractPortfolio && !record.occupied);
  const selectedChargeContract = contractOptions.find((contract) => contract.id === chargeContractId);
  const chargeCompetenceParts = chargeCompetence.match(/^(\d{4})-(\d{2})$/);
  const chargeCompetenceLabel = chargeCompetenceParts ? `${chargeCompetenceParts[2]}/${chargeCompetenceParts[1]}` : "";
  const duplicateCharge = chargeCompetenceLabel ? chargeOptions.find((charge) => charge.contract === chargeContractId && charge.competence === chargeCompetenceLabel) : undefined;
  const expenseAllocationOptions = expenseAllocationType === "Carteira" ? portfolioOptions.map((record) => ({ id: record.id, name: record.name }))
    : expenseAllocationType === "Imóvel" ? propertyOptions.map((record) => ({ id: record.id, name: record.name }))
    : expenseAllocationType === "Unidade" ? unitOptions.map((record) => ({ id: record.id, name: `${record.name} · ${record.property}` }))
    : expenseAllocationType === "Contrato" ? contractOptions.map((record) => ({ id: record.id, name: `${record.id} · ${record.tenant}` }))
    : [];
  const chargeBusinessError = kind !== "charge" ? ""
    : !selectedChargeContract ? "Selecione um contrato válido para a cobrança."
    : !chargeCompetenceParts ? "Informe uma competência válida."
    : duplicateCharge && chargeInclusionType === "Normal" ? `Já existe a cobrança ${duplicateCharge.id} para ${chargeContractId} na competência ${chargeCompetenceLabel}. Escolha reemissão ou lançamento extraordinário se for uma exceção.`
    : chargeItems.length === 0 ? "Adicione ao menos um item à cobrança."
    : !chargeItems.some((item) => Number.isFinite(item.amount) && item.amount > 0) ? "A cobrança precisa ter ao menos um item com valor positivo."
    : chargeItems.some((item) => !item.name.trim() || !Number.isFinite(item.amount) || item.amount <= 0) ? "Todos os itens devem ter descrição e valor maior que zero."
    : chargeItems.some((item) => !/^\d{4}-\d{2}-\d{2}$/.test(item.due)) ? "Todos os vencimentos devem ser datas válidas."
    : "";
  const supportsDocuments = kind === "property" || kind === "unit" || kind === "tenant";
  const supportsDocumentTopics = kind === "property";
  const closeForm = () => {
    if (saving) return;
    const currentDocuments = supportsDocumentTopics ? flattenCategorizedDocuments(categorizedDocuments) : documents;
    revokeDocumentUrls(currentDocuments.filter((document) => !initialDocumentIds.current.has(document.id)));
    onClose();
  };
  const { onFormChange, requestClose, discardDialog } = useDiscardGuard(closeForm, "Os dados preenchidos neste cadastro não serão salvos.");
  const handleDocumentRemoval = (document: LocalDocument) => {
    if (!initialDocumentIds.current.has(document.id)) revokeDocumentUrls([document]);
  };
  const toggleUnit = (unitId: string) => {
    setSelectedUnits((current) => current.includes(unitId) ? current.filter((value) => value !== unitId) : [...current, unitId]);
    setFormError("");
  };
  const addContractRule = () => setContractRules((current) => [...current, { name: "Outro", responsibility: "Locatário", calculation: "Valor variável", amount: 0, dueRule: "Mesmo dia do aluguel", recurrence: "Mensal", proofRequired: false }]);
  const addChargeItem = () => {
    const selectedContract = contractOptions.find((contract) => contract.id === chargeContractId);
    setChargeItems((current) => [...current, { name: "Outro", reference: "", due: selectedContract ? contractDueDate(chargeCompetence, selectedContract.due, selectedContract.paymentReference) : "", amount: 0 }]);
    setChargeItemsDirty(true);
  };
  const guardChargeItemsReplacement = (source: "contrato" | "competência", apply: () => void) => {
    if (!chargeItemsDirty) { apply(); return; }
    setConfirmPrompt({
      title: "Substituir os itens da cobrança?",
      message: `Os itens foram editados manualmente. Trocar ${source === "contrato" ? "o contrato" : "a competência"} recria a lista a partir das regras vigentes e descarta os ajustes feitos aqui.`,
      confirmLabel: "Substituir itens",
      cancelLabel: "Manter itens atuais",
      tone: "danger",
      onConfirm: apply,
    });
  };
  const changeChargeContract = (nextContractId: string) => {
    if (nextContractId === chargeContractId) return;
    const nextContract = contractOptions.find((contract) => contract.id === nextContractId);
    if (!nextContract) return;
    guardChargeItemsReplacement("contrato", () => {
      setChargeContractId(nextContractId);
      setChargeItems(buildChargeItemsFromContract(nextContract, chargeCompetence));
      setChargeItemFiles({});
      setChargeItemsDirty(false);
    });
  };
  const changeChargeCompetence = (nextCompetence: string) => {
    if (nextCompetence === chargeCompetence) return;
    const selectedContract = contractOptions.find((contract) => contract.id === chargeContractId);
    guardChargeItemsReplacement("competência", () => {
      setChargeCompetence(nextCompetence);
      if (selectedContract) setChargeItems(buildChargeItemsFromContract(selectedContract, nextCompetence));
      setChargeItemFiles({});
      setChargeItemsDirty(false);
    });
  };
  const getTenantDocumentError = (value: string, type: Tenant["type"]) => {
    if (tenant && type === tenant.type && documentDigits(value) === documentDigits(tenant.document)) return "";
    const label = type === "PF" ? "CPF" : "CNPJ";
    const expectedLength = type === "PF" ? 11 : 14;
    if (documentDigits(value).length !== expectedLength) return `Informe um ${label} completo.`;
    if (!(type === "PF" ? hasValidCpf(value) : hasValidCnpj(value))) return `${label} inválido. Confira os dígitos.`;
    const duplicate = tenantOptions.some((record) => record.id !== tenant?.id && documentDigits(record.document) === documentDigits(value));
    return duplicate ? `${label} já cadastrado para outro locatário.` : "";
  };
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (kind === "portfolio" && portfolioStep < 3) {
      const currentSection = formRef.current?.querySelector<HTMLElement>(`.portfolio-step-${portfolioStep}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        invalidField.setAttribute("aria-describedby", "entity-form-error");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      setFormError("");
      if (portfolioStep === 2 && formRef.current) {
        const values = new FormData(formRef.current);
        setPortfolioReview(Object.fromEntries(Array.from(values.entries()).map(([key, value]) => [key, String(value)])));
      }
      setPortfolioStep((step) => Math.min(3, step + 1));
      return;
    }
    if (kind === "property" && propertyStep < 4) {
      const currentSection = formRef.current?.querySelector<HTMLElement>(`.property-step-${propertyStep}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        invalidField.setAttribute("aria-describedby", "entity-form-error");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      setFormError("");
      if (propertyStep === 3 && formRef.current) {
        const values = new FormData(formRef.current);
        setPropertyReview(Object.fromEntries(Array.from(values.entries()).map(([key, value]) => [key, String(value)])));
      }
      setPropertyStep((step) => Math.min(4, step + 1));
      return;
    }
    if (kind === "unit" && unitStep < 3) {
      const currentSection = formRef.current?.querySelector<HTMLElement>(`.unit-step-${unitStep}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        invalidField.setAttribute("aria-describedby", "entity-form-error");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      setFormError("");
      if (unitStep === 2 && formRef.current) {
        const values = new FormData(formRef.current);
        setUnitReview(Object.fromEntries(Array.from(values.entries()).map(([key, value]) => [key, String(value)])));
      }
      setUnitStep((step) => Math.min(3, step + 1));
      return;
    }
    if (kind === "tenant" && tenantStep < 4) {
      const currentSection = formRef.current?.querySelector<HTMLElement>(`.tenant-step-${tenantStep}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        invalidField.setAttribute("aria-describedby", "entity-form-error");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      if (tenantStep === 1) {
        const documentError = getTenantDocumentError(tenantDocument, tenantType);
        if (documentError) {
          setTenantDocumentError(documentError);
          formRef.current?.querySelector<HTMLElement>('[name="tenantDocument"]')?.focus();
          return;
        }
      }
      if (tenantStep === 2 && formRef.current) {
        const values = new FormData(formRef.current);
        if (!String(values.get("tenantPhone") ?? "").trim() && !String(values.get("tenantEmail") ?? "").trim()) {
          setFormError("Informe ao menos um canal de contato: telefone/WhatsApp ou e-mail.");
          return;
        }
      }
      setFormError("");
      if (tenantStep === 3 && formRef.current) {
        const values = new FormData(formRef.current);
        setTenantReview(Object.fromEntries(Array.from(values.entries()).map(([key, value]) => [key, String(value)])));
      }
      setTenantStep((step) => Math.min(4, step + 1));
      return;
    }
    if (kind === "contract" && contractStep < 5) {
      const currentSection = formRef.current?.querySelector<HTMLElement>(`.contract-step-${contractStep}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        invalidField.setAttribute("aria-describedby", "entity-form-error");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      const values = formRef.current ? new FormData(formRef.current) : null;
      if (contractStep === 1 && selectedUnits.length === 0) {
        setFormError("Selecione ao menos uma unidade pertencente ao imóvel escolhido.");
        return;
      }
      if (contractStep === 2 && values) {
        const startIso = String(values.get("contractStart") ?? "");
        const endIso = String(values.get("contractEnd") ?? "");
        if (startIso && endIso && startIso >= endIso) {
          setFormError("O fim da vigência deve ser posterior ao início do contrato.");
          return;
        }
        if (Number(values.get("contractRent")) <= 0) {
          setFormError("O aluguel base deve ser maior que zero.");
          return;
        }
      }
      if (contractStep === 3 && (contractRules.length === 0 || contractRules.some((rule) => !rule.name.trim() || (rule.calculation === "Valor fixo" && rule.name !== "Aluguel" && rule.amount <= 0)))) {
        setFormError("Revise a composição financeira: cada item precisa de categoria e valor quando for fixo.");
        return;
      }
      if (contractStep === 4 && contractGuaranteeType !== "Sem garantia" && values && !String(values.get("contractGuaranteeDetails") ?? "").trim()) {
        setFormError("Detalhe a garantia selecionada antes de continuar.");
        return;
      }
      setFormError("");
      if (contractStep === 4 && values) {
        setContractReview(Object.fromEntries(Array.from(values.entries()).map(([key, value]) => [key, String(value)])));
      }
      setContractStep((step) => Math.min(5, step + 1));
      return;
    }
    if (kind === "charge" && chargeStep < 3) {
      const currentSection = formRef.current?.querySelector<HTMLElement>(`.charge-step-${chargeStep}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        invalidField.setAttribute("aria-describedby", "entity-form-error");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      if (chargeStep === 1) {
        const step1Error = !selectedChargeContract ? "Selecione um contrato válido para a cobrança."
          : !chargeCompetenceParts ? "Informe uma competência válida."
          : duplicateCharge && chargeInclusionType === "Normal" ? `Já existe a cobrança ${duplicateCharge.id} para ${chargeContractId} na competência ${chargeCompetenceLabel}. Escolha reemissão ou lançamento extraordinário se for uma exceção.`
          : "";
        if (step1Error) {
          setFormError(step1Error);
          return;
        }
      }
      if (chargeStep === 2) {
        const step2Error = chargeItems.length === 0 ? "Adicione ao menos um item à cobrança."
          : !chargeItems.some((item) => Number.isFinite(item.amount) && item.amount > 0) ? "A cobrança precisa ter ao menos um item com valor positivo."
          : chargeItems.some((item) => !item.name.trim() || !Number.isFinite(item.amount) || item.amount <= 0) ? "Todos os itens devem ter descrição e valor maior que zero."
          : chargeItems.some((item) => !/^\d{4}-\d{2}-\d{2}$/.test(item.due)) ? "Todos os vencimentos devem ser datas válidas."
          : "";
        if (step2Error) {
          setFormError(step2Error);
          return;
        }
      }
      setFormError("");
      if (chargeStep === 2 && formRef.current) {
        const values = new FormData(formRef.current);
        setChargeReview(Object.fromEntries(Array.from(values.entries()).map(([key, value]) => [key, String(value)])));
      }
      setChargeStep((step) => Math.min(3, step + 1));
      return;
    }
    if (kind === "expense" && expenseStep < 4) {
      const currentSection = formRef.current?.querySelector<HTMLElement>(`.expense-step-${expenseStep}`);
      const invalidField = currentSection ? Array.from(currentSection.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity()) : undefined;
      if (invalidField) {
        const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
        invalidField.setAttribute("aria-invalid", "true");
        invalidField.setAttribute("aria-describedby", "entity-form-error");
        setFormError(`Revise “${fieldName}” antes de continuar.`);
        invalidField.focus();
        return;
      }
      setFormError("");
      if (expenseStep === 3 && formRef.current) {
        const values = new FormData(formRef.current);
        setExpenseReview(Object.fromEntries(Array.from(values.entries()).map(([key, value]) => [key, String(value)])));
      }
      setExpenseStep((step) => Math.min(4, step + 1));
      return;
    }
    const data = new FormData(event.currentTarget);
    if (kind === "portfolio") {
      const documentChanged = !portfolio || documentDigits(portfolioDocument) !== documentDigits(portfolio.document);
      const documentError = documentChanged && portfolioDocument && !(portfolioOwnerType === "PF" ? hasValidCpf(portfolioDocument) : hasValidCnpj(portfolioDocument));
      if (documentError) {
        setFormError(`Informe um ${portfolioOwnerType === "PF" ? "CPF" : "CNPJ"} válido para o titular.`);
        return;
      }
    }
    if (kind === "tenant") {
      const documentError = getTenantDocumentError(tenantDocument, tenantType);
      if (documentError) {
        setTenantDocumentError(documentError);
        setTenantStep(1);
        setFormError(documentError);
        return;
      }
      if (!String(data.get("tenantPhone") ?? "").trim() && !String(data.get("tenantEmail") ?? "").trim()) {
        setTenantStep(2);
        setFormError("Informe ao menos um canal de contato: telefone/WhatsApp ou e-mail.");
        return;
      }
    }
    if (kind === "charge" && chargeBusinessError) {
      setFormError(chargeBusinessError);
      return;
    }
    const invalidField = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")).find((field) => !field.checkValidity());
    if (invalidField) {
      const fieldName = invalidField.closest("label")?.childNodes[0]?.textContent?.trim() || "campo obrigatório";
      invalidField.setAttribute("aria-invalid", "true");
      invalidField.setAttribute("aria-describedby", "entity-form-error");
      setFormError(`Revise “${fieldName}” antes de salvar.`);
      invalidField.focus();
      return;
    }
    if (kind === "contract" && selectedUnits.length === 0) {
      setFormError("Selecione ao menos uma unidade pertencente ao imóvel escolhido.");
      return;
    }
    if (kind === "contract") {
      const startIso = String(data.get("contractStart") ?? "");
      const endIso = String(data.get("contractEnd") ?? "");
      if (startIso >= endIso) {
        setFormError("O fim da vigência deve ser posterior ao início do contrato.");
        return;
      }
      if (Number(data.get("contractRent")) <= 0) {
        setFormError("O aluguel base deve ser maior que zero.");
        return;
      }
      if (contractGuaranteeType !== "Sem garantia" && !String(data.get("contractGuaranteeDetails") ?? "").trim()) {
        setFormError("Detalhe a garantia selecionada antes de salvar o contrato.");
        return;
      }
      if (contractRules.length === 0 || contractRules.some((rule) => !rule.name.trim() || (rule.calculation === "Valor fixo" && rule.name !== "Aluguel" && rule.amount <= 0))) {
        setFormError("Revise a composição financeira: cada item precisa de categoria e valor quando for fixo.");
        return;
      }
      data.set("contractRulesJson", JSON.stringify(contractRules.map((rule) => rule.name === "Aluguel" ? { ...rule, amount: Number(data.get("contractRent")) } : rule)));
      data.set("contractDocumentName", contractDocumentName);
    }
    if (kind === "charge") data.set("chargeItemsJson", JSON.stringify(chargeItems));
    if (kind === "expense") data.set("expenseAttachmentName", expenseAttachmentName);
    if (!navigator.onLine) {
      setFormError("Não foi possível salvar sem conexão. Reconecte e tente novamente.");
      return;
    }
    setFormError("");
    setSaving(true);
    window.setTimeout(async () => {
      try {
        const linkedUploads: PendingLinkedUploads | undefined = kind === 'contract' ? { contractFiles: contractDocumentFiles } : kind === 'charge' ? { chargeFiles: chargeDocumentFiles, chargeItemFiles } : kind === 'expense' ? { expenseFiles: expenseAttachmentFiles } : undefined;
        await onSave(data, supportsDocumentTopics ? categorizedDocuments : supportsDocuments ? documents : linkedUploads);
      } catch (error) {
        setSaving(false);
        setFormError(error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente.");
      }
    }, 450);
  };
  const clearFieldError = (event: FormEvent<HTMLFormElement>) => {
    const field = event.target;
    if (field instanceof HTMLElement && field.hasAttribute("aria-invalid")) {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
    }
    if (formError) setFormError("");
  };
  const portfolioStepDescriptions = [
    "Defina o nome da carteira, informe o titular e valide seus dados cadastrais.",
    "Complete a administração e deixe tudo organizado.",
    "Confira os dados antes de criar a carteira.",
  ];
  const propertyStepDescriptions = [
    "Identifique o imóvel e vincule-o à carteira correta.",
    "Informe o endereço e facilite a localização do imóvel.",
    "Complete os dados registrais e a administração.",
    "Confira os dados antes de criar o imóvel.",
  ];
  const unitStepDescriptions = [
    "Vincule a unidade ao imóvel e defina seu tipo e código.",
    "Informe as características cadastrais e anexe os documentos da unidade.",
    "Confira os dados antes de criar a unidade.",
  ];
  const tenantStepDescriptions = [
    "Informe o tipo de pessoa, o nome e o documento do locatário.",
    "Registre os canais de contato e a imobiliária responsável.",
    "Complete o endereço de cobrança e anexe os documentos.",
    "Confira os dados antes de criar o locatário.",
  ];
  const contractStepDescriptions = [
    "Vincule carteira, imóvel, unidades disponíveis e locatário.",
    "Defina a vigência e as condições financeiras da locação.",
    "Ajuste o reajuste, os encargos e a composição das cobranças.",
    "Registre a garantia e anexe o instrumento contratual.",
    "Confira os dados antes de criar o contrato.",
  ];
  const chargeStepDescriptions = [
    "Selecione o contrato, a competência e o tipo de lançamento.",
    "Monte a composição da cobrança item a item.",
    "Confira os dados antes de incluir a cobrança.",
  ];
  const expenseStepDescriptions = [
    "Vincule o fornecedor, a categoria e a alocação da despesa.",
    "Defina valor, competência e vencimento.",
    "Registre o documento, a baixa e as observações.",
    "Confira os dados antes de criar a despesa.",
  ];
  const isWizard = kind === "portfolio" || kind === "property" || kind === "unit" || kind === "tenant" || kind === "contract" || kind === "charge" || kind === "expense";
  const currentStep = kind === "portfolio" ? portfolioStep : kind === "property" ? propertyStep : kind === "unit" ? unitStep : kind === "tenant" ? tenantStep : kind === "contract" ? contractStep : kind === "charge" ? chargeStep : expenseStep;
  const currentStepDescriptions = kind === "portfolio" ? portfolioStepDescriptions : kind === "property" ? propertyStepDescriptions : kind === "unit" ? unitStepDescriptions : kind === "tenant" ? tenantStepDescriptions : kind === "contract" ? contractStepDescriptions : kind === "charge" ? chargeStepDescriptions : expenseStepDescriptions;
  const wizardStep = currentStep;
  const wizardFinalStep = kind === "contract" ? 5 : kind === "property" || kind === "tenant" || kind === "expense" ? 4 : 3;
  const wizardEntityLabel = kind === "portfolio" ? "carteira" : kind === "property" ? "imóvel" : kind === "unit" ? "unidade" : kind === "tenant" ? "locatário" : kind === "contract" ? "contrato" : kind === "charge" ? "cobrança" : "despesa";
  const setWizardStep = kind === "portfolio" ? setPortfolioStep : kind === "property" ? setPropertyStep : kind === "unit" ? setUnitStep : kind === "tenant" ? setTenantStep : kind === "contract" ? setContractStep : kind === "charge" ? setChargeStep : setExpenseStep;
  const portfolioReviewLabel = portfolioReview.portfolioOwnerType === "PF" ? "Pessoa física" : "Pessoa jurídica";
  const portfolioReviewValue = (value: string | undefined, fallback = "Não informado") => value?.trim() || fallback;
  const propertyReviewValue = (value: string | undefined, fallback = "Não informado") => value?.trim() || fallback;
  const unitReviewValue = (value: string | undefined, fallback = "Não informado") => value?.trim() || fallback;
  const tenantReviewValue = (value: string | undefined, fallback = "Não informado") => value?.trim() || fallback;
  const tenantReviewLabel = tenantReview.tenantType === "PF" ? "Pessoa física" : "Pessoa jurídica";
  const tenantReviewAgency = agencyOptions.find((agency) => agency.id === tenantReview.tenantResponsibleAgency);
  const tenantReviewHasBilling = ["tenantBillingStreet", "tenantBillingCity", "tenantBillingCep", "tenantBillingDistrict"].some((key) => tenantReview[key]?.trim());
  const tenantReviewBillingAddress = tenantReviewHasBilling
    ? [
      tenantReview.tenantBillingStreet?.trim() && `${tenantReview.tenantBillingStreet.trim()}${tenantReview.tenantBillingNumber?.trim() ? `, ${tenantReview.tenantBillingNumber.trim()}` : ""}${tenantReview.tenantBillingComplement?.trim() ? `, ${tenantReview.tenantBillingComplement.trim()}` : ""}`,
      tenantReview.tenantBillingDistrict?.trim(),
      tenantReview.tenantBillingCity?.trim() && tenantReview.tenantBillingState?.trim() ? `${tenantReview.tenantBillingCity.trim()}/${tenantReview.tenantBillingState.trim()}` : tenantReview.tenantBillingCity?.trim() || tenantReview.tenantBillingState?.trim(),
      tenantReview.tenantBillingCep?.trim(),
    ].filter(Boolean).join(" · ")
    : tenant?.billingAddress ?? "";
  const contractReviewValue = (value: string | undefined, fallback = "Não informado") => value?.trim() || fallback;
  const contractReviewTenant = tenantOptions.find((record) => record.id === contractReview.contractTenant);
  const contractReviewUnitNames = selectedUnits.map((id) => unitOptions.find((record) => record.id === id)?.name).filter(Boolean).join(", ");
  const chargeReviewValue = (value: string | undefined, fallback = "Não informado") => value?.trim() || fallback;
  const chargeReviewTotal = chargeItems.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0);
  const expenseReviewValue = (value: string | undefined, fallback = "Não informado") => value?.trim() || fallback;
  type StructureFormKind = "portfolio" | "property" | "unit" | "tenant" | "contract" | "charge" | "expense";
  const structureFormPresentation: Record<StructureFormKind, { eyebrow: string; railDescription: string; stepTitles: string[]; stepHeadings: string[]; stepLabels: string[]; stepMeta: string[] }> = {
    portfolio: {
      eyebrow: "Estrutura patrimonial",
      railDescription: "Três etapas para organizar a carteira e sua administração.",
      stepTitles: ["Identificação da carteira", "Administração da carteira", "Revisão da carteira"],
      stepHeadings: ["Como esta carteira será identificada?", "Quem acompanhará esta carteira?", "Confira antes de salvar"],
      stepLabels: ["Identificação", "Administração", "Revisão"],
      stepMeta: ["Titularidade", "Dados opcionais", "Conferência final"],
    },
    property: {
      eyebrow: "Ativo imobiliário",
      railDescription: "Quatro etapas para estruturar o ativo com segurança.",
      stepTitles: ["Identificação do imóvel", "Localização do imóvel", "Registros e administração", "Revisão do imóvel"],
      stepHeadings: ["Qual imóvel fará parte do portfólio?", "Onde este imóvel acontece?", "Complete os dados do ativo", "Confira antes de salvar"],
      stepLabels: ["Identificação", "Localização", "Registros", "Revisão"],
      stepMeta: ["Vínculo patrimonial", "Endereço cadastral", "Dados opcionais", "Conferência final"],
    },
    unit: {
      eyebrow: "Espaço locável",
      railDescription: "Três etapas para vincular e caracterizar a unidade.",
      stepTitles: ["Vínculo e identificação", "Características da unidade", "Revisão da unidade"],
      stepHeadings: ["Onde esta unidade está vinculada?", "Complete as características", "Confira antes de salvar"],
      stepLabels: ["Vínculo", "Características", "Revisão"],
      stepMeta: ["Imóvel e código", "Áreas e documentos", "Conferência final"],
    },
    tenant: {
      eyebrow: "Relacionamento",
      railDescription: "Quatro etapas para organizar cadastro, contato e cobrança.",
      stepTitles: ["Identificação do locatário", "Contato e administração", "Cobrança e documentos", "Revisão do locatário"],
      stepHeadings: ["Quem é este locatário?", "Como devemos entrar em contato?", "Complete o endereço de cobrança", "Confira antes de salvar"],
      stepLabels: ["Identificação", "Contato", "Cobrança", "Revisão"],
      stepMeta: ["Pessoa e documento", "Canais e imobiliária", "Endereço e anexos", "Conferência final"],
    },
    contract: {
      eyebrow: "Relação locatícia",
      railDescription: "Cinco etapas para estruturar vínculos, valores e condições do contrato.",
      stepTitles: ["Vínculos do contrato", "Vigência e valores", "Reajuste e composição", "Garantia e documentos", "Revisão do contrato"],
      stepHeadings: ["O que este contrato conecta?", "Defina vigência e condições financeiras", "Configure reajuste e composição", "Formalize garantia e documentos", "Confira antes de salvar"],
      stepLabels: ["Vínculos", "Condições", "Composição", "Garantia", "Revisão"],
      stepMeta: ["Ativos e locatário", "Prazos e pagamento", "Regras financeiras", "Documento e observações", "Conferência final"],
    },
    charge: {
      eyebrow: "Gestão de recebíveis",
      railDescription: "Três etapas para vincular, compor e revisar a cobrança.",
      stepTitles: ["Origem da cobrança", "Composição da cobrança", "Revisão da cobrança"],
      stepHeadings: ["De onde vem este recebível?", "Quais valores formam a cobrança?", "Confira antes de incluir"],
      stepLabels: ["Origem", "Composição", "Revisão"],
      stepMeta: ["Contrato e competência", "Itens e documentos", "Conferência final"],
    },
    expense: {
      eyebrow: "Gestão de desembolsos",
      railDescription: "Quatro etapas para classificar, programar e revisar a despesa.",
      stepTitles: ["Origem da despesa", "Condições financeiras", "Documento e pagamento", "Revisão da despesa"],
      stepHeadings: ["De onde nasce esta obrigação?", "Quando e como este valor vence?", "Quais registros acompanham a despesa?", "Confira antes de criar"],
      stepLabels: ["Origem", "Condições", "Documento", "Revisão"],
      stepMeta: ["Fornecedor e categoria", "Valor e vencimento", "Documento e baixa", "Conferência final"],
    },
  };
  const structureLayout = ["portfolio", "property", "unit", "tenant", "contract", "charge", "expense"].includes(kind) ? structureFormPresentation[kind as StructureFormKind] : undefined;
  const structureFormStyle = structureLayout ? ({ "--structure-step-count": structureLayout.stepLabels.length } as CSSProperties) : undefined;
  return <div className="modal-layer" role="dialog" aria-modal="true" aria-label={config[1]}><button type="button" className="drawer-backdrop" onClick={requestClose} aria-label="Fechar formulário" /><form ref={formRef} className={`receipt-modal entity-modal entity-${kind}-modal${isWizard ? " entity-wizard-modal" : ""}${structureLayout ? " entity-structure-modal" : ""}`} noValidate onSubmit={handleSubmit} onInputCapture={clearFieldError} onChange={onFormChange}>{structureLayout && <aside className="structure-form-rail" aria-label={`Etapas do cadastro de ${wizardEntityLabel}`} style={structureFormStyle}><div className="structure-form-rail-brand"><span aria-hidden="true">L·R</span><strong>Cadastro guiado</strong></div><div className="structure-form-rail-title"><p>{structureLayout.eyebrow}</p><h2>{config[1]}</h2><span>{structureLayout.railDescription}</span></div><ol>{structureLayout.stepLabels.map((label, index) => { const step = index + 1; const state = step < currentStep ? "is-done" : step === currentStep ? "is-active" : ""; return <li className={state} key={label} aria-current={step === currentStep ? "step" : undefined}><i aria-hidden="true" /><strong>{label}</strong><small>{step < currentStep ? "Concluída" : step === currentStep ? `Etapa atual · ${step} de ${structureLayout.stepLabels.length}` : structureLayout.stepMeta[index]}</small></li>; })}</ol><p className="structure-form-rail-note">Os dados preenchidos permanecem no formulário enquanto você avança ou retorna entre etapas.</p></aside>}<header className="entity-form-hero"><span className="entity-form-mark" aria-hidden="true">{presentation.mark}</span><div>{!isWizard && <p>{presentation.label}</p>}<h2>{structureLayout ? structureLayout.stepTitles[currentStep - 1] : config[1]}</h2><span>{isWizard ? currentStepDescriptions[currentStep - 1] : presentation.description}</span></div><b>{portfolio || property || unit || tenant ? "Modo de edição" : "Novo cadastro"}</b><button type="button" className="close-button" onClick={requestClose} aria-label="Fechar formulário"><X aria-hidden="true" /></button></header>{isWizard && <nav className="portfolio-form-progress" aria-label={`Progresso do cadastro de ${wizardEntityLabel}`} role="progressbar" aria-valuemin={1} aria-valuemax={currentStepDescriptions.length} aria-valuenow={currentStep}>{currentStepDescriptions.map((_, index) => <span key={index} aria-label={`Etapa ${index + 1}`} className={index + 1 <= currentStep ? "is-complete" : ""} aria-current={index + 1 === currentStep ? "step" : undefined} />)}</nav>}<div className="entity-modal-body">{structureLayout && <header className="structure-form-step-intro"><p>{String(currentStep).padStart(2, "0")} · {structureLayout.stepLabels[currentStep - 1]}</p><h3>{structureLayout.stepHeadings[currentStep - 1]}</h3><span>{currentStepDescriptions[currentStep - 1]}</span></header>}<InlineFieldError message={formError || (kind === "charge" && chargeStep > 1 ? chargeBusinessError : "")} /><div className="form-grid entity-grid">
    {kind === "portfolio" && <>
      {portfolio && <MissingDataNotice entidade="carteiras" id={portfolio.databaseId} />}
      <EntityFormSection index="01" title="Identificação e titularidade" description="Informe o nome da carteira e os dados do titular." className="portfolio-step portfolio-step-1" hidden={portfolioStep !== 1} hideHeader><label className="full-field">Nome da carteira<span className="portfolio-input-control"><input name="portfolioName" placeholder="Ex.: Carteira Atlas" defaultValue={portfolio?.name ?? ""} required /><BriefcaseBusiness aria-hidden="true" /></span></label><label>Tipo de titular<span className="portfolio-input-control"><select name="portfolioOwnerType" value={portfolioOwnerType} onChange={(event) => { const type = event.target.value as Tenant["type"]; setPortfolioOwnerType(type); setPortfolioDocument(maskTenantDocument(portfolioDocument, type)); }}><option value="PJ">Pessoa jurídica</option><option value="PF">Pessoa física</option></select><Landmark aria-hidden="true" /></span></label><label>Titular<span className="portfolio-input-control"><input name="portfolioHolder" placeholder="Razão social ou nome" defaultValue={portfolio?.holder ?? ""} required /><UsersRound aria-hidden="true" /></span></label><label className="full-field">{portfolioOwnerType === "PJ" ? "CNPJ" : "CPF"} do titular<span className="portfolio-input-control"><input name="portfolioDocument" inputMode="numeric" value={portfolioDocument} onChange={(event) => setPortfolioDocument(maskTenantDocument(event.target.value, portfolioOwnerType))} placeholder={portfolioOwnerType === "PJ" ? "00.000.000/0000-00" : "000.000.000-00"} required /><FileSignature aria-hidden="true" /></span></label></EntityFormSection>
      <EntityFormSection index="02" title="Administração (opcional)" description="Estas informações podem ser preenchidas depois." className="portfolio-step portfolio-step-2" hidden={portfolioStep !== 2} hideHeader><label className="full-field">Gestor responsável<span className="portfolio-input-control"><select name="portfolioManager" defaultValue={portfolio?.manager ?? ""}><option value="">Não definido</option>{MANAGER_OPTIONS.map((manager) => <option key={manager}>{manager}</option>)}</select><UsersRound aria-hidden="true" /></span></label><label>Descrição<span className="portfolio-input-control"><textarea name="portfolioDescription" rows={4} placeholder="Objetivo e escopo desta carteira" defaultValue={portfolio?.description ?? ""} /><ClipboardList aria-hidden="true" /></span></label><label>Observações internas<span className="portfolio-input-control"><textarea name="portfolioNotes" rows={4} defaultValue={portfolio?.notes ?? ""} /><FileSignature aria-hidden="true" /></span></label></EntityFormSection>
      {portfolioStep === 3 && <section className="portfolio-review-screen full-field" aria-labelledby="portfolio-review-title"><header><p className="eyebrow">Validação dos dados</p><h3 id="portfolio-review-title">Confira sua carteira antes de criar</h3><p>Revise as informações e volte a qualquer etapa para corrigir o que for necessário.</p></header><div className="portfolio-review-grid"><div><div><span>Identificação</span><strong>{portfolioReviewValue(portfolioReview.portfolioName)}</strong></div><button type="button" className="portfolio-review-edit" onClick={() => setPortfolioStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Titularidade</span><strong>{portfolioReviewValue(portfolioReview.portfolioHolder)}</strong><small>{portfolioReviewLabel} · {portfolioReviewValue(portfolioReview.portfolioDocument)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setPortfolioStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Administração</span><strong>{portfolioReviewValue(portfolioReview.portfolioManager, "Não definido")}</strong><small>Descrição: {portfolioReviewValue(portfolioReview.portfolioDescription, "Não informada")}</small><small>Observações: {portfolioReviewValue(portfolioReview.portfolioNotes, "Não informadas")}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setPortfolioStep(2)}><PencilLine aria-hidden="true" />Editar</button></div></div></section>}
    </>}
    {kind === "property" && <>
      {property && <MissingDataNotice entidade="imoveis" id={property.databaseId} />}
      <EntityFormSection index="01" title="Identificação do imóvel" description="Todos os campos desta seção são obrigatórios." className="property-step property-step-1" hidden={propertyStep !== 1} hideHeader><label>Carteira<span className="portfolio-input-control"><select name="propertyPortfolio" defaultValue={property?.portfolio ?? portfolioOptions[0]?.name} required>{portfolioOptions.map((option) => <option key={option.id}>{option.name}</option>)}</select><BriefcaseBusiness aria-hidden="true" /></span></label><label>Tipo de empreendimento<span className="portfolio-input-control"><select name="propertyType" defaultValue={property?.propertyType ?? "Edifício comercial"} required>{PROPERTY_TYPE_OPTIONS.map((type) => <option key={type}>{type}</option>)}</select><Building2 aria-hidden="true" /></span></label><label className="full-field">Nome do imóvel<span className="portfolio-input-control"><input name="propertyName" placeholder="Ex.: Centro Empresarial Nexo" defaultValue={property?.name ?? ""} required /><Building2 aria-hidden="true" /></span></label></EntityFormSection>
      <EntityFormSection index="02" title="Localização" description="Informe o endereço completo. Apenas o complemento é opcional." className="property-step property-step-2" hidden={propertyStep !== 2} hideHeader><label>CEP<span className="portfolio-input-control"><input name="propertyCep" inputMode="numeric" placeholder="00000-000" defaultValue={property?.cep ?? ""} required /><MapPin aria-hidden="true" /></span></label><label>Logradouro<span className="portfolio-input-control"><input name="propertyStreet" placeholder="Rua, avenida ou rodovia" defaultValue={withoutPlaceholder(property?.street ?? property?.address)} required /><MapPin aria-hidden="true" /></span></label><label>Número<span className="portfolio-input-control"><input name="propertyNumber" placeholder="Número ou S/N" defaultValue={property?.number ?? ""} required /><KeyRound aria-hidden="true" /></span></label><label>UF<span className="portfolio-input-control"><input name="propertyState" maxLength={2} placeholder="MG" defaultValue={property?.state ?? ""} required /><Landmark aria-hidden="true" /></span></label><label>Bairro<span className="portfolio-input-control"><input name="propertyDistrict" placeholder="Ex.: Savassi" defaultValue={property?.district ?? ""} required /><MapPin aria-hidden="true" /></span></label><label>Cidade<span className="portfolio-input-control"><input name="propertyCity" placeholder="Ex.: Belo Horizonte" defaultValue={property?.city ?? ""} required /><MapPin aria-hidden="true" /></span></label><label className="full-field">Complemento (opcional)<span className="portfolio-input-control"><input name="propertyComplement" placeholder="Torre, bloco ou referência" defaultValue={property?.complement ?? ""} /><DoorOpen aria-hidden="true" /></span></label></EntityFormSection>
      <EntityFormSection index="03" title="Dados registrais e administração" description="Campos opcionais. Você pode completar estas informações depois." className="property-step property-step-3" hidden={propertyStep !== 3} hideHeader><label>Inscrição imobiliária / IPTU<span className="portfolio-input-control"><input name="propertyMunicipalRegistration" placeholder="Ex.: 123.456.789" defaultValue={property?.municipalRegistration ?? ""} /><FileSignature aria-hidden="true" /></span></label><label>Matrícula<span className="portfolio-input-control"><input name="propertyRegistryNumber" placeholder="Ex.: 45.678" defaultValue={property?.registryNumber ?? ""} /><FileSignature aria-hidden="true" /></span></label><label>Cartório de registro<span className="portfolio-input-control"><input name="propertyRegistryOffice" placeholder="Ex.: 1º Ofício de Registro de Imóveis" defaultValue={property?.registryOffice ?? ""} /><Landmark aria-hidden="true" /></span></label><label>Gestor responsável<span className="portfolio-input-control"><select name="propertyManager" defaultValue={property?.manager ?? ""}><option value="">Não definido</option>{MANAGER_OPTIONS.map((manager) => <option key={manager}>{manager}</option>)}</select><UsersRound aria-hidden="true" /></span></label><label className="full-field">Observações<span className="portfolio-input-control"><textarea name="propertyNotes" rows={3} defaultValue={property?.notes ?? ""} /><ClipboardList aria-hidden="true" /></span></label></EntityFormSection>
      {propertyStep === 4 && <section className="portfolio-review-screen full-field" aria-labelledby="property-review-title"><header><p className="eyebrow">Validação dos dados</p><h3 id="property-review-title">Confira seu imóvel antes de criar</h3><p>Revise as informações e volte a qualquer etapa para corrigir o que for necessário.</p></header><div className="portfolio-review-grid"><div><div><span>Identificação</span><strong>{propertyReviewValue(propertyReview.propertyName)}</strong><small>{propertyReviewValue(propertyReview.propertyType)} · {propertyReviewValue(propertyReview.propertyPortfolio)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setPropertyStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Localização</span><strong>{propertyReviewValue(propertyReview.propertyStreet)}, {propertyReviewValue(propertyReview.propertyNumber)}</strong><small>{propertyReviewValue(propertyReview.propertyDistrict)} · {propertyReviewValue(propertyReview.propertyCity)}/{propertyReviewValue(propertyReview.propertyState)} · CEP {propertyReviewValue(propertyReview.propertyCep)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setPropertyStep(2)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Registro e administração</span><strong>{propertyReviewValue(propertyReview.propertyManager, "Não definido")}</strong><small>Inscrição: {propertyReviewValue(propertyReview.propertyMunicipalRegistration, "Não informada")}</small><small>Matrícula: {propertyReviewValue(propertyReview.propertyRegistryNumber, "Não informada")}</small><small>Observações: {propertyReviewValue(propertyReview.propertyNotes, "Não informadas")}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setPropertyStep(3)}><PencilLine aria-hidden="true" />Editar</button></div></div></section>}
    </>}
    {kind === "unit" && <>
      {unit && <MissingDataNotice entidade="unidades" id={unit.databaseId} />}
      <EntityFormSection index="01" title="Vínculo e identificação" description="Imóvel, tipo e código são obrigatórios. Novas unidades são cadastradas como disponíveis." className="unit-step unit-step-1" hidden={unitStep !== 1} hideHeader>
        {unit?.occupied && <p className="form-help full-field" id="unit-identity-help">Unidade ocupada: imóvel, tipo e código estão protegidos para preservar os vínculos. Os demais dados podem ser atualizados.</p>}
        <label>Imóvel<span className="portfolio-input-control"><select name="unitProperty" defaultValue={unit?.property ?? propertyOptions[0]?.name} required disabled={unit?.occupied} aria-describedby={unit?.occupied ? "unit-identity-help" : undefined}>{propertyOptions.map((option) => <option key={option.id}>{option.name}</option>)}</select><Building2 aria-hidden="true" /></span></label>
        <label>Tipo de unidade<span className="portfolio-input-control"><select name="unitType" defaultValue={initialUnitType} required disabled={unit?.occupied} aria-describedby={unit?.occupied ? "unit-identity-help" : undefined}>{UNIT_TYPE_OPTIONS.map((type) => <option key={type}>{type}</option>)}</select><DoorOpen aria-hidden="true" /></span></label>
        {unit?.occupied && <><input type="hidden" name="unitProperty" value={unit.property} /><input type="hidden" name="unitType" value={initialUnitType} /></>}
        <label>Código / número<span className="portfolio-input-control"><input name="unitCode" placeholder="Ex.: 101, A, 04" defaultValue={initialUnitCode} required readOnly={unit?.occupied} aria-describedby={unit?.occupied ? "unit-identity-help" : undefined} /><KeyRound aria-hidden="true" /></span></label>
        <label>Bloco / torre / setor (opcional)<span className="portfolio-input-control"><input name="unitBlock" placeholder="Ex.: Torre A" defaultValue={unit?.block ?? ""} /><Building2 aria-hidden="true" /></span></label>
        <label>Pavimento (opcional)<span className="portfolio-input-control"><input name="unitFloor" placeholder="Ex.: 3º andar" defaultValue={unit?.floor ?? ""} /><ChevronsUpDown aria-hidden="true" /></span></label>
      </EntityFormSection>
      <EntityFormSection index="02" title="Características cadastrais" description="A área privativa é obrigatória. Os demais campos são opcionais." className="unit-step unit-step-2" hidden={unitStep !== 2} hideHeader><label>Área privativa<span className="input-with-suffix"><input name="unitArea" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={unit?.area ?? ""} required /><span className="input-suffix" aria-hidden="true">m²</span></span></label><label>Área total (opcional)<span className="input-with-suffix"><input name="unitTotalArea" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={unit?.totalArea ?? ""} /><span className="input-suffix" aria-hidden="true">m²</span></span></label><label className="full-field">Inscrição imobiliária própria<span className="portfolio-input-control"><input name="unitMunicipalRegistration" placeholder="Ex.: 123.456.789" defaultValue={unit?.municipalRegistration ?? ""} /><FileSignature aria-hidden="true" /></span></label><label className="full-field">Observações<span className="portfolio-input-control"><textarea name="unitNotes" rows={3} defaultValue={unit?.notes ?? ""} /><ClipboardList aria-hidden="true" /></span></label></EntityFormSection>
      <div className="full-field unit-step unit-step-2" hidden={unitStep !== 2}><DocumentManager title="Documentos da unidade" description="Fotos, plantas, vistorias e manutenções específicas desta unidade." documents={documents} onChange={setDocuments} onRemove={handleDocumentRemoval} /></div>
      {unitStep === 3 && <section className="portfolio-review-screen full-field" aria-labelledby="unit-review-title"><header><p className="eyebrow">Validação dos dados</p><h3 id="unit-review-title">Confira sua unidade antes de criar</h3><p>Revise as informações e volte a qualquer etapa para corrigir o que for necessário.</p></header><div className="portfolio-review-grid"><div><div><span>Vínculo</span><strong>{unitReviewValue(unitReview.unitProperty)}</strong><small>{unitReviewValue(unitReview.unitType)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setUnitStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Identificação</span><strong>{unitReviewValue(unitReview.unitCode)}</strong><small>Bloco/torre/setor: {unitReviewValue(unitReview.unitBlock)}</small><small>Pavimento: {unitReviewValue(unitReview.unitFloor)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setUnitStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Características</span><strong>{unitReview.unitArea?.trim() ? `${unitReview.unitArea} m²` : "Não informada"}</strong><small>Área total: {unitReview.unitTotalArea?.trim() ? `${unitReview.unitTotalArea} m²` : "Não informada"}</small><small>Inscrição: {unitReviewValue(unitReview.unitMunicipalRegistration, "Não informada")}</small><small>Observações: {unitReviewValue(unitReview.unitNotes, "Não informadas")}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setUnitStep(2)}><PencilLine aria-hidden="true" />Editar</button></div></div></section>}
    </>}
    {kind === "tenant" && <>
      {tenant && <MissingDataNotice entidade="locatarios" id={tenant.databaseId} />}
      <EntityFormSection index="01" title="Identificação do locatário" description="Informe tipo, nome e CPF/CNPJ." className="tenant-step tenant-step-1" hidden={tenantStep !== 1} hideHeader><label>Tipo de pessoa<span className="portfolio-input-control"><select name="tenantType" value={tenantType} onChange={(event) => { const nextType = event.target.value as Tenant["type"]; setTenantType(nextType); setTenantDocument(maskTenantDocument(tenantDocument, nextType)); setTenantDocumentError(""); }} required><option value="PJ">Pessoa jurídica</option><option value="PF">Pessoa física</option></select><UsersRound aria-hidden="true" /></span></label><label>{tenantType === "PJ" ? "Razão social" : "Nome completo"}<span className="portfolio-input-control"><input name="tenantName" placeholder={tenantType === "PJ" ? "Ex.: Comércio Aurora Ltda" : "Ex.: Maria Aparecida Souza"} defaultValue={tenant?.name ?? ""} required /><UsersRound aria-hidden="true" /></span></label>{tenantType === "PJ" && <label>Nome fantasia (opcional)<span className="portfolio-input-control"><input name="tenantTradeName" placeholder="Ex.: Aurora Café" defaultValue={tenant?.tradeName ?? ""} /><BriefcaseBusiness aria-hidden="true" /></span></label>}<label className="full-field">{tenantType === "PJ" ? "CNPJ" : "CPF"}<span className="portfolio-input-control"><input name="tenantDocument" inputMode="numeric" aria-label={tenantType === "PJ" ? "CNPJ" : "CPF"} aria-describedby="tenant-document-help" maxLength={tenantType === "PJ" ? 18 : 14} value={tenantDocument} onChange={(event) => { const masked = maskTenantDocument(event.target.value, tenantType); setTenantDocument(masked); setTenantDocumentError(""); }} onBlur={() => tenantDocument && setTenantDocumentError(getTenantDocumentError(tenantDocument, tenantType))} aria-invalid={tenantDocumentError ? "true" : undefined} required /><FileSignature aria-hidden="true" /></span><small id="tenant-document-help" className={tenantDocumentError ? "field-error" : "field-help"}>{tenantDocumentError || "O documento será validado e verificado contra duplicidades."}</small></label></EntityFormSection>
      <EntityFormSection index="02" title="Contato e administração" description="É necessário informar ao menos um canal para comunicação e cobrança." className="tenant-step tenant-step-2" hidden={tenantStep !== 2} hideHeader>{tenantType === "PJ" && <label>Pessoa de contato<span className="portfolio-input-control"><input name="tenantContactName" placeholder="Ex.: Financeiro" defaultValue={tenant?.contactName ?? ""} /><UsersRound aria-hidden="true" /></span></label>}<label>Telefone / WhatsApp<span className="portfolio-input-control"><input name="tenantPhone" type="tel" placeholder="(31) 99999-9999" defaultValue={tenant?.phone ?? ""} /><Phone aria-hidden="true" /></span></label><label>E-mail<span className="portfolio-input-control"><input name="tenantEmail" type="email" placeholder="financeiro@empresa.com.br" defaultValue={tenant?.email ?? ""} /><AtSign aria-hidden="true" /></span></label><label>Canal preferencial<span className="portfolio-input-control"><select name="tenantPreferredChannel" defaultValue={tenant?.preferredChannel ?? "E-mail"}><option>E-mail</option><option>WhatsApp</option><option>Telefone</option><option>Correspondência</option></select><Handshake aria-hidden="true" /></span></label><label className="full-field">Imobiliária responsável (opcional)<span className="portfolio-input-control"><select name="tenantResponsibleAgency" aria-label="Imobiliária" aria-describedby="tenant-agency-help" defaultValue={tenant?.responsibleAgencyId ?? ""}><option value="">Sem imobiliária responsável</option>{agencyOptions.map((agency) => <option value={agency.id} key={agency.id}>{agency.tradeName || agency.name} · {agency.creci}</option>)}</select><Building2 aria-hidden="true" /></span><small id="tenant-agency-help" className="field-help">Novas imobiliárias podem ser cadastradas diretamente na aba de locatários.</small></label></EntityFormSection>
      <EntityFormSection index="03" title="Endereço de cobrança" description="Campos opcionais. Preencha quando precisar de correspondência ou comunicação formal." className="tenant-step tenant-step-3" hidden={tenantStep !== 3} hideHeader>{tenant?.billingAddress && <p className="form-help full-field">Endereço atual: {tenant.billingAddress}. Deixe os campos de endereço vazios para mantê-lo ou preencha o novo endereço completo para substituí-lo.</p>}<label>CEP<span className="portfolio-input-control"><input name="tenantBillingCep" inputMode="numeric" placeholder="00000-000" /><MapPin aria-hidden="true" /></span></label><label>Logradouro<span className="portfolio-input-control"><input name="tenantBillingStreet" placeholder="Rua, avenida ou rodovia" /><MapPin aria-hidden="true" /></span></label><label>Número<span className="portfolio-input-control"><input name="tenantBillingNumber" placeholder="Número ou S/N" /><KeyRound aria-hidden="true" /></span></label><label>Complemento<span className="portfolio-input-control"><input name="tenantBillingComplement" placeholder="Sala, andar ou referência" /><DoorOpen aria-hidden="true" /></span></label><label>Bairro<span className="portfolio-input-control"><input name="tenantBillingDistrict" placeholder="Ex.: Savassi" /><MapPin aria-hidden="true" /></span></label><label>Cidade<span className="portfolio-input-control"><input name="tenantBillingCity" placeholder="Ex.: Belo Horizonte" /><MapPin aria-hidden="true" /></span></label><label>UF<span className="portfolio-input-control"><input name="tenantBillingState" maxLength={2} placeholder="MG" /><Landmark aria-hidden="true" /></span></label>{tenantType === "PJ" && <label>Inscrição municipal<span className="portfolio-input-control"><input name="tenantMunicipalRegistration" placeholder="Ex.: 123.456.789" defaultValue={tenant?.municipalRegistration ?? ""} /><FileSignature aria-hidden="true" /></span></label>}<label className="full-field">Observações internas<span className="portfolio-input-control"><textarea name="tenantNotes" rows={3} defaultValue={tenant?.notes ?? ""} /><ClipboardList aria-hidden="true" /></span></label></EntityFormSection>
      <div className="full-field tenant-step tenant-step-3" hidden={tenantStep !== 3}><DocumentManager title="Documentos do locatário" description="Anexe somente documentos necessários ao relacionamento e ao contrato." documents={documents} onChange={setDocuments} onRemove={handleDocumentRemoval} /></div>
      {tenantStep === 4 && <section className="portfolio-review-screen full-field" aria-labelledby="tenant-review-title"><header><p className="eyebrow">Validação dos dados</p><h3 id="tenant-review-title">Confira o locatário antes de criar</h3><p>Revise as informações e volte a qualquer etapa para corrigir o que for necessário.</p></header><div className="portfolio-review-grid"><div><div><span>Identificação</span><strong>{tenantReviewValue(tenantReview.tenantName)}</strong><small>{tenantReviewLabel} · {tenantReviewValue(tenantReview.tenantDocument)}</small>{tenantReview.tenantTradeName?.trim() ? <small>Nome fantasia: {tenantReview.tenantTradeName}</small> : null}</div><button type="button" className="portfolio-review-edit" onClick={() => setTenantStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Contato</span><strong>{tenantReviewValue(tenantReview.tenantPhone, "Sem telefone")}</strong><small>E-mail: {tenantReviewValue(tenantReview.tenantEmail, "Não informado")}</small><small>Canal preferencial: {tenantReviewValue(tenantReview.tenantPreferredChannel)}</small><small>Imobiliária: {tenantReviewAgency ? (tenantReviewAgency.tradeName || tenantReviewAgency.name) : "Sem imobiliária responsável"}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setTenantStep(2)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Endereço de cobrança</span><strong>{tenantReviewBillingAddress || "Não informado"}</strong><small>Observações: {tenantReviewValue(tenantReview.tenantNotes, tenant?.notes || "Não informadas")}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setTenantStep(3)}><PencilLine aria-hidden="true" />Editar</button></div></div></section>}
    </>}
    {supportsDocumentTopics && <div className="full-field property-step property-step-3" hidden={propertyStep !== 3}><CategorizedDocumentManager documents={categorizedDocuments} onChange={setCategorizedDocuments} onRemove={handleDocumentRemoval} /></div>}
    {kind === "expense" && <>
      <EntityFormSection index="01" title="Origem e classificação" description="Vincule a obrigação a um fornecedor e a uma classificação consistente." className="expense-step expense-step-1" hidden={expenseStep !== 1} hideHeader>
        <label>Fornecedor / beneficiário<span className="portfolio-input-control"><input name="expenseSupplier" list="expense-supplier-options" placeholder="Busque ou informe o fornecedor" required /><BriefcaseBusiness aria-hidden="true" /></span><datalist id="expense-supplier-options">{supplierOptions.map((supplier) => <option value={supplier} key={supplier} />)}</datalist></label>
        <label>Categoria<span className="portfolio-input-control"><select name="expenseCategory" required>{EXPENSE_CATEGORY_OPTIONS.map((category) => <option key={category}>{category}</option>)}</select><SlidersHorizontal aria-hidden="true" /></span></label>
        <label className="full-field">Descrição<span className="portfolio-input-control"><input name="expenseDescription" placeholder="Origem ou finalidade da despesa" required /><ReceiptText aria-hidden="true" /></span></label>
        <label className={expenseAllocationOptions.length > 0 ? undefined : "full-field"}>Alocação<span className="portfolio-input-control"><select name="expenseAllocationType" value={expenseAllocationType} onChange={(event) => setExpenseAllocationType(event.target.value)}><option>Geral da operação</option><option>Carteira</option><option>Imóvel</option><option>Unidade</option><option>Contrato</option></select><Landmark aria-hidden="true" /></span></label>
        {expenseAllocationOptions.length > 0 && <label>Registro vinculado<span className="portfolio-input-control"><select name="expenseAllocationId" required><option value="" disabled>Selecione</option>{expenseAllocationOptions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select><Building2 aria-hidden="true" /></span></label>}
      </EntityFormSection>
      <EntityFormSection index="02" title="Condições financeiras" description="Competência e vencimento são controles diferentes." className="expense-step expense-step-2" hidden={expenseStep !== 2} hideHeader>
        <label>Valor<span className="input-with-suffix"><input name="expenseAmount" type="number" inputMode="decimal" min="0.01" step="0.01" required /><span className="input-suffix" aria-hidden="true">R$</span></span></label>
        <label>Competência<input name="expenseCompetence" type="month" defaultValue={currentMonthInputValue()} required /></label>
        <label>Data de vencimento<input name="expenseDueDate" type="date" required /></label>
        <label>Previsão de pagamento (opcional)<input name="expensePlannedDate" type="date" /></label>
        <label className={expenseEntryType === "Única" ? "full-field" : undefined}>Tipo de lançamento<span className="portfolio-input-control"><select name="expenseEntryType" value={expenseEntryType} onChange={(event) => setExpenseEntryType(event.target.value)}><option>Única</option><option>Parcelada</option><option>Recorrente</option></select><RotateCcw aria-hidden="true" /></span></label>
        {expenseEntryType !== "Única" && <label>{expenseEntryType === "Parcelada" ? "Quantidade de parcelas" : "Periodicidade"}<input name="expenseRecurrence" type={expenseEntryType === "Parcelada" ? "number" : "text"} min={expenseEntryType === "Parcelada" ? 2 : undefined} placeholder={expenseEntryType === "Parcelada" ? "Ex.: 6" : "Ex.: Mensal"} required /></label>}
      </EntityFormSection>
      <EntityFormSection index="03" title="Documento e pagamento" description="Guarde referências para auditoria e revele a baixa somente quando necessário." className="expense-step expense-step-3" hidden={expenseStep !== 3} hideHeader>
        <label>Tipo de documento<span className="portfolio-input-control"><select name="expenseDocumentType"><option value="">Não informado</option>{DOCUMENT_TYPE_OPTIONS.map((type) => <option key={type}>{type}</option>)}</select><FileSignature aria-hidden="true" /></span></label>
        <label>Número do documento<span className="portfolio-input-control"><input name="expenseDocumentNumber" placeholder="Ex.: NF-e 4521" /><KeyRound aria-hidden="true" /></span></label>
        <label>Data de emissão<input name="expenseIssueDate" type="date" /></label>
        <FileField label="Anexo" optional hint="Nota, guia, boleto ou contrato relacionado." accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" value={expenseAttachmentName ? [expenseAttachmentName] : []} onChange={(names) => setExpenseAttachmentName(names[0] ?? "")} onFilesChange={setExpenseAttachmentFiles} /><input type="hidden" name="expenseAttachmentName" value={expenseAttachmentName} />
        <label className="full-field check-inline"><input name="expenseAlreadyPaid" type="checkbox" checked={expenseAlreadyPaid} onChange={(event) => setExpenseAlreadyPaid(event.target.checked)} />Esta despesa já foi paga</label>
        {expenseAlreadyPaid && <><label>Data do pagamento<input name="expensePaidDate" type="date" defaultValue={DEMO_DATE_ISO} required /></label><label>Forma de pagamento<span className="portfolio-input-control"><select name="expensePaymentMethod" required>{PAYMENT_METHOD_OPTIONS.map((method) => <option key={method}>{method}</option>)}</select><WalletCards aria-hidden="true" /></span></label><label className="full-field">Conta financeira<span className="portfolio-input-control"><select name="expenseFinancialAccount" required>{FINANCIAL_ACCOUNT_OPTIONS.map((account) => <option key={account}>{account}</option>)}</select><Landmark aria-hidden="true" /></span></label></>}
        <label className="full-field">Observações<span className="portfolio-input-control"><textarea name="expenseNotes" rows={3} /><ClipboardList aria-hidden="true" /></span></label>
        <p className="form-help full-field">O status será calculado pela data de vencimento e pelas baixas registradas.</p>
      </EntityFormSection>
      {expenseStep === 4 && <section className="portfolio-review-screen full-field" aria-labelledby="expense-review-title"><header><p className="eyebrow">Validação dos dados</p><h3 id="expense-review-title">Confira a despesa antes de criar</h3><p>Revise as informações e volte a qualquer etapa para corrigir o que for necessário.</p></header><div className="portfolio-review-grid"><div><div><span>Origem e classificação</span><strong>{expenseReviewValue(expenseReview.expenseSupplier)}</strong><small>{expenseReviewValue(expenseReview.expenseCategory)} · {expenseReviewValue(expenseReview.expenseAllocationType)}</small><small>{expenseReviewValue(expenseReview.expenseDescription)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setExpenseStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Condições financeiras</span><strong>{expenseReview.expenseAmount?.trim() ? brl.format(Number(expenseReview.expenseAmount)) : "Não informado"}</strong><small>Competência {expenseReviewValue(expenseReview.expenseCompetence)}</small><small>Vencimento {expenseReviewValue(expenseReview.expenseDueDate)} · {expenseReviewValue(expenseReview.expenseEntryType)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setExpenseStep(2)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Documento e pagamento</span><strong>{expenseAlreadyPaid ? "Já paga" : "Em aberto"}</strong><small>Documento: {expenseReviewValue(expenseReview.expenseDocumentType, "Não informado")}</small><small>Anexo: {expenseAttachmentName || "Não anexado"}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setExpenseStep(3)}><PencilLine aria-hidden="true" />Editar</button></div></div></section>}
    </>}
    {kind === "contract" && <>
      <EntityFormSection index="01" title="Vínculos" description="Selecione carteira, imóvel, ao menos uma unidade disponível e locatário." className="contract-step contract-step-1" hidden={contractStep !== 1} hideHeader>
        <label>Carteira<span className="portfolio-input-control"><select name="contractPortfolio" value={contractPortfolio} onChange={(event) => { setContractPortfolio(event.target.value); setContractProperty(""); setSelectedUnits([]); setFormError(""); }} required>{portfolioOptions.map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}</select><BriefcaseBusiness aria-hidden="true" /></span></label>
        <label>Imóvel<span className="portfolio-input-control"><select name="contractProperty" value={contractProperty} onChange={(event) => { setContractProperty(event.target.value); setSelectedUnits([]); setFormError(""); }} required><option value="" disabled>Selecione o imóvel</option>{contractProperties.map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}</select><Building2 aria-hidden="true" /></span></label>
        <fieldset className="full-field check-field" aria-describedby="contract-units-help"><legend>Unidades vinculadas</legend>{contractUnits.map((option) => <label key={option.id}><input type="checkbox" name="contractUnits" value={option.id} checked={selectedUnits.includes(option.id)} onChange={() => toggleUnit(option.id)} />{option.name}</label>)}<p className="selection-hint" id="contract-units-help">{!contractProperty ? "Selecione um imóvel para ver suas unidades disponíveis." : contractUnits.length === 0 ? "Nenhuma unidade disponível ou elegível para este imóvel." : `${contractUnits.length} unidade${contractUnits.length === 1 ? " disponível" : "s disponíveis"} para o imóvel selecionado.`}</p></fieldset>
        <label>Locatário<span className="portfolio-input-control"><select name="contractTenant" defaultValue="" required><option value="" disabled>Selecione o locatário</option>{tenantOptions.map((option) => <option key={option.id} value={option.id}>{option.name} · {option.document}</option>)}</select><UsersRound aria-hidden="true" /></span></label>
        <label>Finalidade<span className="portfolio-input-control"><select name="contractPurpose" defaultValue="Comercial"><option>Comercial</option><option>Residencial</option><option>Industrial</option><option>Mista</option><option>Outra</option></select><Handshake aria-hidden="true" /></span></label>
      </EntityFormSection>
      <EntityFormSection index="02" title="Vigência e valores" description="Início e fim são obrigatórios. O término deve ser posterior ao início." className="contract-step contract-step-2" hidden={contractStep !== 2} hideHeader>
        <label>Início da vigência<input name="contractStart" type="date" value={contractStart} onChange={(event) => setContractStart(event.target.value)} required /></label>
        <label>Fim da vigência<input name="contractEnd" type="date" min={contractStart || undefined} required /></label>
        <label>Data de ocupação (opcional)<input name="contractOccupancyDate" type="date" /></label>
        <label>Data de assinatura (opcional)<input name="contractSignatureDate" type="date" /></label>
        <label className="full-field">Primeira cobrança<span className="portfolio-input-control"><select name="contractFirstChargeRule" defaultValue="Proporcional desde a ocupação"><option>Proporcional desde a ocupação</option><option>Mês integral da vigência</option><option>Competência seguinte</option><option>Definida manualmente</option></select><ReceiptText aria-hidden="true" /></span></label>
        <label>Aluguel base mensal<span className="input-with-suffix"><input name="contractRent" type="number" inputMode="decimal" min="0.01" step="0.01" value={contractRent} onChange={(event) => setContractRent(event.target.value)} required /><span className="input-suffix" aria-hidden="true">R$</span></span></label>
        <label>Dia de vencimento<input name="contractDueDay" type="number" min="1" max="31" defaultValue={10} required /></label>
        <label>Referência do pagamento<span className="portfolio-input-control"><select name="contractPaymentReference" defaultValue="Mês corrente"><option>Mês corrente</option><option>Mês vencido</option><option>Mês antecipado</option></select><RotateCcw aria-hidden="true" /></span></label>
        <label>Forma preferencial<span className="portfolio-input-control"><select name="contractPaymentMethod" defaultValue="Boleto"><option>Boleto</option><option>Pix</option><option>Transferência</option><option>Débito automático</option><option>Outra</option></select><WalletCards aria-hidden="true" /></span></label>
        <label className="full-field">Canal de envio<span className="portfolio-input-control"><select name="contractDeliveryChannel" defaultValue="E-mail"><option>E-mail</option><option>WhatsApp</option><option>Portal</option><option>Correspondência</option></select><SlidersHorizontal aria-hidden="true" /></span></label>
      </EntityFormSection>
      <EntityFormSection index="03" title="Reajuste e composição" description="Regras objetivas evitam cálculos manuais e divergências futuras." className="contract-step contract-step-3" hidden={contractStep !== 3} hideHeader>
        <label>Índice de reajuste<span className="portfolio-input-control"><select name="contractAdjustmentIndex" value={contractAdjustmentIndex} onChange={(event) => setContractAdjustmentIndex(event.target.value)}><option>IPCA</option><option>IGP-M</option><option>INPC</option><option>Índice contratual</option><option>Sem reajuste</option></select><ArrowUpDown aria-hidden="true" /></span></label>
        <label>Periodicidade (meses)<input name="contractAdjustmentPeriod" type="number" min="1" max="60" defaultValue={12} required={contractAdjustmentIndex !== "Sem reajuste"} disabled={contractAdjustmentIndex === "Sem reajuste"} /></label>
        <label>Mês-base<span className="portfolio-input-control"><select name="contractAdjustmentMonth" defaultValue="Janeiro" disabled={contractAdjustmentIndex === "Sem reajuste"}>{["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"].map((month) => <option key={month}>{month}</option>)}</select><CalendarClock aria-hidden="true" /></span></label>
        <label>Multa por atraso<span className="input-with-suffix"><input name="contractLateFee" type="number" min="0" step="0.01" defaultValue={2} /><span className="input-suffix" aria-hidden="true">%</span></span></label>
        <label>Juros ao mês<span className="input-with-suffix"><input name="contractMonthlyInterest" type="number" min="0" step="0.01" defaultValue={1} /><span className="input-suffix" aria-hidden="true">%</span></span></label>
        <div className="repeatable-block full-field"><div className="section-title"><h3>Itens previstos</h3><button type="button" className="text-button" onClick={addContractRule}>+ Adicionar item</button></div>{contractRules.map((item, index) => <fieldset className="contract-rule-row" key={index}><legend>Item {index + 1}</legend>
          <label>Categoria<input value={item.name} onChange={(event) => setContractRules((items) => items.map((value, position) => position === index ? { ...value, name: event.target.value } : value))} required /></label>
          <label>Responsável<select value={item.responsibility} onChange={(event) => setContractRules((items) => items.map((value, position) => position === index ? { ...value, responsibility: event.target.value } : value))}><option>Locatário</option><option>Locador</option><option>Compartilhado</option></select></label>
          <label>Cálculo<select value={item.calculation} onChange={(event) => setContractRules((items) => items.map((value, position) => position === index ? { ...value, calculation: event.target.value } : value))}><option>Valor fixo</option><option>Valor variável</option><option>Percentual</option><option>Conforme documento</option></select></label>
          <label>{item.calculation === "Percentual" ? "Percentual (%)" : "Valor (R$)"}<input type="number" min="0" step="0.01" value={item.name === "Aluguel" ? contractRent : item.calculation === "Valor variável" || item.calculation === "Conforme documento" ? "" : item.amount} placeholder="Na cobrança" onChange={(event) => setContractRules((items) => items.map((value, position) => position === index ? { ...value, amount: Number(event.target.value) } : value))} disabled={item.name === "Aluguel" || item.calculation === "Valor variável" || item.calculation === "Conforme documento"} />{item.name === "Aluguel" && <small className="field-help">Usa o aluguel base mensal informado na etapa anterior.</small>}</label>
          <label>Vencimento<select value={item.dueRule} onChange={(event) => setContractRules((items) => items.map((value, position) => position === index ? { ...value, dueRule: event.target.value } : value))}><option>Mesmo dia do aluguel</option><option>Conforme documento</option><option>Último dia útil</option><option>Definido na cobrança</option></select></label>
          <label>Recorrência<select value={item.recurrence} onChange={(event) => setContractRules((items) => items.map((value, position) => position === index ? { ...value, recurrence: event.target.value } : value))}><option>Mensal</option><option>Anual</option><option>Única</option><option>Eventual</option></select></label>
          <label className="check-inline"><input type="checkbox" checked={item.proofRequired} onChange={(event) => setContractRules((items) => items.map((value, position) => position === index ? { ...value, proofRequired: event.target.checked } : value))} />Exigir comprovante</label>
          <button type="button" className="remove-button" aria-label={`Remover item ${index + 1}: ${item.name}`} onClick={() => setContractRules((items) => items.filter((_, position) => position !== index))} disabled={contractRules.length === 1}>Remover item</button>
        </fieldset>)}</div>
        <p className="form-help full-field">Salvar o contrato define as regras, mas não cria cobranças automaticamente.</p>
      </EntityFormSection>
      <EntityFormSection index="04" title="Garantia e documento" description="Detalhe a garantia quando houver e anexe o instrumento contratual." className="contract-step contract-step-4" hidden={contractStep !== 4} hideHeader>
        <label>Modalidade de garantia<span className="portfolio-input-control"><select name="contractGuaranteeType" value={contractGuaranteeType} onChange={(event) => setContractGuaranteeType(event.target.value)}><option>Sem garantia</option><option>Caução</option><option>Fiador</option><option>Seguro-fiança</option><option>Título de capitalização</option><option>Outra</option></select><Landmark aria-hidden="true" /></span></label>
        {contractGuaranteeType !== "Sem garantia" && <label className="full-field">Detalhes da garantia<span className="portfolio-input-control"><textarea name="contractGuaranteeDetails" rows={3} placeholder="Valor, garantidor, validade ou referência da apólice" required /><ClipboardList aria-hidden="true" /></span></label>}
        <FileField className="full-field" label="Contrato assinado" optional hint="PDF ou imagem do instrumento contratual." accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" value={contractDocumentName ? [contractDocumentName] : []} onChange={(names) => setContractDocumentName(names[0] ?? "")} onFilesChange={setContractDocumentFiles} />
        <label className="full-field">Observações internas<span className="portfolio-input-control"><textarea name="contractNotes" rows={3} /><ClipboardList aria-hidden="true" /></span></label>
      </EntityFormSection>
      {contractStep === 5 && <section className="portfolio-review-screen full-field" aria-labelledby="contract-review-title"><header><p className="eyebrow">Validação dos dados</p><h3 id="contract-review-title">Confira o contrato antes de criar</h3><p>Revise as informações e volte a qualquer etapa para corrigir o que for necessário.</p></header><div className="portfolio-review-grid"><div><div><span>Vínculos</span><strong>{contractReviewTenant ? contractReviewTenant.name : "Locatário não selecionado"}</strong><small>{contractReviewValue(contractReview.contractPortfolio)} · {contractReviewValue(contractReview.contractProperty)}</small><small>{selectedUnits.length} unidade{selectedUnits.length === 1 ? "" : "s"}: {contractReviewUnitNames || "nenhuma"}</small><small>Finalidade: {contractReviewValue(contractReview.contractPurpose)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setContractStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Vigência e valores</span><strong>{contractReviewValue(contractReview.contractStart, "—")} → {contractReviewValue(contractReview.contractEnd, "—")}</strong><small>Aluguel base: {contractReview.contractRent?.trim() ? brl.format(Number(contractReview.contractRent)) : "Não informado"}</small><small>Vencimento dia {contractReviewValue(contractReview.contractDueDay)} · {contractReviewValue(contractReview.contractPaymentReference)}</small><small>Forma: {contractReviewValue(contractReview.contractPaymentMethod)}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setContractStep(2)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Reajuste e composição</span><strong>{contractReview.contractAdjustmentIndex === "Sem reajuste" ? "Sem reajuste" : `${contractReviewValue(contractReview.contractAdjustmentIndex)} · a cada ${contractReviewValue(contractReview.contractAdjustmentPeriod, "—")} meses`}</strong><small>Multa {contractReviewValue(contractReview.contractLateFee, "0")}% · Juros {contractReviewValue(contractReview.contractMonthlyInterest, "0")}%/mês</small><small>{contractRules.length} {contractRules.length === 1 ? "item" : "itens"} na composição financeira</small></div><button type="button" className="portfolio-review-edit" onClick={() => setContractStep(3)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Garantia e documento</span><strong>{contractGuaranteeType}</strong><small>Contrato assinado: {contractDocumentName || "não anexado"}</small><small>Observações: {contractReviewValue(contractReview.contractNotes, "Não informadas")}</small></div><button type="button" className="portfolio-review-edit" onClick={() => setContractStep(4)}><PencilLine aria-hidden="true" />Editar</button></div></div></section>}
    </>}
    {kind === "charge" && <>
      <EntityFormSection index="01" title="Origem e competência" description="Selecione o contrato e classifique corretamente o lançamento." className="charge-origin-section charge-step charge-step-1" hidden={chargeStep !== 1} hideHeader>
      {chargeSourceContract && <div className="edit-record-banner full-field"><span>Contrato de origem fixado</span><strong>{chargeSourceContract.id}</strong></div>}
      <label className="full-field">Contrato<span className="portfolio-input-control"><select name="chargeContract" value={chargeContractId} onChange={(event) => changeChargeContract(event.target.value)} disabled={Boolean(chargeSourceContract)} aria-describedby={chargeSourceContract ? "charge-contract-help" : undefined} required><option value="" disabled>Selecione o contrato</option>{contractOptions.map((contract) => <option key={contract.id} value={contract.id}>{contract.id} · {contract.tenant}</option>)}</select><FileSignature aria-hidden="true" /></span>{chargeSourceContract && <><input type="hidden" name="chargeContract" value={chargeSourceContract.id} /><small id="charge-contract-help" className="field-help">Vínculo preservado a partir do contrato selecionado.</small></>}</label>
      <label>Competência<input name="chargeCompetence" type="month" required value={chargeCompetence} onChange={(event) => changeChargeCompetence(event.target.value)} /></label>
      <label>Tipo de lançamento<span className="portfolio-input-control"><select name="chargeInclusionType" value={chargeInclusionType} onChange={(event) => setChargeInclusionType(event.target.value)}><option>Normal</option><option>Reemissão</option><option>Extraordinário</option><option>Ajuste</option></select><SlidersHorizontal aria-hidden="true" /></span></label>
      <label>Forma de pagamento<span className="portfolio-input-control"><select name="chargePaymentMethod" defaultValue={selectedChargeContract?.paymentMethod ?? "Boleto"}>{PAYMENT_METHOD_OPTIONS.map((method) => <option key={method}>{method}</option>)}</select><WalletCards aria-hidden="true" /></span></label>
      {chargeInclusionType !== "Normal" && <label className="full-field">Motivo da exceção / observações<span className="portfolio-input-control"><textarea name="chargeNotes" rows={3} placeholder="Explique por que este lançamento não segue o fluxo normal" required /><ClipboardList aria-hidden="true" /></span></label>}
      </EntityFormSection>
      <EntityFormSection index="02" title="Composição da cobrança" description="Confira categoria, referência, vencimento, valor e documento de suporte." className="charge-step charge-step-2" hidden={chargeStep !== 2} hideHeader>
        <div className="charge-builder full-field">
          <div className="section-title"><h3>Itens da cobrança</h3><button type="button" className="text-button" onClick={addChargeItem}>+ Adicionar item</button></div>
          {chargeItems.map((item, index) => <div className="charge-builder-row" key={index}>
            <span className="item-index">{String(index + 1).padStart(2, "0")}</span>
            <label>Categoria<input value={item.name} onChange={(event) => { setChargeItems((items) => items.map((value, position) => position === index ? { ...value, name: event.target.value } : value)); setChargeItemsDirty(true); }} aria-invalid={!item.name.trim() ? "true" : undefined} required /></label>
            <label className="charge-item-reference">Referência<input value={item.reference ?? ""} placeholder="Ex.: Parcela 08/12" onChange={(event) => { setChargeItems((items) => items.map((value, position) => position === index ? { ...value, reference: event.target.value } : value)); setChargeItemsDirty(true); }} /></label>
            <label>Vencimento<input type="date" value={item.due} onChange={(event) => { setChargeItems((items) => items.map((value, position) => position === index ? { ...value, due: event.target.value } : value)); setChargeItemsDirty(true); }} aria-invalid={!/^\d{4}-\d{2}-\d{2}$/.test(item.due) ? "true" : undefined} required /></label>
            <label>Valor<input type="number" min="0.01" step="0.01" value={item.amount} onChange={(event) => { setChargeItems((items) => items.map((value, position) => position === index ? { ...value, amount: Number(event.target.value) } : value)); setChargeItemsDirty(true); }} aria-invalid={!Number.isFinite(item.amount) || item.amount <= 0 ? "true" : undefined} required /></label>
            <FileField className="charge-item-proof" label="Documento de suporte" optional hint="Para itens variáveis." accept=".pdf,.jpg,.jpeg,.png" value={item.supportDocumentName ? [item.supportDocumentName] : []} onChange={(names) => { const supportDocumentName = names[0] ?? ""; setChargeItems((items) => items.map((value, position) => position === index ? { ...value, supportDocumentName } : value)); setChargeItemsDirty(true); }} onFilesChange={(files) => setChargeItemFiles((current) => ({ ...current, [index]: files }))} />
            <button type="button" className="remove-button" onClick={() => { setChargeItems((items) => items.filter((_, position) => position !== index)); setChargeItemFiles((current) => Object.fromEntries(Object.entries(current).filter(([position]) => Number(position) !== index).map(([position, files]) => [Number(position) > index ? Number(position) - 1 : Number(position), files]))); setChargeItemsDirty(true); }}>Remover</button>
          </div>)}
          <div className="builder-total"><span>Total previsto</span><strong>{brl.format(chargeReviewTotal)}</strong></div>
        </div>
        <FileField className="full-field" multiple label="Anexos gerais da cobrança" optional hint="Boleto, memória de cálculo ou outros documentos aplicáveis à cobrança." accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" value={chargeDocumentNames} onChange={setChargeDocumentNames} onFilesChange={setChargeDocumentFiles} />
        <p className="form-help full-field">Os vencimentos podem ficar fora do mês de competência quando a regra contratual exigir, como no pagamento em mês vencido.</p>
      </EntityFormSection>
      {chargeStep === 3 && <section className="portfolio-review-screen full-field" aria-labelledby="charge-review-title"><header><p className="eyebrow">Validação dos dados</p><h3 id="charge-review-title">Confira a cobrança antes de incluir</h3><p>Revise as informações e volte a qualquer etapa para corrigir o que for necessário.</p></header><div className="portfolio-review-grid"><div><div><span>Contrato e competência</span><strong>{selectedChargeContract ? `${selectedChargeContract.id} · ${selectedChargeContract.tenant}` : "Contrato não selecionado"}</strong><small>Competência {chargeCompetenceLabel || "—"}</small><small>{chargeInclusionType} · {chargeReviewValue(chargeReview.chargePaymentMethod)}</small>{chargeInclusionType !== "Normal" && <small>Motivo: {chargeReviewValue(chargeReview.chargeNotes, "Não informado")}</small>}</div><button type="button" className="portfolio-review-edit" onClick={() => setChargeStep(1)}><PencilLine aria-hidden="true" />Editar</button></div><div><div><span>Composição</span><strong>{brl.format(chargeReviewTotal)}</strong><small>{chargeItems.length} {chargeItems.length === 1 ? "item" : "itens"}</small>{chargeItems.map((item, index) => <small key={index}>{item.name || "Item sem descrição"} · {brl.format(Number.isFinite(item.amount) ? item.amount : 0)} · vence {item.due || "—"}</small>)}</div><button type="button" className="portfolio-review-edit" onClick={() => setChargeStep(2)}><PencilLine aria-hidden="true" />Editar</button></div></div></section>}
    </>}
  </div></div>{isWizard ? <footer className="entity-form-footer portfolio-wizard-footer">{structureLayout && <div className="structure-form-validation-note"><i aria-hidden="true" /><span>Validação por etapa, sem alterar as regras atuais.</span></div>}<button type="button" className="secondary-button button-with-icon" onClick={wizardStep === 1 ? requestClose : () => setWizardStep((step) => Math.max(1, step - 1))} disabled={saving}>{wizardStep === 1 ? "Cancelar" : <><ArrowRight aria-hidden="true" style={{ transform: "rotate(180deg)" }} />Voltar</>}</button><button className="primary-button button-with-icon" disabled={saving || (kind === "charge" && wizardStep === wizardFinalStep && Boolean(chargeBusinessError))} aria-busy={saving} title={kind === "charge" && wizardStep === wizardFinalStep && chargeBusinessError ? chargeBusinessError : undefined}>{saving ? <><span className="spinner button-spinner" aria-hidden="true" />Salvando…</> : wizardStep === wizardFinalStep ? <><CircleCheck aria-hidden="true" />{config[2]}</> : <>Continuar<ArrowRight aria-hidden="true" /></>}</button></footer> : <ModalFooter onClose={requestClose} action={config[2]} pending={saving} />}</form>
    {confirmPrompt && <ConfirmDialog title={confirmPrompt.title} message={confirmPrompt.message} confirmLabel={confirmPrompt.confirmLabel} cancelLabel={confirmPrompt.cancelLabel ?? "Cancelar"} tone={confirmPrompt.tone ?? "default"} onConfirm={() => { confirmPrompt.onConfirm(); setConfirmPrompt(null); }} onCancel={() => setConfirmPrompt(null)} />}
    {discardDialog}
  </div>;
}
