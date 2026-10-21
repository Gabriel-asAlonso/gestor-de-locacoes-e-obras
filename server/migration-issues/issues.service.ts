import { and, asc, eq, inArray, isNotNull, isNull, like, or, sql } from 'drizzle-orm';
import { migracao_pendencias, usuarios } from '../../db/schema.ts';
import { BusinessRuleError, NotFoundError } from '../common/errors.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import { issueImportSchema, type IssueImportDto, type IssueListQuery, type IssueResolveDto } from './dto.ts';

const selection = {
  id: migracao_pendencias.id, codigo: migracao_pendencias.codigo, lote: migracao_pendencias.lote,
  categoria: migracao_pendencias.categoria, severidade: migracao_pendencias.severidade,
  titulo: migracao_pendencias.titulo, descricao: migracao_pendencias.descricao, arquivo: migracao_pendencias.arquivo,
  referencia: migracao_pendencias.referencia, entidade: migracao_pendencias.entidade,
  registroCodigo: migracao_pendencias.registro_codigo, acaoSugerida: migracao_pendencias.acao_sugerida,
  resolvidaEm: migracao_pendencias.resolvida_em, resolvidaPorNome: usuarios.nome, resolucao: migracao_pendencias.resolucao,
  createdAt: migracao_pendencias.created_at,
};

const severityOrder = sql`CASE ${migracao_pendencias.severidade} WHEN 'critica' THEN 0 WHEN 'atencao' THEN 1 ELSE 2 END`;

export async function listIssues(query: IssueListQuery) {
  const term = query.search ? `%${query.search}%` : null;
  return withRead(async (db) => {
    const rows = await db.select(selection).from(migracao_pendencias)
      .leftJoin(usuarios, eq(usuarios.id, migracao_pendencias.resolvida_por))
      .where(and(
        query.lote ? eq(migracao_pendencias.lote, query.lote) : undefined,
        query.categoria ? eq(migracao_pendencias.categoria, query.categoria) : undefined,
        query.severidade ? eq(migracao_pendencias.severidade, query.severidade) : undefined,
        query.situacao === 'abertas' ? isNull(migracao_pendencias.resolvida_em)
          : query.situacao === 'resolvidas' ? isNotNull(migracao_pendencias.resolvida_em) : undefined,
        term ? or(like(migracao_pendencias.titulo, term), like(migracao_pendencias.descricao, term),
          like(migracao_pendencias.arquivo, term), like(migracao_pendencias.codigo, term), like(migracao_pendencias.registro_codigo, term)) : undefined,
      )).orderBy(severityOrder, asc(migracao_pendencias.codigo));
    // Summary always reflects the whole batch, independent of the filters applied to the list.
    const totals = await db.select({ categoria: migracao_pendencias.categoria, severidade: migracao_pendencias.severidade, resolvidaEm: migracao_pendencias.resolvida_em })
      .from(migracao_pendencias).where(query.lote ? eq(migracao_pendencias.lote, query.lote) : undefined);
    const open = totals.filter((row) => !row.resolvidaEm);
    return {
      data: rows,
      resumo: {
        total: totals.length, abertas: open.length, resolvidas: totals.length - open.length,
        criticas: open.filter((row) => row.severidade === 'critica').length,
        porCategoria: Object.fromEntries(open.reduce((map, row) => map.set(row.categoria, (map.get(row.categoria) ?? 0) + 1), new Map<string, number>())),
      },
    };
  });
}

async function findIssue(id: string) {
  const [row] = await withRead((db) => db.select(selection).from(migracao_pendencias)
    .leftJoin(usuarios, eq(usuarios.id, migracao_pendencias.resolvida_por)).where(eq(migracao_pendencias.id, id)).limit(1));
  return row ?? null;
}

export async function resolveIssue(id: string, input: IssueResolveDto, context: WriteContext) {
  await withTransaction({ ...context, reason: 'Pendência de migração resolvida' }, async (db, audit) => {
    const [row] = await db.select({ resolvidaEm: migracao_pendencias.resolvida_em }).from(migracao_pendencias).where(eq(migracao_pendencias.id, id)).limit(1);
    if (!row) throw new NotFoundError('Pendência de migração não encontrada.');
    if (row.resolvidaEm) throw new BusinessRuleError('Esta pendência já foi resolvida.');
    await db.update(migracao_pendencias).set({ resolvida_em: audit.updated_at, resolvida_por: audit.updated_by, resolucao: input.resolucao,
      updated_at: audit.updated_at, updated_by: audit.updated_by }).where(eq(migracao_pendencias.id, id));
  });
  return (await findIssue(id))!;
}

export async function reopenIssue(id: string, context: WriteContext) {
  await withTransaction({ ...context, reason: 'Pendência de migração reaberta' }, async (db, audit) => {
    const [row] = await db.select({ resolvidaEm: migracao_pendencias.resolvida_em }).from(migracao_pendencias).where(eq(migracao_pendencias.id, id)).limit(1);
    if (!row) throw new NotFoundError('Pendência de migração não encontrada.');
    if (!row.resolvidaEm) throw new BusinessRuleError('Esta pendência já está aberta.');
    await db.update(migracao_pendencias).set({ resolvida_em: null, resolvida_por: null, resolucao: null,
      updated_at: audit.updated_at, updated_by: audit.updated_by }).where(eq(migracao_pendencias.id, id));
  });
  return (await findIssue(id))!;
}

/**
 * Used by the import script: inserts the batch's new issues and keeps the still-open ones in sync with
 * the batch (text, category, linked record). Resolved issues are never changed.
 */
export async function importIssues(lote: string, items: IssueImportDto[], context: WriteContext) {
  const parsed = items.map((item) => issueImportSchema.parse(item));
  const codes = parsed.map((item) => item.codigo);
  if (new Set(codes).size !== codes.length) throw new BusinessRuleError('O lote contém códigos de pendência repetidos.');
  const existing = new Map((await withRead((db) => db.select({ id: migracao_pendencias.id, codigo: migracao_pendencias.codigo, lote: migracao_pendencias.lote,
    categoria: migracao_pendencias.categoria, severidade: migracao_pendencias.severidade, titulo: migracao_pendencias.titulo, descricao: migracao_pendencias.descricao,
    arquivo: migracao_pendencias.arquivo, referencia: migracao_pendencias.referencia, entidade: migracao_pendencias.entidade,
    registroCodigo: migracao_pendencias.registro_codigo, acaoSugerida: migracao_pendencias.acao_sugerida, resolvidaEm: migracao_pendencias.resolvida_em })
    .from(migracao_pendencias).where(inArray(migracao_pendencias.codigo, codes.length ? codes : ['']))))
    .map((row) => [row.codigo, row]));
  const fields = ['categoria', 'severidade', 'titulo', 'descricao', 'arquivo', 'referencia', 'entidade', 'registroCodigo', 'acaoSugerida'] as const;
  const pending = parsed.filter((item) => !existing.has(item.codigo));
  const changed = parsed.filter((item) => {
    const row = existing.get(item.codigo);
    return row && row.lote === lote && !row.resolvidaEm && fields.some((field) => (row[field] ?? null) !== (item[field] ?? null));
  });
  if (pending.length || changed.length) {
    await withTransaction(context, async (db, audit) => {
      for (const item of pending) {
        await db.insert(migracao_pendencias).values({
          codigo: item.codigo, lote, categoria: item.categoria, severidade: item.severidade, titulo: item.titulo, descricao: item.descricao,
          arquivo: item.arquivo, referencia: item.referencia, entidade: item.entidade, registro_codigo: item.registroCodigo,
          acao_sugerida: item.acaoSugerida, created_by: audit.created_by, updated_by: audit.updated_by,
        });
      }
      for (const item of changed) {
        await db.update(migracao_pendencias).set({
          categoria: item.categoria, severidade: item.severidade, titulo: item.titulo, descricao: item.descricao, arquivo: item.arquivo,
          referencia: item.referencia, entidade: item.entidade, registro_codigo: item.registroCodigo, acao_sugerida: item.acaoSugerida,
          updated_at: audit.updated_at, updated_by: audit.updated_by,
        }).where(eq(migracao_pendencias.id, existing.get(item.codigo)!.id));
      }
    });
  }
  return { inseridas: pending.length, atualizadas: changed.length, existentes: existing.size - changed.length };
}
