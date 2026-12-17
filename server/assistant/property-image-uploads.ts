import { randomUUID } from 'node:crypto';
import { ConflictError, ForbiddenError, TooManyRequestsError } from '../common/errors.ts';
import { addPropertyDocument, validatePropertyImageUpload } from '../documents/documents.service.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { findProperty } from '../properties/properties.service.ts';

export type ImageUploadPrincipal = {
  userId: string;
  sessionId: string;
  permissions: readonly string[];
};

type PendingImage = {
  token: string;
  userId: string;
  sessionId: string;
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  size: number;
  propertyId?: string;
  propertyName?: string;
  propertyAddress?: string;
  proposalReady: boolean;
  expiresAt: number;
  cleanup: ReturnType<typeof setTimeout>;
};

const IMAGE_TTL_MS = 10 * 60_000;
const MAX_PENDING_BYTES = 50 * 1024 * 1024;
const imagePermissions = [PERMISSIONS.IMOVEIS_LER, PERMISSIONS.IMOVEIS_EDITAR];

function requireImagePermissions(principal: ImageUploadPrincipal) {
  if (!imagePermissions.every(permission => principal.permissions.includes(permission))) {
    throw new ForbiddenError('Você precisa ter permissão para consultar e editar imóveis para anexar imagens.');
  }
}

export function createPropertyImageUploads() {
  const pending = new Map<string, PendingImage>();

  function cleanupExpired() {
    const now = Date.now();
    for (const [token, image] of pending) {
      if (image.expiresAt <= now) {
        clearTimeout(image.cleanup);
        pending.delete(token);
      }
    }
  }

  function requirePending(token: string, principal: ImageUploadPrincipal) {
    requireImagePermissions(principal);
    cleanupExpired();
    const image = pending.get(token);
    if (!image) throw new ConflictError('A imagem temporária expirou. Anexe novamente para continuar.');
    if (image.userId !== principal.userId || image.sessionId !== principal.sessionId) {
      throw new ForbiddenError('Esta imagem pertence a outra sessão.');
    }
    return image;
  }

  function metadata(image: PendingImage) {
    return { token: image.token, fileName: image.fileName, mimeType: image.mimeType, size: image.size };
  }

  return {
    async stage(file: File, principal: ImageUploadPrincipal) {
      requireImagePermissions(principal);
      cleanupExpired();
      const validated = await validatePropertyImageUpload(file);
      const stagedBytes = [...pending.values()].reduce((total, image) => total + image.size, 0);
      if (stagedBytes + validated.bytes.byteLength > MAX_PENDING_BYTES) {
        throw new TooManyRequestsError('Há outras imagens aguardando confirmação. Aguarde alguns minutos e tente novamente.');
      }

      const token = randomUUID();
      const image: PendingImage = {
        token, userId: principal.userId, sessionId: principal.sessionId,
        bytes: validated.bytes, fileName: validated.name, mimeType: validated.mimeType,
        size: validated.bytes.byteLength, proposalReady: false,
        expiresAt: Date.now() + IMAGE_TTL_MS,
        cleanup: setTimeout(() => pending.delete(token), IMAGE_TTL_MS),
      };
      image.cleanup.unref?.();
      pending.set(token, image);
      return { ...metadata(image), expiresInSeconds: IMAGE_TTL_MS / 1000 };
    },

    describe(token: string, principal: ImageUploadPrincipal) {
      const image = requirePending(token, principal);
      return { fileName: image.fileName, mimeType: image.mimeType, size: image.size };
    },

    async prepare(token: string, propertyId: string, principal: ImageUploadPrincipal) {
      const image = requirePending(token, principal);
      const property = await findProperty(propertyId);
      if (!property) throw new ConflictError('Não encontrei esse imóvel ativo. Consulte novamente antes de preparar o anexo.');
      image.propertyId = property.id;
      image.propertyName = property.nome;
      image.propertyAddress = property.endereco;
      image.proposalReady = true;
      return {
        ...metadata(image),
        propertyId: property.id,
        propertyName: property.nome,
        propertyAddress: property.endereco,
      };
    },

    async confirm(token: string, principal: ImageUploadPrincipal) {
      const image = requirePending(token, principal);
      if (!image.proposalReady || !image.propertyId || !image.propertyName || !image.propertyAddress) {
        throw new ConflictError('A imagem ainda não foi preparada para um imóvel. Peça ao assistente para revisar o destino.');
      }
      const file = new File([image.bytes.slice().buffer as ArrayBuffer], image.fileName, { type: image.mimeType });
      const document = await addPropertyDocument(image.propertyId, 'property-photos', file, { actorId: principal.userId });
      clearTimeout(image.cleanup);
      pending.delete(token);
      return { document, propertyName: image.propertyName, propertyAddress: image.propertyAddress };
    },

    cancel(token: string, principal: ImageUploadPrincipal) {
      const image = requirePending(token, principal);
      clearTimeout(image.cleanup);
      pending.delete(token);
    },
  };
}

export type PropertyImageUploads = ReturnType<typeof createPropertyImageUploads>;
