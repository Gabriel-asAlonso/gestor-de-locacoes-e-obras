import { z } from 'zod';

export const supplierListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
}).strict().refine((value) => Boolean(value.page) === Boolean(value.limit), { message: 'page e limit devem ser informados juntos.' });

// Fornecedor: nome e telefone são os dados de cadastro confirmados; não exigir CNPJ/banco/endereço.
export const supplierCreateSchema = z.object({ nome: z.string().trim().min(1).max(200), telefone: z.string().trim().min(1).max(32).regex(/^[+\d\s().-]+$/, 'Informe um telefone válido.').refine(value => /^\d{8,15}$/.test(value.replace(/\D/g, '')), 'Informe um telefone com 8 a 15 dígitos.').nullish() }).strict();
export const supplierIdSchema = z.object({ id: z.string().uuid() }).strict();

export type SupplierListQuery = z.infer<typeof supplierListQuerySchema>;
export type SupplierCreateDto = z.infer<typeof supplierCreateSchema>;
