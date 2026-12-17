import { z } from 'zod';
import { ASSISTANT_SCREENS } from './assistant.catalog.ts';
import { portfolioActionDraftSchema, propertyActionDraftSchema } from './actions.dto.ts';
import { rentalIncomeDraftSchema } from './reports.dto.ts';

const screen = z.enum(ASSISTANT_SCREENS);

export const assistantChatSchema = z.object({
  question: z.string().trim().min(1).max(1200),
  screen: screen.nullable().optional(),
  history: z.array(z.object({ role: z.enum(['user','assistant']), content: z.string().trim().min(1).max(900) }).strict()).max(6).default([]),
  actionDraft: propertyActionDraftSchema.nullable().optional(),
  portfolioActionDraft: portfolioActionDraftSchema.nullable().optional(),
  reportDraft: rentalIncomeDraftSchema.nullable().optional(),
  pendingOperationToken: z.string().uuid().optional(),
  imageAttachmentToken: z.string().uuid().optional(),
  spreadsheetContext: z.object({
    title: z.string().trim().max(100),
    fileName: z.string().trim().max(180),
    mode: z.enum(['create', 'update']),
    rowCount: z.number().int().nonnegative(),
    validCount: z.number().int().nonnegative(),
    unchanged: z.number().int().nonnegative(),
    columns: z.array(z.string().trim().max(120)).max(30),
    rows: z.array(z.object({ line: z.number().int().positive(), values: z.array(z.string().max(500)).max(30) }).strict()).max(30),
    result: z.object({ created: z.number().int().nonnegative(), updated: z.number().int().nonnegative(), failed: z.number().int().nonnegative() }).strict().optional(),
  }).strict().optional(),
}).strict();
export type AssistantChatInput = z.infer<typeof assistantChatSchema>;

export const operationConfirmationSchema = z.object({ token: z.string().uuid() }).strict();

/** Reviewed fields from an extracted nota/recibo, used to prepare a confirmable despesa. */
export const documentExpenseSchema = z.object({
  fornecedorId: z.string().uuid(),
  categoriaId: z.string().uuid(),
  descricao: z.string().trim().min(1).max(500),
  valor: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Informe o valor no formato 0.00.'),
  vencimento: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe o vencimento no formato AAAA-MM-DD.'),
  competencia: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Informe a competência no formato AAAA-MM.').optional(),
  numeroDocumento: z.string().trim().max(100).optional(),
}).strict();
export type DocumentExpenseInput = z.infer<typeof documentExpenseSchema>;
export const registrationFormSchema = z.strictObject({
  token: z.uuid(),
  data: z.record(z.string(), z.union([z.string().max(1500), z.number(), z.boolean()])),
});

export const escalationCreateSchema = z.object({
  screen: screen,
  question: z.string().trim().min(1).max(1200),
  summary: z.string().trim().max(1200).optional().default(''),
}).strict();
export type EscalationCreateInput = z.infer<typeof escalationCreateSchema>;

export const escalationIdSchema = z.object({ id: z.string().uuid() }).strict();
export const escalationStatusSchema = z.object({ status: z.enum(['em_andamento','resolvida']) }).strict();
export const escalationReplySchema = z.object({ resposta: z.string().trim().min(1).max(4000) }).strict();
export type EscalationReplyInput = z.infer<typeof escalationReplySchema>;
