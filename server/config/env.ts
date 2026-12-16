/**
 * Centralised, validated configuration. No secret has a default value; the app
 * refuses to start when a critical setting is missing (fail-fast, controlled).
 * SQLite is a file, so there is no DB host/port/user/password — only DATABASE_PATH.
 */
import { z } from 'zod';

/** Accepts "900" (seconds) or "15m"/"2h"/"7d"/"30s" and returns seconds. */
function durationToSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const match = /^(\d+)\s*(s|m|h|d)$/.exec(trimmed);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2] as 's' | 'm' | 'h' | 'd';
  return value * { s: 1, m: 60, h: 3600, d: 86400 }[unit];
}

const duration = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((value, ctx) => {
      const seconds = durationToSeconds(value);
      if (seconds === null || seconds <= 0) {
        ctx.addIssue({ code: 'custom', message: `Duração inválida: "${value}" (use segundos ou 15m/2h/7d).` });
        return z.NEVER;
      }
      return seconds;
    });

const EnvSchema = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_HOST: z.string().min(1).default('127.0.0.1'),
  APP_PORT: z.coerce.number().int().min(1).max(65535).default(3001),

  // SQLite local: a file path, not a network database. Host/port/user/password do not apply.
  DATABASE_PATH: z.string().min(1).default('./.data/locacoes.sqlite'),
  UPLOADS_PATH: z.string().min(1).default('./.data/uploads'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter ao menos 32 caracteres.'),
  JWT_EXPIRES_IN: duration('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET deve ter ao menos 32 caracteres.'),
  JWT_REFRESH_EXPIRES_IN: duration('7d'),

  CORS_ORIGINS: z.string().default(''),
  // Optional so the installation can start before the AI provider key is configured.
  OPENAI_API_KEY: z.string().trim().optional().transform((value) => value || undefined),
  OPENAI_MODEL: z.string().trim().min(1).default('gpt-6-luna'),
  OPENAI_FALLBACK_MODEL: z.string().trim().optional().transform((value) => value || undefined),
  APP_PUBLIC_URL: z.string().trim().default('').refine(value => !value || z.url().safeParse(value).success, 'APP_PUBLIC_URL deve ser uma URL válida.'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'critical']).default('info'),

  // Only enable behind a local reverse proxy (Nginx) that overwrites X-Real-IP.
  TRUST_PROXY: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  BODY_LIMIT_BYTES: z.coerce.number().int().positive().default(12_000_000),

  // Gmail API OAuth credentials are optional until internal daily summaries are enabled.
  GMAIL_OAUTH_CLIENT_ID: z.string().default(''),
  GMAIL_OAUTH_CLIENT_SECRET: z.string().default(''),
  GMAIL_OAUTH_REFRESH_TOKEN: z.string().default(''),
  GMAIL_SENDER_EMAIL: z.string().default('').refine(value => !value || z.email().safeParse(value).success, 'GMAIL_SENDER_EMAIL deve ser um e-mail válido.'),
  GMAIL_SENDER_NAME: z.string().trim().min(1).default('JCK/Checky — Resumo financeiro'),
  EMAIL_DAILY_SUMMARY_USER_ALLOWLIST: z.string().default('').transform(value => [...new Set(value.split(',').map(email => email.trim().toLowerCase()).filter(Boolean))]).pipe(z.array(z.email())),

  // Ingestão de boletos por e-mail (Fase A: tudo cai na fila de revisão). Desligada por padrão.
  // Exige que o refresh token do Gmail tenha também o escopo gmail.readonly.
  GMAIL_INGEST_ENABLED: z.string().default('false').transform(value => value.trim().toLowerCase() === 'true'),
  // Query de busca do Gmail que CONFINA o que o worker lê (ex.: um rótulo). Nunca lê fora disto.
  GMAIL_INGEST_QUERY: z.string().trim().min(1).default('has:attachment newer_than:14d'),
  GMAIL_INGEST_MAX: z.coerce.number().int().min(1).max(100).default(25),
}).superRefine((value, ctx) => {
  const oauthCredentials = [value.GMAIL_OAUTH_CLIENT_ID, value.GMAIL_OAUTH_CLIENT_SECRET, value.GMAIL_OAUTH_REFRESH_TOKEN];
  if (oauthCredentials.some(Boolean) && (oauthCredentials.some(field => !field) || !value.GMAIL_SENDER_EMAIL)) {
    ctx.addIssue({ code: 'custom', path: ['GMAIL_OAUTH_CLIENT_ID'], message: 'Configure juntos o client ID, client secret, refresh token e e-mail remetente do Gmail.' });
  }
});

export type AppConfig = Readonly<
  z.infer<typeof EnvSchema> & {
    isProduction: boolean;
    isDevelopment: boolean;
    isTest: boolean;
    corsOrigins: string[];
  }
>;

let cached: AppConfig | null = null;

/** Parses process.env once. Throws a clear aggregated error when configuration is invalid. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => `  - ${issue.path.join('.') || '(env)'}: ${issue.message}`);
    throw new Error(`Configuração inválida. Corrija as variáveis de ambiente:\n${lines.join('\n')}`);
  }
  const data = parsed.data;
  cached = Object.freeze({
    ...data,
    isProduction: data.APP_ENV === 'production',
    isDevelopment: data.APP_ENV === 'development',
    isTest: data.APP_ENV === 'test',
    corsOrigins: data.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
  });
  return cached;
}

/** For tests that need to re-read env after mutating process.env. */
export function resetConfigCache(): void {
  cached = null;
}
