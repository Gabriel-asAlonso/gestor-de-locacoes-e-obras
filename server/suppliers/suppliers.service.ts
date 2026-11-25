import { asc, eq } from 'drizzle-orm';
import { fornecedores } from '../../db/schema.ts';
import { rethrowConflict } from '../common/database-errors.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import type { SupplierCreateDto, SupplierListQuery } from './dto.ts';
import { ConflictError } from '../common/errors.ts';

const normalizedName = (name: string) => name.trim().replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

const selection = { id: fornecedores.id, nome: fornecedores.nome, telefone: fornecedores.telefone, ativo: fornecedores.ativo };

export async function listSuppliers(query: SupplierListQuery) {
  const result = await withRead((db) => db.select(selection).from(fornecedores)
    .where(eq(fornecedores.ativo, true))
    .orderBy(asc(fornecedores.nome)));
  const term = normalizedName(query.search ?? '');
  const rows = result.filter(row => !term || normalizedName(`${row.nome} ${row.telefone ?? ''}`).includes(term) || (!!term.replace(/\D/g, '') && (row.telefone ?? '').replace(/\D/g, '').includes(term.replace(/\D/g, ''))));
  const total = rows.length;
  if (!query.page || !query.limit) return { data: rows };
  const start = (query.page - 1) * query.limit;
  return { data: rows.slice(start, start + query.limit), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}

export async function findSupplier(id: string) {
  const [row] = await withRead((db) => db.select(selection).from(fornecedores).where(eq(fornecedores.id, id)).limit(1));
  return row ?? null;
}

export async function createSupplier(input: SupplierCreateDto, context: WriteContext) {
  try {
    const id = await withTransaction(context, async (db, audit) => {
      const existing = await db.select({ nome: fornecedores.nome }).from(fornecedores);
      if (existing.some(row => normalizedName(row.nome) === normalizedName(input.nome))) throw new ConflictError('Já existe um fornecedor com este nome. Utilize o cadastro existente.');
      const [row] = await db.insert(fornecedores).values({ nome: input.nome, telefone: input.telefone ?? null, created_by: audit.created_by, updated_by: audit.updated_by }).returning({ id: fornecedores.id });
      return row!.id;
    });
    return (await findSupplier(id))!;
  } catch (error) { rethrowConflict(error, 'Conflito ao cadastrar o fornecedor.'); }
}
