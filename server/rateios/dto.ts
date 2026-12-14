import { z } from 'zod';

const competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Informe uma competência no formato AAAA-MM.');
const decimal = z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Informe um percentual ou valor com até duas casas decimais.');

export const rateioRuleCreateSchema = z.object({
  alvoTipo: z.enum(['imovel', 'unidade']),
  imovelId: z.string().uuid(),
  unidadeId: z.string().uuid().nullish().transform(value => value || null),
  vigenteDesde: competencia,
  distribuicoes: z.array(z.object({ socioId: z.string().uuid(), percentual: decimal }).strict()).max(200),
}).strict().superRefine((value, context) => {
  if ((value.alvoTipo === 'imovel' && value.unidadeId) || (value.alvoTipo === 'unidade' && !value.unidadeId)) {
    context.addIssue({ code: 'custom', message: 'Informe o destino correspondente ao tipo de regra.', path: ['unidadeId'] });
  }
  if (new Set(value.distribuicoes.map(row => row.socioId)).size !== value.distribuicoes.length) {
    context.addIssue({ code: 'custom', message: 'Cada sócio pode aparecer apenas uma vez na regra.', path: ['distribuicoes'] });
  }
});

export const propertyIdSchema = z.object({ imovelId: z.string().uuid() }).strict();
export const expenseIdSchema = z.object({ despesaId: z.string().uuid() }).strict();
export const expenseUnitSplitSchema = z.object({
  alocacoes: z.array(z.object({ unidadeId: z.string().uuid(), valor: decimal }).strict()).max(500),
}).strict().superRefine((value, context) => {
  if (new Set(value.alocacoes.map(row => row.unidadeId)).size !== value.alocacoes.length) {
    context.addIssue({ code: 'custom', message: 'Cada unidade pode aparecer apenas uma vez.', path: ['alocacoes'] });
  }
});
export const apurationQuerySchema = z.object({ competencia }).strict();
export const closePeriodSchema = z.object({ competencia, motivo: z.string().trim().max(1000).nullish().transform(value => value?.trim() || null) }).strict();
export const closeHistoryParamsSchema = z.object({ competencia }).strict();

export type RateioRuleCreateDto = z.infer<typeof rateioRuleCreateSchema>;
export type ExpenseUnitSplitDto = z.infer<typeof expenseUnitSplitSchema>;
