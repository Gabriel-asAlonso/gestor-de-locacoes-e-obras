import { randomUUID } from 'node:crypto';
import { ConflictError, ForbiddenError, TooManyRequestsError } from '../common/errors.ts';
import { validateFinancialDocumentUpload } from '../documents/documents.service.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';

export type DocumentUploadPrincipal = {
  userId: string;
  sessionId: string;
  permissions: readonly string[];
};

type PendingDocument = {
  token: string;
  userId: string;
  sessionId: string;
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  size: number;
  expiresAt: number;
  cleanup: ReturnType<typeof setTimeout>;
};

const DOCUMENT_TTL_MS = 10 * 60_000;
const MAX_PENDING_BYTES = 40 * 1024 * 1024;

function requirePermission(principal: DocumentUploadPrincipal) {
  if (!principal.permissions.includes(PERMISSIONS.DESPESAS_CRIAR)) {
    throw new ForbiddenError('Você precisa de permissão para lançar despesas para analisar notas e recibos.');
  }
}

/** In-memory staging of a nota/recibo for AI extraction, scoped to the user's session and short-lived.
 * The bytes never touch disk: they are read once for the vision call and dropped on confirm, cancel or TTL. */
export function createFinancialDocumentUploads() {
  const pending = new Map<string, PendingDocument>();

  function cleanupExpired() {
    const now = Date.now();
    for (const [token, document] of pending) {
      if (document.expiresAt <= now) {
        clearTimeout(document.cleanup);
        pending.delete(token);
      }
    }
  }

  function requirePending(token: string, principal: DocumentUploadPrincipal) {
    requirePermission(principal);
    cleanupExpired();
    const document = pending.get(token);
    if (!document) throw new ConflictError('O documento temporário expirou. Anexe novamente para continuar.');
    if (document.userId !== principal.userId || document.sessionId !== principal.sessionId) {
      throw new ForbiddenError('Este documento pertence a outra sessão.');
    }
    return document;
  }

  function metadata(document: PendingDocument) {
    return { token: document.token, fileName: document.fileName, mimeType: document.mimeType, size: document.size };
  }

  return {
    async stage(file: File, principal: DocumentUploadPrincipal) {
      requirePermission(principal);
      cleanupExpired();
      const validated = await validateFinancialDocumentUpload(file);
      const stagedBytes = [...pending.values()].reduce((total, document) => total + document.size, 0);
      if (stagedBytes + validated.bytes.byteLength > MAX_PENDING_BYTES) {
        throw new TooManyRequestsError('Há outros documentos aguardando análise. Aguarde alguns minutos e tente novamente.');
      }
      const token = randomUUID();
      const document: PendingDocument = {
        token, userId: principal.userId, sessionId: principal.sessionId,
        bytes: validated.bytes, fileName: validated.name, mimeType: validated.mimeType,
        size: validated.bytes.byteLength,
        expiresAt: Date.now() + DOCUMENT_TTL_MS,
        cleanup: setTimeout(() => pending.delete(token), DOCUMENT_TTL_MS),
      };
      document.cleanup.unref?.();
      pending.set(token, document);
      return { ...metadata(document), expiresInSeconds: DOCUMENT_TTL_MS / 1000 };
    },

    /** Returns the staged bytes for the vision call. The document stays staged so the user can retry. */
    read(token: string, principal: DocumentUploadPrincipal) {
      const document = requirePending(token, principal);
      return { bytes: document.bytes, mimeType: document.mimeType, fileName: document.fileName };
    },

    cancel(token: string, principal: DocumentUploadPrincipal) {
      const document = requirePending(token, principal);
      clearTimeout(document.cleanup);
      pending.delete(token);
    },
  };
}

export type FinancialDocumentUploads = ReturnType<typeof createFinancialDocumentUploads>;
