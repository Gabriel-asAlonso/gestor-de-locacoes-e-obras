/** Request schemas for the users module. `.strict()` blocks unknown/system-controlled fields. */
import { z } from 'zod';
import { DELEGABLE_PERMISSIONS } from '../permissions/permissions.ts';
import { domains } from '../../db/domains.ts';

/** Master is never assignable by any flow; it exists only through the bootstrap script. */
const managedRole = z.enum(['usuario', 'gestor']);
const nome = z.string().trim().min(1, 'Nome é obrigatório.').max(200);
const email = z.string().trim().toLowerCase().email('E-mail inválido.').max(254);
const permissionCode = z.enum([DELEGABLE_PERMISSIONS[0]!, ...DELEGABLE_PERMISSIONS.slice(1)]);
const permissionList = z.array(permissionCode).max(DELEGABLE_PERMISSIONS.length)
  .refine(values => new Set(values).size === values.length, 'Permissões repetidas não são permitidas.');

export const createUserSchema = z
  .object({
    nome,
    email,
    senha: z.string().min(8, 'A senha deve ter ao menos 8 caracteres.').max(200),
    papel: managedRole.default('usuario'),
    permissoes: permissionList.default([]),
  })
  .strict();

export const updateUserSchema = z
  .object({ nome: nome.optional(), email: email.optional(), papel: managedRole.optional() })
  .strict()
  .refine(data => data.nome !== undefined || data.email !== undefined || data.papel !== undefined, 'Informe ao menos um campo para alterar.');

/** Provisional password set by Master/Gestor; the owner replaces it on the next login. */
export const resetPasswordSchema = z
  .object({ senha: z.string().min(8, 'A senha provisória deve ter ao menos 8 caracteres.').max(200) })
  .strict();

export const userIdParamSchema = z.object({ id: z.string().uuid('Identificador inválido.') }).strict();
export const userListQuerySchema = z.object({ status: z.enum(domains.usuarioStatus).optional() }).strict();
export const permissionSetSchema = z.object({ permissoes: permissionList }).strict();

export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
