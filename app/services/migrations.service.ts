import { ApiError } from './api-client';
import { apiClient } from './auth.service';

export type MigrationCategory = 'sem_local' | 'divergencia' | 'dado_ausente' | 'documento' | 'qualidade_planilha';
export type MigrationSeverity = 'informativa' | 'atencao' | 'critica';
export type MigrationSituation = 'abertas' | 'resolvidas' | 'todas';

export interface MigrationIssue {
  id: string; codigo: string; lote: string; categoria: MigrationCategory; severidade: MigrationSeverity;
  titulo: string; descricao: string; arquivo: string | null; referencia: string | null; entidade: string | null;
  registroCodigo: string | null; acaoSugerida: string | null; resolvidaEm: string | null; resolvidaPorNome: string | null;
  resolucao: string | null; createdAt: string;
}
export interface MigrationSummary { total: number; abertas: number; resolvidas: number; criticas: number; porCategoria: Partial<Record<MigrationCategory, number>> }
export interface MigrationIssueList { data: MigrationIssue[]; resumo: MigrationSummary }
export interface MigrationFilters { search?: string; categoria?: MigrationCategory; severidade?: MigrationSeverity; situacao: MigrationSituation }

export const MIGRATION_CATEGORY_LABEL: Record<MigrationCategory, string> = {
  sem_local: 'Sem local no sistema', divergencia: 'Divergência', dado_ausente: 'Dado ausente', documento: 'Documento', qualidade_planilha: 'Qualidade da planilha',
};
export const MIGRATION_SEVERITY_LABEL: Record<MigrationSeverity, string> = { critica: 'Crítica', atencao: 'Atenção', informativa: 'Informativa' };

export type RecordGapEntity = 'carteiras' | 'imoveis' | 'unidades' | 'locatarios' | 'contratos' | 'obras';
export interface RecordGapItem { titulo: string; severidade: MigrationSeverity; origem: 'regra' | 'pendencia'; pendenciaId?: string; pendenciaCodigo?: string; descricao?: string }
export interface RecordGaps { entidade: RecordGapEntity; registroId: string; registroCodigo: string; registroNome: string; itens: RecordGapItem[] }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

export const migrationsService = {
  async list(filters: MigrationFilters): Promise<MigrationIssueList> {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) query.set(key, String(value));
    const result = await apiClient.request<unknown>(`/migracoes?${query.toString()}`);
    if (!isObject(result) || !Array.isArray(result.data) || !isObject(result.resumo)) throw new ApiError('Resposta inválida ao consultar as migrações.', 502, 'RESPOSTA_INVALIDA');
    return result as unknown as MigrationIssueList;
  },
  async resolve(id: string, resolucao: string): Promise<MigrationIssue> {
    return apiClient.request<MigrationIssue>(`/migracoes/${id}/resolver`, { method: 'POST', body: JSON.stringify({ resolucao: resolucao.trim() || null }) });
  },
  /** Records with missing or provisional data the current user may read (rules + linked open issues). */
  async recordGaps(): Promise<RecordGaps[]> {
    const result = await apiClient.request<unknown>('/migracoes/cadastros-incompletos');
    if (!isObject(result) || !Array.isArray(result.data)) throw new ApiError('Resposta inválida ao consultar os cadastros incompletos.', 502, 'RESPOSTA_INVALIDA');
    return result.data as RecordGaps[];
  },
  async reopen(id: string): Promise<MigrationIssue> {
    return apiClient.request<MigrationIssue>(`/migracoes/${id}/reabrir`, { method: 'POST', body: JSON.stringify({}) });
  },
};
