import { z } from 'zod';

export const propertyActionDraftSchema = z.object({
  kind: z.literal('property.create'),
  step: z.enum(['nome', 'endereco', 'carteira', 'correcao']),
  fields: z.object({
    nome: z.string().trim().max(200).nullable(),
    endereco: z.string().trim().max(500).nullable(),
    carteiraNome: z.string().trim().max(200).nullable(),
  }).strict(),
}).strict();
export type PropertyActionDraft = z.infer<typeof propertyActionDraftSchema>;

export const portfolioActionDraftSchema = z.object({
  kind: z.literal('portfolio.create'),
  step: z.enum(['nome', 'titularNome', 'titularDocumento', 'correcao']),
  fields: z.object({
    nome: z.string().trim().max(200).nullable(),
    titularNome: z.string().trim().max(200).nullable(),
    titularDocumento: z.string().trim().max(32).nullable(),
  }).strict(),
}).strict();
export type PortfolioActionDraft = z.infer<typeof portfolioActionDraftSchema>;

export const propertyCreateActionSchema = z.object({ confirmationToken: z.string().min(20).max(4096) }).strict();
export type PropertyCreateAction = z.infer<typeof propertyCreateActionSchema>;
export const portfolioCreateActionSchema = propertyCreateActionSchema;
export type PortfolioCreateAction = z.infer<typeof portfolioCreateActionSchema>;
