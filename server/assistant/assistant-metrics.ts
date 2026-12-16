/**
 * 3.3 — Observabilidade do assistente. Agrega os eventos recentes já emitidos pelo agente
 * (store em memória do logger) num resumo operacional: desfecho dos turnos, ferramentas mais
 * usadas, propostas confirmadas vs. canceladas por operação, falhas do provedor e consumo de tokens.
 * É uma leitura barata, sem banco: a janela é limitada ao buffer recente do logger e reinicia com o processo.
 */
import { recentLogEvents, type LogEvent } from '../common/logger.ts';
import { EVENTS } from '../observability/event-codes.ts';

export interface AssistantMetrics {
  turnos: {
    total: number;
    porDesfecho: Record<string, number>;
    propostasGeradas: number;
    duracaoMediaMs: number | null;
    duracaoMaxMs: number | null;
  };
  ferramentas: Array<{ nome: string; usos: number }>;
  operacoes: {
    confirmadas: number;
    canceladas: number;
    porOperacao: Array<{ operacao: string; confirmadas: number; canceladas: number }>;
  };
  provedor: { falhas: number; tokens: { entrada: number; saida: number; total: number } };
  amostra: { eventos: number; desde: string | null; ate: string | null };
}

const meta = (event: LogEvent) => (event.metadata ?? {}) as Record<string, unknown>;

export function assistantMetrics(): AssistantMetrics {
  const events = recentLogEvents();

  const turns = events.filter((event) => event.eventCode === EVENTS.ASSISTANT_TURN_COMPLETED);
  const porDesfecho: Record<string, number> = {};
  const toolCounts = new Map<string, number>();
  const durations: number[] = [];
  let propostasGeradas = 0;
  for (const event of turns) {
    const fields = meta(event);
    const desfecho = String(fields['desfecho'] ?? 'desconhecido');
    porDesfecho[desfecho] = (porDesfecho[desfecho] ?? 0) + 1;
    if (fields['propostaGerada'] === true) propostasGeradas += 1;
    if (typeof fields['duracaoMs'] === 'number') durations.push(fields['duracaoMs']);
    if (Array.isArray(fields['ferramentas'])) {
      for (const tool of fields['ferramentas']) toolCounts.set(String(tool), (toolCounts.get(String(tool)) ?? 0) + 1);
    }
  }

  const confirmPerOp = new Map<string, number>();
  const cancelPerOp = new Map<string, number>();
  let confirmadas = 0;
  let canceladas = 0;
  let falhas = 0;
  let entrada = 0;
  let saida = 0;
  let total = 0;
  for (const event of events) {
    const operacao = String(meta(event)['operacao'] ?? '—');
    if (event.eventCode === EVENTS.ASSISTANT_OPERATION_CONFIRMED) {
      confirmadas += 1;
      confirmPerOp.set(operacao, (confirmPerOp.get(operacao) ?? 0) + 1);
    } else if (event.eventCode === EVENTS.ASSISTANT_OPERATION_CANCELLED) {
      canceladas += 1;
      cancelPerOp.set(operacao, (cancelPerOp.get(operacao) ?? 0) + 1);
    } else if (event.eventCode === EVENTS.ASSISTANT_PROVIDER_FAILED) {
      falhas += 1;
    } else if (event.eventCode === EVENTS.ASSISTANT_PROVIDER_USAGE) {
      const count = meta(event)['contagem'] as { entrada?: number; saida?: number; total?: number } | undefined;
      if (count) {
        entrada += count.entrada ?? 0;
        saida += count.saida ?? 0;
        total += count.total ?? 0;
      }
    }
  }

  const operations = new Set([...confirmPerOp.keys(), ...cancelPerOp.keys()]);
  return {
    turnos: {
      total: turns.length,
      porDesfecho,
      propostasGeradas,
      duracaoMediaMs: durations.length ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : null,
      duracaoMaxMs: durations.length ? Math.max(...durations) : null,
    },
    ferramentas: [...toolCounts.entries()].map(([nome, usos]) => ({ nome, usos })).sort((a, b) => b.usos - a.usos),
    operacoes: {
      confirmadas,
      canceladas,
      porOperacao: [...operations]
        .map((operacao) => ({ operacao, confirmadas: confirmPerOp.get(operacao) ?? 0, canceladas: cancelPerOp.get(operacao) ?? 0 }))
        .sort((a, b) => (b.confirmadas + b.canceladas) - (a.confirmadas + a.canceladas)),
    },
    provedor: { falhas, tokens: { entrada, saida, total } },
    amostra: { eventos: events.length, desde: events[0]?.timestamp ?? null, ate: events[events.length - 1]?.timestamp ?? null },
  };
}
