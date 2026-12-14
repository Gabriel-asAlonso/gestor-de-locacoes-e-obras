/**
 * Imports a client data batch (carteiras, imóveis, unidades, locatários, contratos, profissionais, obras
 * and the migration issues left open). Records are created through the regular services, so the same
 * business rules apply. Every step is idempotent: existing records are reused, never duplicated,
 * which lets an interrupted run be repeated safely. `apply: false` only reports the plan.
 * Existing operational records are never changed or removed by a reimport: the client completes
 * provisional data after go-live through the normal screens. The legacy `sincronizar` flag is ignored.
 * Open migration issues are kept in sync with the batch; resolved ones are never touched.
 */
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { carteiras, contrato_unidades, contratos, imoveis, locatarios, obras, profissionais, unidades } from '../../db/schema.ts';
import { withRead, type WriteContext } from '../database/connection.ts';
import { portfolioCreateSchema } from '../portfolios/dto.ts';
import { propertyCreateSchema } from '../properties/dto.ts';
import { unitCreateSchema } from '../units/dto.ts';
import { tenantCreateSchema } from '../tenants/dto.ts';
import { contractCreateBaseSchema, contractCreateSchema } from '../contracts/dto.ts';
import { workCreateSchema } from '../works/dto.ts';
import { createPortfolio } from '../portfolios/portfolios.service.ts';
import { createProperty } from '../properties/properties.service.ts';
import { createUnit } from '../units/units.service.ts';
import { createTenant } from '../tenants/tenants.service.ts';
import { createImportedContract } from '../contracts/contracts.service.ts';
import { createProfessional } from '../professionals/professionals.service.ts';
import { createWork, transitionState } from '../works/works.service.ts';
import { issueImportSchema } from './dto.ts';
import { importIssues } from './issues.service.ts';

const key = z.string().trim().min(1).max(60);
const placeholder = '00000000-0000-4000-8000-000000000000';
const placeholderUnitId = (index: number) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
const contractRentImportSchema = z.array(z.object({ unidade: key, aluguelMensal: z.string().trim().regex(/^\d+(\.\d{1,2})?$/) }).strict()).min(1).max(200);
const batchSchema = z.object({
  lote: z.string().trim().min(1).max(40),
  carteiras: z.array(z.object({ chave: key }).passthrough()).default([]),
  imoveis: z.array(z.object({ chave: key, carteira: key, sincronizar: z.boolean().optional() }).passthrough()).default([]),
  unidades: z.array(z.object({ chave: key, imovel: key }).passthrough()).default([]),
  locatarios: z.array(z.object({ chave: key }).passthrough()).default([]),
  contratos: z.array(z.object({ chave: key, imovel: key, locatario: key, unidades: z.array(key).min(1) }).passthrough()).default([]),
  profissionais: z.array(z.object({ chave: key, nome: z.string().trim().min(1).max(200) }).strict()).default([]),
  obras: z.array(z.object({ chave: key, imovel: key, responsavel: key, unidade: key.optional(), concluida: z.boolean().optional() }).passthrough()).default([]),
  pendencias: z.array(z.object({ registro: key.optional() }).passthrough()).default([]),
}).strict();

type Step = { entidade: string; chave: string; acao: 'criar' | 'existente'; codigo?: string };
type IssueResult = Awaited<ReturnType<typeof importIssues>>;
export type ImportReport = { lote: string; aplicado: boolean; passos: Step[]; pendencias: IssueResult | { previstas: number } };

const strip = <T extends Record<string, unknown>>(value: T, ...keys: string[]) =>
  Object.fromEntries(Object.entries(value).filter(([name]) => !keys.includes(name)));

export async function importBatch(raw: unknown, options: { apply: boolean; context: WriteContext }): Promise<ImportReport> {
  const batch = batchSchema.parse(raw);
  // Validate every record up front with the real create schemas so nothing is written from a broken batch.
  const portfolios = batch.carteiras.map((item) => ({ chave: item.chave, input: portfolioCreateSchema.parse(strip(item, 'chave')) }));
  const properties = batch.imoveis.map((item) => ({ chave: item.chave, carteira: item.carteira,
    input: propertyCreateSchema.parse({ ...strip(item, 'chave', 'carteira', 'sincronizar'), carteiraId: placeholder }) }));
  const units = batch.unidades.map((item) => ({ chave: item.chave, imovel: item.imovel, input: unitCreateSchema.parse({ ...strip(item, 'chave', 'imovel'), imovelId: placeholder }) }));
  const tenants = batch.locatarios.map((item) => ({ chave: item.chave, input: tenantCreateSchema.parse(strip(item, 'chave')) }));
  const contracts = batch.contratos.map((item) => {
    const unitIds = item.unidades.map((_, index) => placeholderUnitId(index));
    const base = contractCreateBaseSchema.parse({ ...strip(item, 'chave', 'imovel', 'locatario', 'unidades', 'alugueisPorUnidade'),
      imovelId: placeholder, locatarioId: placeholder, unidadeIds: unitIds });
    const hasRentMapping = item.alugueisPorUnidade !== undefined;
    let unitRents: Array<{ unidade: string; aluguelMensal: string | null }>;
    if (hasRentMapping) {
      const mapped = contractRentImportSchema.parse(item.alugueisPorUnidade);
      if (mapped.length !== item.unidades.length || new Set(mapped.map((entry) => entry.unidade)).size !== mapped.length ||
        mapped.some((entry) => !item.unidades.includes(entry.unidade))) {
        throw new Error(`Informe exatamente um aluguel para cada unidade do contrato "${item.chave}".`);
      }
      const validationInput = contractCreateSchema.parse({ ...base, alugueisPorUnidade: mapped.map((entry) => ({
        unidadeId: unitIds[item.unidades.indexOf(entry.unidade)]!, aluguelMensal: entry.aluguelMensal,
      })) });
      const { alugueisPorUnidade: _validatedRents, ...input } = validationInput;
      unitRents = mapped;
      return { chave: item.chave, imovel: item.imovel, locatario: item.locatario, unidades: item.unidades, unitRents, input };
    }

    const totalCents = Math.round(Number(base.aluguelMensal) * 100);
    if (totalCents > 0 && item.unidades.length === 1) {
      const validated = contractCreateSchema.parse({ ...base, alugueisPorUnidade: [{ unidadeId: unitIds[0]!, aluguelMensal: base.aluguelMensal }] });
      const { alugueisPorUnidade: _validatedRents, ...input } = validated;
      unitRents = [{ unidade: item.unidades[0]!, aluguelMensal: base.aluguelMensal }];
      return { chave: item.chave, imovel: item.imovel, locatario: item.locatario, unidades: item.unidades, unitRents, input };
    }
    if (totalCents === 0) {
      if (base.terminoPrevisto < base.inicio) throw new Error(`O término do contrato "${item.chave}" deve ser posterior ao início.`);
      if (base.encargos.filter((entry) => entry.natureza === 'aluguel').length > 1) throw new Error(`O contrato "${item.chave}" não pode ter mais de um item de aluguel.`);
      unitRents = item.unidades.map((unidade) => ({ unidade, aluguelMensal: null }));
      return { chave: item.chave, imovel: item.imovel, locatario: item.locatario, unidades: item.unidades, unitRents, input: base };
    }
    throw new Error(`Informe alugueisPorUnidade para o contrato "${item.chave}" com mais de uma unidade; o aluguel total não será dividido automaticamente.`);
  });
  const works = batch.obras.map((item) => ({ chave: item.chave, imovel: item.imovel, responsavel: item.responsavel, unidade: item.unidade, concluida: item.concluida === true,
    input: workCreateSchema.parse({ ...strip(item, 'chave', 'imovel', 'responsavel', 'unidade', 'concluida'), imovelId: placeholder, responsavelProfissionalId: placeholder }) }));
  const issues = batch.pendencias.map((item) => ({ registro: item.registro, input: issueImportSchema.parse(strip(item, 'registro')) }));

  const known = (list: Array<{ chave: string }>, name: string, label: string) => {
    if (!list.some((item) => item.chave === name)) throw new Error(`Referência inexistente no lote: ${label} "${name}".`);
  };
  properties.forEach((item) => known(portfolios, item.carteira, 'carteira'));
  units.forEach((item) => known(properties, item.imovel, 'imóvel'));
  contracts.forEach((item) => { known(properties, item.imovel, 'imóvel'); known(tenants, item.locatario, 'locatário'); item.unidades.forEach((unit) => known(units, unit, 'unidade')); });
  works.forEach((item) => { known(properties, item.imovel, 'imóvel'); known(batch.profissionais, item.responsavel, 'profissional'); if (item.unidade) known(units, item.unidade, 'unidade'); });

  const steps: Step[] = [];
  const ids = new Map<string, string>();
  const codes = new Map<string, string>();
  const remember = (entity: string, chave: string, found: { id: string; codigo: string } | undefined, action: Step['acao']) => {
    if (found) { ids.set(`${entity}:${chave}`, found.id); codes.set(`${entity}:${chave}`, found.codigo); }
    steps.push({ entidade: entity, chave, acao: action, codigo: found?.codigo });
  };
  const id = (entity: string, chave: string) => ids.get(`${entity}:${chave}`);

  for (const item of portfolios) {
    const [found] = await withRead((db) => db.select({ id: carteiras.id, codigo: carteiras.codigo }).from(carteiras)
      .where(sql`lower(trim(${carteiras.nome})) = lower(trim(${item.input.nome}))`).limit(1));
    const record = found ?? (options.apply ? await createPortfolio(item.input, options.context) : undefined);
    remember('carteira', item.chave, record as { id: string; codigo: string } | undefined, found ? 'existente' : 'criar');
  }
  for (const item of properties) {
    const carteiraId = id('carteira', item.carteira);
    const [found] = carteiraId ? await withRead((db) => db.select({ id: imoveis.id, codigo: imoveis.codigo }).from(imoveis)
      .where(and(eq(imoveis.carteira_id, carteiraId), sql`lower(trim(${imoveis.nome})) = lower(trim(${item.input.nome}))`)).limit(1)) : [];
    const record = found ?? (options.apply ? await createProperty({ ...item.input, carteiraId: carteiraId! }, options.context) : undefined);
    remember('imovel', item.chave, record as { id: string; codigo: string } | undefined, found ? 'existente' : 'criar');
  }
  for (const item of units) {
    const imovelId = id('imovel', item.imovel);
    const [found] = imovelId ? await withRead((db) => db.select({ id: unidades.id, codigo: unidades.codigo }).from(unidades)
      .where(and(eq(unidades.imovel_id, imovelId), sql`lower(trim(${unidades.nome})) = lower(trim(${item.input.nome}))`)).limit(1)) : [];
    const record = found ?? (options.apply ? await createUnit({ ...item.input, imovelId: imovelId! }, options.context) : undefined);
    remember('unidade', item.chave, record as { id: string; codigo: string } | undefined, found ? 'existente' : 'criar');
  }
  for (const item of tenants) {
    const [found] = await withRead((db) => db.select({ id: locatarios.id, codigo: locatarios.codigo }).from(locatarios)
      .where(and(eq(locatarios.tipo_pessoa, item.input.tipoPessoa),
        // Same normalisation on both sides, exactly as the unique index (SQLite upper() leaves accents as they are).
        sql`upper(replace(replace(replace(replace(${locatarios.documento},'.',''),'/',''),'-',''),' ','')) = upper(replace(replace(replace(replace(${item.input.documento},'.',''),'/',''),'-',''),' ',''))`)).limit(1));
    const record = found ?? (options.apply ? await createTenant(item.input, options.context) : undefined);
    remember('locatario', item.chave, record as { id: string; codigo: string } | undefined, found ? 'existente' : 'criar');
  }
  for (const item of contracts) {
    const imovelId = id('imovel', item.imovel);
    const locatarioId = id('locatario', item.locatario);
    // The same tenant may rent several units of one property from the same date: the first unit tells them apart.
    const firstUnitId = id('unidade', item.unidades[0]!);
    const [found] = imovelId && locatarioId && firstUnitId ? await withRead((db) => db.select({ id: contratos.id, codigo: contratos.codigo }).from(contratos)
      .innerJoin(contrato_unidades, eq(contrato_unidades.contrato_id, contratos.id))
      .where(and(eq(contratos.imovel_id, imovelId), eq(contratos.locatario_id, locatarioId), eq(contratos.inicio, item.input.inicio),
        eq(contrato_unidades.unidade_id, firstUnitId))).limit(1)) : [];
    const record = found ?? (options.apply ? await createImportedContract({ ...item.input, imovelId: imovelId!, locatarioId: locatarioId!,
      unidadeIds: item.unidades.map((unit) => id('unidade', unit)!),
      alugueisPorUnidade: item.unitRents.map((allocation) => ({ unidadeId: id('unidade', allocation.unidade)!, aluguelMensal: allocation.aluguelMensal })) }, options.context) : undefined);
    remember('contrato', item.chave, record as { id: string; codigo: string } | undefined, found ? 'existente' : 'criar');
  }
  for (const item of batch.profissionais) {
    const [found] = await withRead((db) => db.select({ id: profissionais.id }).from(profissionais)
      .where(sql`lower(trim(${profissionais.nome})) = lower(trim(${item.nome}))`).limit(1));
    const record = found ?? (options.apply ? await createProfessional({ nome: item.nome }, options.context) : undefined);
    remember('profissional', item.chave, record ? { id: (record as { id: string }).id, codigo: item.nome } : undefined, found ? 'existente' : 'criar');
  }
  for (const item of works) {
    const imovelId = id('imovel', item.imovel);
    const [found] = imovelId ? await withRead((db) => db.select({ id: obras.id, codigo: obras.codigo }).from(obras)
      .where(and(eq(obras.imovel_id, imovelId), sql`lower(trim(${obras.titulo})) = lower(trim(${item.input.titulo}))`)).limit(1)) : [];
    let record: { id: string; codigo: string } | undefined = found;
    if (!found && options.apply) {
      const created = await createWork({ ...item.input, imovelId: imovelId!, responsavelProfissionalId: id('profissional', item.responsavel)!,
        unidadeId: item.unidade ? id('unidade', item.unidade)! : null, estado: item.concluida ? 'em_andamento' : item.input.estado }, options.context) as { id: string; codigo: string };
      // Finished works are created running and then closed through the regular transition (it sets 100%).
      if (item.concluida) await transitionState(created.id, { estado: 'concluida', motivo: 'Obra informada como finalizada na migração.' }, options.context);
      record = created;
    }
    remember('obra', item.chave, record, found ? 'existente' : 'criar');
  }

  const resolvedIssues = issues.map(({ registro, input }) => ({ ...input, registroCodigo: input.registroCodigo ?? (registro ? codes.get(registro) ?? null : null) }));
  if (!options.apply) return { lote: batch.lote, aplicado: false, passos: steps, pendencias: { previstas: resolvedIssues.length } };
  const issueResult = await importIssues(batch.lote, resolvedIssues, options.context);
  return { lote: batch.lote, aplicado: true, passos: steps, pendencias: issueResult };
}
