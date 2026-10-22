/**
 * Pre-import records with data to complete. Two non-blocking notice sources are combined per record:
 * - rules computed from the current data (placeholder text, zero area, expired contract...), which
 *   disappear by themselves once the user fills the field;
 * - open migration issues linked to the record (`entidade` + `registro_codigo`), resolved by hand.
 * These notices never change or prevent use of a record. Only entities the caller may read are evaluated.
 */
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { carteiras, contratos, imoveis, locatarios, migracao_pendencias, obras, profissionais, unidades } from '../../db/schema.ts';
import { today } from '../charges/derive.ts';
import { withRead } from '../database/connection.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';

export type GapEntity = 'carteiras' | 'imoveis' | 'unidades' | 'locatarios' | 'contratos' | 'obras';
export type GapSeverity = 'informativa' | 'atencao' | 'critica';
export type GapItem = { titulo: string; severidade: GapSeverity; origem: 'regra' | 'pendencia'; pendenciaId?: string; pendenciaCodigo?: string; descricao?: string };
export type RecordGaps = { entidade: GapEntity; registroId: string; registroCodigo: string; registroNome: string; itens: GapItem[] };

export const GAP_ENTITY_PERMISSION: Record<GapEntity, string> = {
  carteiras: PERMISSIONS.CARTEIRAS_LER, imoveis: PERMISSIONS.IMOVEIS_LER, unidades: PERMISSIONS.UNIDADES_LER,
  locatarios: PERMISSIONS.LOCATARIOS_LER, contratos: PERMISSIONS.CONTRATOS_LER, obras: PERMISSIONS.OBRAS_LER,
};
/** Text used by imports for a value nobody informed yet; editing it away clears the flag. */
export const MISSING_TEXT = 'não informado';
export const UNDEFINED_PROFESSIONAL = 'Responsável a definir';

const missing = (value: string | null | undefined) => !value || value.toLocaleLowerCase('pt-BR').includes(MISSING_TEXT) || value.toLocaleLowerCase('pt-BR').includes('não informada');
const brDate = (iso: string) => iso.split('-').reverse().join('/');
const rule = (titulo: string, severidade: GapSeverity): GapItem => ({ titulo, severidade, origem: 'regra' });

type Row = { id: string; codigo: string; nome: string; itens: GapItem[] };

export async function listRecordGaps(allowed: (entity: GapEntity) => boolean): Promise<RecordGaps[]> {
  const reference = today();
  return withRead(async (db) => {
    const found: Partial<Record<GapEntity, Row[]>> = {};
    if (allowed('carteiras')) {
      found.carteiras = (await db.select({ id: carteiras.id, codigo: carteiras.codigo, nome: carteiras.nome, documento: carteiras.titular_documento }).from(carteiras).where(eq(carteiras.ativo, true)))
        .map((row) => ({ ...row, itens: missing(row.documento) ? [rule('Documento (CPF/CNPJ) do titular não informado', 'atencao')] : [] }));
    }
    if (allowed('imoveis')) {
      found.imoveis = (await db.select({ id: imoveis.id, codigo: imoveis.codigo, nome: imoveis.nome, endereco: imoveis.endereco }).from(imoveis).where(eq(imoveis.ativo, true)))
        .map((row) => ({ ...row, itens: missing(row.endereco) ? [rule('Endereço completo não informado', 'atencao')] : [] }));
    }
    if (allowed('unidades')) {
      found.unidades = (await db.select({ id: unidades.id, codigo: unidades.codigo, nome: unidades.nome, imovel: imoveis.nome, area: unidades.area_privativa })
        .from(unidades).innerJoin(imoveis, eq(imoveis.id, unidades.imovel_id)).where(eq(unidades.ativo, true)))
        .map((row) => ({ id: row.id, codigo: row.codigo, nome: `${row.nome} · ${row.imovel}`, itens: Number(row.area) === 0 ? [rule('Área privativa não informada', 'atencao')] : [] }));
    }
    if (allowed('locatarios')) {
      found.locatarios = (await db.select({ id: locatarios.id, codigo: locatarios.codigo, nome: locatarios.nome, documento: locatarios.documento }).from(locatarios).where(eq(locatarios.ativo, true)))
        .map((row) => ({ ...row, itens: [
          ...(missing(row.documento) ? [rule('CPF/CNPJ não informado', 'atencao')] : []),
          ...(row.nome.toLocaleLowerCase('pt-BR').includes('não informad') ? [rule('Nome ou razão social não informado', 'atencao')] : []),
        ] }));
    }
    if (allowed('contratos')) {
      const rows = await db.select({ id: contratos.id, codigo: contratos.codigo, locatario: locatarios.nome, estado: contratos.estado, termino: contratos.termino_previsto,
        aluguel: contratos.aluguel_mensal, documento: contratos.nome_documento, garantia: contratos.garantia_tipo, multa: contratos.multa_atraso_percentual })
        .from(contratos).innerJoin(locatarios, eq(locatarios.id, contratos.locatario_id));
      found.contratos = rows.map((row) => ({ id: row.id, codigo: row.codigo, nome: row.locatario, itens: row.estado !== 'ativo' ? [] : [
        ...(Number(row.aluguel) === 0 ? [rule('Valor do aluguel não informado', 'critica')] : []),
        ...(row.termino < reference ? [rule(`Contrato vencido em ${brDate(row.termino)} sem renovação registrada`, 'atencao')] : []),
        ...(!row.documento ? [rule('Contrato assinado não recebido (datas e condições provisórias)', 'atencao')] : []),
        ...(!row.garantia ? [rule('Garantia não informada', 'informativa')] : []),
        ...(!row.multa ? [rule('Multa por atraso não informada', 'informativa')] : []),
      ] }));
    }
    if (allowed('obras')) {
      found.obras = (await db.select({ id: obras.id, codigo: obras.codigo, nome: obras.titulo, responsavel: profissionais.nome, orcamento: obras.orcamento })
        .from(obras).innerJoin(profissionais, eq(profissionais.id, obras.responsavel_profissional_id)))
        .map((row) => ({ id: row.id, codigo: row.codigo, nome: row.nome, itens: [
          ...(row.responsavel === UNDEFINED_PROFESSIONAL ? [rule('Responsável técnico não definido', 'atencao')] : []),
          ...(Number(row.orcamento) === 0 ? [rule('Orçamento não informado', 'atencao')] : []),
        ] }));
    }

    const issues = await db.select({ id: migracao_pendencias.id, codigo: migracao_pendencias.codigo, entidade: migracao_pendencias.entidade, registro: migracao_pendencias.registro_codigo,
      titulo: migracao_pendencias.titulo, descricao: migracao_pendencias.descricao, severidade: migracao_pendencias.severidade })
      .from(migracao_pendencias).where(and(isNull(migracao_pendencias.resolvida_em), isNotNull(migracao_pendencias.registro_codigo)));

    const result: RecordGaps[] = [];
    for (const [entity, rows] of Object.entries(found) as Array<[GapEntity, Row[]]>) {
      for (const row of rows) {
        // Record codes carry a per-entity prefix (CTR, IMO, OBR...), so an issue without `entidade` still links safely.
        const linked = issues.filter((issue) => (issue.entidade === entity || issue.entidade === null) && issue.registro === row.codigo).map((issue): GapItem => ({
          titulo: issue.titulo, severidade: issue.severidade, origem: 'pendencia', pendenciaId: issue.id, pendenciaCodigo: issue.codigo, descricao: issue.descricao,
        }));
        const itens = [...row.itens, ...linked];
        if (itens.length) result.push({ entidade: entity, registroId: row.id, registroCodigo: row.codigo, registroNome: row.nome, itens });
      }
    }
    return result;
  });
}
