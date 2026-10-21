import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../common/types.ts';
import { ForbiddenError } from '../common/errors.ts';
import { readParams } from '../common/validation.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { hasPermission } from '../roles/roles.ts';
import { documentReadPermissions, readDocumentContent } from './documents.service.ts';

export const documentsRoutes = new Hono<AppEnv>();
documentsRoutes.use('*', requireAuth);
documentsRoutes.get('/:id/conteudo', async (c) => {
  const { id } = readParams(c, z.object({ id: z.string().uuid() }).strict());
  const requiredPermissions = await documentReadPermissions(id);
  const user = c.get('user');
  if (!requiredPermissions.some((permission) => hasPermission(user.perfilCodigo, c.get('permissions'), permission))) {
    throw new ForbiddenError('Você não possui permissão para acessar o recurso vinculado a este documento.');
  }
  const document = await readDocumentContent(id);
  const safeName = document.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/[\r\n"]/g, '_');
  const encodedName = encodeURIComponent(document.nome).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(document.bytes, { headers: {
    'Content-Type': document.mimeType,
    'Content-Disposition': `attachment; filename="${safeName}"; filename*=UTF-8''${encodedName}`,
    'Cache-Control': 'private, no-store',
  } });
});
