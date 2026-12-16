import { randomUUID } from 'node:crypto';
import { loadConfig } from '../config/env.ts';

export interface GmailMessageInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface GmailSendResult { messageId: string }

function safeHeader(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized || /[\r\n]/.test(normalized)) throw new Error(`${label} inválido.`);
  return normalized;
}

function safeEmail(value: string, label: string): string {
  const address = safeHeader(value, label);
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) throw new Error(`${label} inválido.`);
  return address;
}

function encodedHeader(value: string): string {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function base64Lines(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').trimEnd();
}

function mimeMessage(input: GmailMessageInput, senderEmail: string, senderName: string): string {
  const to = safeEmail(input.to, 'Destinatário');
  const subject = safeHeader(input.subject, 'Assunto');
  const boundary = `jck-${randomUUID()}`;
  return [
    `From: ${encodedHeader(safeHeader(senderName, 'Nome remetente'))} <${safeEmail(senderEmail, 'E-mail remetente')}>`,
    `To: ${to}`,
    `Subject: ${encodedHeader(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(input.text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(input.html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

async function accessToken(): Promise<string> {
  const config = loadConfig();
  if (!config.GMAIL_OAUTH_CLIENT_ID || !config.GMAIL_OAUTH_CLIENT_SECRET || !config.GMAIL_OAUTH_REFRESH_TOKEN || !config.GMAIL_SENDER_EMAIL) {
    throw new Error('Envio Gmail não configurado. Preencha as credenciais OAuth e GMAIL_SENDER_EMAIL no ambiente do servidor.');
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.GMAIL_OAUTH_CLIENT_ID,
      client_secret: config.GMAIL_OAUTH_CLIENT_SECRET,
      refresh_token: config.GMAIL_OAUTH_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Falha ao autenticar no Gmail (HTTP ${response.status}).`);
  const payload = await response.json() as { access_token?: string };
  if (!payload.access_token) throw new Error('Gmail não retornou token de acesso.');
  return payload.access_token;
}

/** Sends one internally addressed message through the configured Google mailbox. */
export async function sendGmailMessage(input: GmailMessageInput): Promise<GmailSendResult> {
  const config = loadConfig();
  const token = await accessToken();
  const raw = Buffer.from(mimeMessage(input, config.GMAIL_SENDER_EMAIL, config.GMAIL_SENDER_NAME), 'utf8').toString('base64url');
  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Falha ao enviar pelo Gmail (HTTP ${response.status}).`);
  const payload = await response.json() as { id?: string };
  if (!payload.id) throw new Error('Gmail aceitou o envio sem retornar o identificador da mensagem.');
  return { messageId: payload.id };
}

// --- Leitura da caixa (ingestão de boletos) ---------------------------------
// Exige que o refresh token tenha também o escopo gmail.readonly. As funções abaixo
// só são chamadas pelo worker de ingestão e ficam confinadas pela query de configuração.

export interface GmailAttachmentRef { attachmentId: string; filename: string; mimeType: string; size: number }
export interface GmailMessageSummary {
  id: string; threadId: string; from: string; subject: string; receivedAt: string | null; attachments: GmailAttachmentRef[];
}

interface GmailPart { filename?: string; mimeType?: string; body?: { attachmentId?: string; size?: number }; parts?: GmailPart[] }

async function gmailGet<T>(path: string): Promise<T> {
  const token = await accessToken();
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Falha ao ler no Gmail (HTTP ${response.status}).`);
  return await response.json() as T;
}

function header(headers: Array<{ name?: string; value?: string }> | undefined, name: string): string {
  return headers?.find(h => (h.name ?? '').toLowerCase() === name.toLowerCase())?.value ?? '';
}

/** Collects every attachment part (recursively) that carries a filename and an attachmentId. */
function collectAttachments(part: GmailPart | undefined, into: GmailAttachmentRef[]): void {
  if (!part) return;
  if (part.filename && part.body?.attachmentId) {
    into.push({ attachmentId: part.body.attachmentId, filename: part.filename, mimeType: part.mimeType ?? 'application/octet-stream', size: part.body.size ?? 0 });
  }
  for (const child of part.parts ?? []) collectAttachments(child, into);
}

/** Lists message ids matching the configured confinement query (e.g. a label), newest first. */
export async function listGmailMessageIds(query: string, max: number): Promise<Array<{ id: string; threadId: string }>> {
  const params = new URLSearchParams({ q: query, maxResults: String(Math.max(1, Math.min(max, 100))) });
  const payload = await gmailGet<{ messages?: Array<{ id: string; threadId: string }> }>(`messages?${params.toString()}`);
  return payload.messages ?? [];
}

/** Fetches one message's envelope and attachment references (no bodies). */
export async function getGmailMessage(id: string): Promise<GmailMessageSummary> {
  const payload = await gmailGet<{ id: string; threadId: string; internalDate?: string; payload?: GmailPart & { headers?: Array<{ name?: string; value?: string }> } }>(`messages/${encodeURIComponent(id)}?format=full`);
  const attachments: GmailAttachmentRef[] = [];
  collectAttachments(payload.payload, attachments);
  const receivedAt = payload.internalDate ? new Date(Number(payload.internalDate)).toISOString() : null;
  return {
    id: payload.id, threadId: payload.threadId,
    from: header(payload.payload?.headers, 'From'), subject: header(payload.payload?.headers, 'Subject'),
    receivedAt, attachments,
  };
}

/** Downloads one attachment's bytes. */
export async function getGmailAttachment(messageId: string, attachmentId: string): Promise<Buffer> {
  const payload = await gmailGet<{ data?: string }>(`messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`);
  if (!payload.data) throw new Error('Gmail retornou anexo sem conteúdo.');
  return Buffer.from(payload.data, 'base64url');
}
