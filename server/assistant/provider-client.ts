import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { logger } from '../common/logger.ts';
import { EVENTS } from '../observability/event-codes.ts';
import { identifyProviderIssue, isBillingProviderIssue, isRetryableProviderIssue, type ProviderIssue } from './provider-issues.ts';

export type ProviderFailure = { providerIssue: ProviderIssue; retryAt?: number; canUseBackup?: boolean };
type Hold = ProviderFailure & { retryAt: number };
type CredentialState = { tail: Promise<void>; billing?: Hold; models: Map<string, Hold> };
const SHORT_WAIT_MS = 5_000;

function retryDelay(header: string | null) {
  if (!header?.trim()) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

function waitForTurn(previous: Promise<void>, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    void previous.then(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    });
  });
}

export function createOpenAIClient() {
  const credentials = new Map<string, CredentialState>();

  return {
    async call(model: string, apiKey: string, body: object, signal: AbortSignal): Promise<{ response: Response } | ProviderFailure> {
      const fingerprint = createHash('sha256').update(apiKey).digest('base64url');
      let state = credentials.get(fingerprint);
      if (!state) {
        state = { tail: Promise.resolve(), models: new Map() };
        credentials.set(fingerprint, state);
      }
      const previous = state.tail;
      const turn = Promise.withResolvers<void>();
      state.tail = previous.then(() => turn.promise);
      try {
        await waitForTurn(previous, signal);
        if (state.billing && state.billing.retryAt > Date.now()) return state.billing;
        state.billing = undefined;

        const held = state.models.get(model);
        const delay = held ? held.retryAt - Date.now() : 0;
        if (held && delay > SHORT_WAIT_MS) return held;
        if (delay > 0) await wait(delay, undefined, { signal });
        state.models.delete(model);

        const options = {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, model }),
        };
        let lastFailure: ProviderFailure | undefined;
        for (let attempt = 0; attempt < 2; attempt++) {
          signal.throwIfAborted();
          let response: Response;
          try {
            response = await fetch('https://api.openai.com/v1/responses', {
              ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
            });
          } catch (error) {
            if (signal.aborted) throw error;
            logger.event('warn', 'technical', EVENTS.ASSISTANT_PROVIDER_FAILED, 'A API não conseguiu alcançar o modelo.', {
              model, errorType: error instanceof Error ? error.name : 'unknown',
            });
            const failure: Hold = { providerIssue: 'service_unavailable', retryAt: Date.now() + SHORT_WAIT_MS, canUseBackup: true };
            state.models.set(model, failure);
            return failure;
          }
          if (response.ok) return { response };

          const providerIssue = response.status === 429 ? await identifyProviderIssue(response)
            : response.status >= 500 ? 'service_unavailable' : 'request_rejected';
          const suggestedWait = retryDelay(response.headers.get('retry-after'));
          logger.event('warn', 'technical', EVENTS.ASSISTANT_PROVIDER_FAILED, 'O provedor recusou a solicitação do agente.', {
            model, statusCode: response.status, providerIssue,
            providerRequestId: response.headers.get('x-request-id') ?? undefined,
            providerRetryAfterSeconds: suggestedWait === undefined ? undefined : Math.ceil(suggestedWait / 1000),
          });

          if (isBillingProviderIssue(providerIssue)) {
            state.billing = { providerIssue, retryAt: Date.now() + Math.max(60_000, suggestedWait ?? 0) };
            return state.billing;
          }
          if (!isRetryableProviderIssue(providerIssue)) {
            return { providerIssue };
          }

          const backoff = Math.max(1000, suggestedWait ?? (attempt + 1) * 2500) + Math.floor(Math.random() * 250);
          const failure: Hold = { providerIssue, retryAt: Date.now() + backoff, canUseBackup: true };
          state.models.set(model, failure);
          lastFailure = failure;
          if (attempt > 0 || backoff > SHORT_WAIT_MS) return failure;
          await wait(backoff, undefined, { signal });
          state.models.delete(model);
        }
        return lastFailure ?? { providerIssue: 'service_unavailable' };
      } finally {
        turn.resolve();
      }
    },
  };
}

export type OpenAIClient = ReturnType<typeof createOpenAIClient>;
