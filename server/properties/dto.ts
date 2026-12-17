import { z } from 'zod';
import { domains } from '../../db/domains.ts';

const optionalText = (maximum: number) => z.string().trim().max(maximum).nullish().transform((value) => value || null);
export const propertyListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(), carteiraId: z.string().uuid().optional(),
  sortBy: z.enum(['nome', 'codigo', 'createdAt']).default('nome'), sortOrder: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).optional(), limit: z.coerce.number().int().min(1).max(200).optional(),
}).strict().refine((value) => Boolean(value.page) === Boolean(value.limit), { message: 'page e limit devem ser informados juntos.' });

export const propertyCreateSchema = z.object({
  carteiraId: z.string().uuid(), nome: z.string().trim().min(1).max(200), endereco: z.string().trim().min(1).max(500),
  tipo: z.enum(domains.imovel).default('edificio_comercial'), cep: optionalText(16), logradouro: optionalText(200),
  numero: optionalText(40), complemento: optionalText(120), bairro: optionalText(120), cidade: optionalText(120),
  uf: z.string().trim().toUpperCase().length(2).nullish().transform((value) => value || null),
  inscricaoMunicipal: optionalText(80), matricula: optionalText(80), cartorioRegistro: optionalText(200),
  gestorDescricao: optionalText(200), observacoes: optionalText(5000),
}).strict();
export const propertyPatchSchema = propertyCreateSchema.partial().refine((value) => Object.keys(value).length > 0, { message: 'Informe ao menos um campo.' });
export const propertyIdSchema = z.object({ id: z.string().uuid() }).strict();

/** 3.2.2 — unidade inicial informada junto com o imóvel (sem imovelId: o imóvel é criado na mesma transação). */
const initialUnitSchema = z.object({
  nome: z.string().trim().min(1).max(200),
  areaPrivativa: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Informe a área privativa da unidade (use até duas casas).'),
  tipo: z.enum(domains.unidade).default('sala_comercial'),
  codigoComercial: optionalText(40),
}).strict();

/** Criação atômica de imóvel com as suas unidades iniciais, numa única confirmação. */
export const propertyWithUnitsCreateSchema = propertyCreateSchema.extend({
  unidades: z.array(initialUnitSchema).min(1, 'Informe ao menos uma unidade.').max(100),
}).strict();

export type PropertyListQuery = z.infer<typeof propertyListQuerySchema>;
export type PropertyCreateDto = z.infer<typeof propertyCreateSchema>;
export type PropertyPatchDto = z.infer<typeof propertyPatchSchema>;
export type PropertyWithUnitsCreateDto = z.infer<typeof propertyWithUnitsCreateSchema>;
