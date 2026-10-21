import { z } from 'zod';
import { domains } from '../../db/domains.ts';

const optionalText = (maximum: number) => z.string().trim().max(maximum).nullish().transform((value) => value || null);

export const issueListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  lote: z.string().trim().max(40).optional(),
  categoria: z.enum(domains.migracaoCategoria).optional(),
  severidade: z.enum(domains.severidade).optional(),
  situacao: z.enum(['abertas', 'resolvidas', 'todas']).default('abertas'),
}).strict();

export const issueIdSchema = z.object({ id: z.string().uuid() }).strict();
export const issueResolveSchema = z.object({ resolucao: optionalText(5000) }).strict();

/** Shape written by the import script; `codigo` is stable so re-running a batch never duplicates. */
export const issueImportSchema = z.object({
  codigo: z.string().trim().min(1).max(32),
  categoria: z.enum(domains.migracaoCategoria),
  severidade: z.enum(domains.severidade).default('atencao'),
  titulo: z.string().trim().min(1).max(200),
  descricao: z.string().trim().min(1).max(5000),
  arquivo: optionalText(255),
  referencia: optionalText(200),
  entidade: optionalText(64),
  registroCodigo: optionalText(32),
  acaoSugerida: optionalText(5000),
}).strict();

export type IssueListQuery = z.infer<typeof issueListQuerySchema>;
export type IssueResolveDto = z.infer<typeof issueResolveSchema>;
export type IssueImportDto = z.input<typeof issueImportSchema>;
