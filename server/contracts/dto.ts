import { z } from 'zod';
import { domains } from '../../db/domains.ts';
import { propertyWithUnitsCreateSchema } from '../properties/dto.ts';

const optionalText = (maximum: number) => z.string().trim().max(maximum).nullish().transform((value) => value || null);
const dateString = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD).');
const optionalDate = z.string().trim().nullish().transform((value) => value?.trim() || null)
  .refine((value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value), { message: 'Data inválida (use AAAA-MM-DD).' });
const optionalDecimal = z.string().trim().nullish().transform((value) => value?.trim() || null)
  .refine((value) => value === null || /^\d+(\.\d{1,2})?$/.test(value), { message: 'Valor decimal inválido (use até duas casas).' });
const unitRentSchema = z.array(z.object({ unidadeId: z.string().uuid(), aluguelMensal: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Informe o aluguel da unidade.') }).strict()).min(1).max(200);
const cents = (value: string) => Math.round(Number(value) * 100);

export const contractListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  carteiraId: z.string().uuid().optional(),
  imovelId: z.string().uuid().optional(),
  locatarioId: z.string().uuid().optional(),
  estado: z.enum(domains.contrato).optional(),
  sortBy: z.enum(['codigo', 'inicio', 'createdAt']).default('inicio'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
}).strict().refine((value) => Boolean(value.page) === Boolean(value.limit), { message: 'page e limit devem ser informados juntos.' });

/** Contract terms: the only part of a contract that can still change after it is issued (see the DB triggers). */
const contractTermsSchema = z.object({
  inicio: dateString,
  terminoPrevisto: dateString,
  aluguelMensal: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Aluguel inválido.'),
  diaVencimento: z.number().int().min(1).max(31),
  indiceReajuste: optionalText(40),
  mesReajuste: z.number().int().min(1).max(12).nullish(),
  formaPagamentoPrevista: z.enum(domains.pagamento).nullish(),
  formaPagamentoTexto: optionalText(40),
  observacoes: optionalText(5000),
  finalidade: optionalText(40),
  dataOcupacao: optionalDate,
  dataAssinatura: optionalDate,
  referenciaPagamento: optionalText(40),
  periodicidadeReajusteMeses: z.number().int().min(1).max(120).nullish(),
  multaAtrasoPercentual: optionalDecimal,
  jurosMensalPercentual: optionalDecimal,
  canalEnvio: optionalText(40),
  garantiaTipo: optionalText(60),
  garantiaDetalhe: optionalText(5000),
  regraPrimeiraCobranca: optionalText(60),
  nomeDocumento: optionalText(255),
});

export const contractCreateBaseSchema = contractTermsSchema.extend({
  imovelId: z.string().uuid(),
  locatarioId: z.string().uuid(),
  unidadeIds: z.array(z.string().uuid()).min(1, 'Selecione ao menos uma unidade.'),
  encargos: z.array(z.object({
    nome: z.string().trim().min(1).max(100),
    natureza: z.enum(domains.natureza),
    valorBase: optionalDecimal,
  })).min(1, 'Informe ao menos um item de composição.'),
}).strict();

export const contractCreateSchema = contractCreateBaseSchema.extend({ alugueisPorUnidade: unitRentSchema }).strict()
  .refine((value) => value.terminoPrevisto >= value.inicio, { message: 'O término deve ser posterior ao início.', path: ['terminoPrevisto'] })
  .refine((value) => value.encargos.filter((item) => item.natureza === 'aluguel').length <= 1, { message: 'Apenas um item de aluguel é permitido.', path: ['encargos'] })
  .superRefine((value, context) => {
    const unitIds = value.alugueisPorUnidade.map((item) => item.unidadeId);
    if (new Set(unitIds).size !== unitIds.length || unitIds.length !== value.unidadeIds.length || unitIds.some((id) => !value.unidadeIds.includes(id))) {
      context.addIssue({ code: 'custom', message: 'Informe o aluguel de cada unidade vinculada, sem duplicar unidades.', path: ['alugueisPorUnidade'] });
    }
    if (value.alugueisPorUnidade.some((item) => cents(item.aluguelMensal) <= 0)) {
      context.addIssue({ code: 'custom', message: 'O aluguel de cada unidade deve ser maior que zero.', path: ['alugueisPorUnidade'] });
    }
    if (value.alugueisPorUnidade.reduce((sum, item) => sum + cents(item.aluguelMensal), 0) !== cents(value.aluguelMensal)) {
      context.addIssue({ code: 'custom', message: 'A soma dos aluguéis por unidade deve ser igual ao aluguel total do contrato.', path: ['alugueisPorUnidade'] });
    }
  });

/** 3.2.3 — implantação completa: imóvel + unidades (schema de 3.2.2) mais os termos do contrato para um
 * locatário já existente. O rateio do aluguel pelas unidades é calculado no servidor após criá-las. */
export const propertyWithContractCreateSchema = propertyWithUnitsCreateSchema.extend({
  locatarioId: z.string().uuid(),
  inicio: dateString,
  terminoPrevisto: dateString,
  aluguelMensal: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Aluguel inválido.'),
  diaVencimento: z.number().int().min(1).max(31),
}).strict().refine((value) => value.terminoPrevisto >= value.inicio, { message: 'O término deve ser posterior ao início.', path: ['terminoPrevisto'] });
export type PropertyWithContractCreateDto = z.infer<typeof propertyWithContractCreateSchema>;

// Parties, units and composition are immutable once issued (an amendment is a future feature), so they are not accepted here.
export const contractPatchSchema = contractTermsSchema.partial().extend({ alugueisPorUnidade: unitRentSchema.optional() }).strict().refine((value) => Object.keys(value).length > 0, { message: 'Informe ao menos um campo.' })
  .refine((value) => value.aluguelMensal === undefined || Number(value.aluguelMensal) > 0, { message: 'Informe um aluguel maior que zero.', path: ['aluguelMensal'] });

export const contractIdSchema = z.object({ id: z.string().uuid() }).strict();
export type ContractListQuery = z.infer<typeof contractListQuerySchema>;
export type ContractCreateDto = z.infer<typeof contractCreateSchema>;
export type ContractPatchDto = z.infer<typeof contractPatchSchema>;
