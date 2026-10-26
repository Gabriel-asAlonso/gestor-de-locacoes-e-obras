/** Request schemas for authentication. `.strict()` blocks unexpected fields. */
import { z } from 'zod';

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('E-mail inválido.').max(254),
    senha: z.string().min(1, 'Senha é obrigatória.').max(200),
  })
  .strict();

export const registrationSchema = z
  .object({
    nome: z.string().trim().min(2, 'Informe o nome completo.').max(200),
    email: z.string().trim().toLowerCase().email('E-mail inválido.').max(254),
    senha: z.string().min(8, 'A senha deve ter ao menos 8 caracteres.').max(200),
  })
  .strict();

export const refreshSchema = z
  .object({ refreshToken: z.string().min(1, 'Refresh token é obrigatório.').max(4096) })
  .strict();

/** Personal password rules, shared by the mandatory change and future self-service changes. */
export const personalPassword = z.string()
  .min(8, 'A senha deve ter ao menos 8 caracteres.').max(200, 'A senha deve ter no máximo 200 caracteres.')
  .regex(/\p{L}/u, 'A senha deve conter ao menos uma letra.')
  .regex(/\d/, 'A senha deve conter ao menos um número.');

export const changePasswordSchema = z
  .object({ senhaAtual: z.string().min(1).max(200).optional(), novaSenha: personalPassword })
  .strict();

export const logoutSchema = z
  .object({ refreshToken: z.string().min(1).max(4096).optional() })
  .strict();

export type LoginDto = z.infer<typeof loginSchema>;
export type RegistrationDto = z.infer<typeof registrationSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
