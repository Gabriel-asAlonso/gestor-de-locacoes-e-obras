const issues = {
  rate_limit_exceeded: 'A OpenAI limitou temporariamente a quantidade de solicitações ou tokens. Tente novamente mais tarde.',
  token_rate_limit_exceeded: 'A OpenAI limitou temporariamente os tokens disponíveis para o modelo. Tente novamente mais tarde.',
  request_rate_limit_exceeded: 'A OpenAI atingiu o limite de requisições da API. Tente novamente mais tarde.',
  slow_down: 'A OpenAI pediu para reduzir o ritmo de solicitações. Aguarde um pouco e tente novamente.',
  api_key_spend_limit_exceeded: 'A OpenAI informou que o limite mensal de gastos da chave de API foi atingido.',
  project_spend_limit_exceeded: 'A OpenAI informou que o limite de gastos do projeto foi atingido.',
  organization_spend_limit_exceeded: 'A OpenAI informou que o limite de gastos da organização foi atingido.',
  organization_usage_limit_exceeded: 'A OpenAI informou que a organização atingiu sua cota de uso.',
  credit_balance_exhausted: 'A OpenAI informou que os créditos da API acabaram.',
  insufficient_quota: 'A OpenAI informou que a conta está sem cota disponível. Confira os créditos e limites no painel da API.',
  service_unavailable: 'A OpenAI está indisponível neste momento. Tente novamente em instantes.',
  request_rejected: 'A OpenAI recusou o formato ou a configuração desta solicitação.',
  unknown: 'A OpenAI recusou a solicitação com erro 429. A resposta não identificou a causa.',
} as const;

export type ProviderIssue = keyof typeof issues;

export async function identifyProviderIssue(response: Response): Promise<ProviderIssue> {
  const body = await response.json().catch(() => null) as { error?: { code?: unknown; type?: unknown; message?: unknown } } | null;
  const code = body?.error?.code;
  const message = body?.error?.message;
  if (code === 'rate_limit_exceeded' && typeof message === 'string') {
    if (/\b(?:TPM|TPD)\b|\bon tokens per\b/i.test(message)) return 'token_rate_limit_exceeded';
    if (/\b(?:RPM|RPD)\b|\bon requests per\b/i.test(message)) return 'request_rate_limit_exceeded';
  }
  if (typeof code === 'string' && Object.hasOwn(issues, code)) return code as ProviderIssue;
  return body?.error?.type === 'insufficient_quota' ? 'insufficient_quota' : 'unknown';
}

export function isRetryableProviderIssue(issue: ProviderIssue) {
  return issue === 'rate_limit_exceeded' || issue === 'token_rate_limit_exceeded'
    || issue === 'request_rate_limit_exceeded' || issue === 'slow_down' || issue === 'service_unavailable';
}

export function isBillingProviderIssue(issue: ProviderIssue) {
  return issue.endsWith('_limit_exceeded') && !isRetryableProviderIssue(issue)
    || issue === 'credit_balance_exhausted' || issue === 'insufficient_quota';
}

export function providerIssueMessage(issue: ProviderIssue, retryAt?: number) {
  if (retryAt && retryAt > Date.now() && isRetryableProviderIssue(issue)) {
    const minutes = Math.max(1, Math.ceil((retryAt - Date.now()) / 60_000));
    const reason = issues[issue].split(/ Tente novamente| Aguarde um pouco/)[0];
    return reason + (minutes === 1 ? ' Tente novamente em cerca de um minuto.' : ' A OpenAI pediu para aguardar cerca de ' + minutes + ' minutos.');
  }
  return issues[issue];
}
