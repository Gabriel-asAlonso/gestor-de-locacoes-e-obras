import { Hono } from 'hono';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { email_preferencias, locatarios } from '../../db/schema.ts';
import { DEFAULT_EMAIL_PREFERENCES, EMAIL_TIMEZONES, normalizeEmailPreferences } from '../../shared/email-preferences.ts';
import { withRead, withTransaction } from '../database/connection.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import type { AppEnv } from '../common/types.ts';
import { ForbiddenError, ValidationError } from '../common/errors.ts';
import { readJson } from '../common/validation.ts';
import { ok } from '../common/http.ts';
import { isMasterRole } from '../roles/roles.ts';

export const emailPreferencesSchema = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), timezone: z.enum(EMAIL_TIMEZONES),
  destinatarioEmail: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
  content: z.object({ dueSoon: z.boolean(), overdue: z.boolean(), newCharges: z.boolean(), receipts: z.boolean(), payables: z.boolean().default(true), contractExpirations: z.boolean().default(true) }).strict(),
}).strict();

export const emailPreferencesRoutes = new Hono<AppEnv>();
emailPreferencesRoutes.use('*', requireAuth, async (c, next) => {
  if (!c.get('permissions').some(permission => ['cobrancas:ler', 'negociacoes:ler', 'recebimentos:ler', 'despesas:ler', 'contratos:ler'].includes(permission))) throw new ForbiddenError('Sem acesso ao resumo financeiro.');
  await next();
});
emailPreferencesRoutes.get('/', async c => {
  const user = c.get('user');
  const [row] = await withRead(db => db.select().from(email_preferencias).where(eq(email_preferencias.usuario_id, user.id)));
  const preferences = normalizeEmailPreferences(row?.preferencias ?? DEFAULT_EMAIL_PREFERENCES);
  if (isMasterRole(user.perfilCodigo)) preferences.destinatarioEmail ||= user.email;
  else delete preferences.destinatarioEmail;
  return ok(c, preferences);
});
emailPreferencesRoutes.put('/', async c => {
  const input = await readJson(c, emailPreferencesSchema);
  const user = c.get('user');
  const master = isMasterRole(user.perfilCodigo);
  if (!master && input.destinatarioEmail !== undefined) throw new ForbiddenError('Somente o administrador pode alterar o destinatário dos avisos.');
  if (master && input.destinatarioEmail?.trim()) {
    const destination = input.destinatarioEmail.trim().toLowerCase();
    const [tenant] = await withRead(db => db.select({ id: locatarios.id }).from(locatarios)
      .where(sql`lower(trim(${locatarios.email})) = ${destination}`).limit(1));
    if (tenant) throw new ValidationError('Esse endereço está cadastrado como e-mail de um locatário. Configure um endereço interno.');
  }
  const [existing] = await withRead(db => db.select().from(email_preferencias).where(eq(email_preferencias.usuario_id, user.id)));
  const previous = normalizeEmailPreferences(existing?.preferencias);
  const preferences = normalizeEmailPreferences({ ...input, destinatarioEmail: master ? (input.destinatarioEmail?.trim() || previous.destinatarioEmail || user.email) : undefined });
  const userId = user.id;
  await withTransaction({ actorId: userId, reason: 'Atualização das preferências de e-mail', module: 'email' }, async (db, audit) => {
    await db.insert(email_preferencias).values({ usuario_id: userId, preferencias: preferences, created_by: audit.created_by, updated_by: audit.updated_by })
      .onConflictDoUpdate({ target: email_preferencias.usuario_id, set: { preferencias: preferences, updated_at: audit.updated_at, updated_by: audit.updated_by } });
  });
  return ok(c, preferences);
});
