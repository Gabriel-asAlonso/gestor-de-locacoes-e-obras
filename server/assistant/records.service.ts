import { and, count, eq, isNull, ne } from 'drizzle-orm';
import type { AnySQLiteColumn, AnySQLiteTable } from 'drizzle-orm/sqlite-core';
import { aportes, carteiras, categorias_despesa, cobrancas, contas_financeiras, contratos, documentos, despesas, imobiliarias, imoveis, locatarios, negociacoes, obras, pagamentos_despesa, profissionais, recebimentos, socios, unidades, fornecedores, obra_atividades, obra_diario, obra_pendencias } from '../../db/schema.ts';
import { withRead } from '../database/connection.ts';
import type { ReadDb } from '../database/connection.ts';
import { accessibleDestinations } from './assistant.catalog.ts';

type CountableRecord = {
  label: string;
  aliases: readonly string[];
  table: AnySQLiteTable;
  activeColumn?: AnySQLiteColumn<{ data: boolean; dataType: 'boolean' }>;
  permission: string;
  page: string;
  module: string;
  listColumn?: AnySQLiteColumn<{ data: string; dataType: 'string' }>;
  countQuery?: (db: ReadDb) => Promise<number>;
  listQuery?: (db: ReadDb) => Promise<string[]>;
};

/** Read-only, fixed allowlist. User input is used only to select an entry, never interpolated into SQL. */
export const ASSISTANT_RECORD_CATALOG: readonly CountableRecord[] = [
  { label:'carteiras', aliases:['carteira','carteiras'], table:carteiras, activeColumn:carteiras.ativo, permission:'carteiras:ler', page:'Carteiras', module:'Módulo 1', listColumn:carteiras.nome },
  { label:'imóveis', aliases:['imovel','imoveis','propriedade','propriedades'], table:imoveis, activeColumn:imoveis.ativo, permission:'imoveis:ler', page:'Imóveis', module:'Módulo 1', listColumn:imoveis.nome,
    countQuery:async db=>{const rows=await db.select({total:count()}).from(imoveis).innerJoin(carteiras,eq(carteiras.id,imoveis.carteira_id)).where(and(eq(imoveis.ativo,true),eq(carteiras.ativo,true)));return rows[0]?.total??0;},
    listQuery:async db=>{const rows=await db.select({name:imoveis.nome}).from(imoveis).innerJoin(carteiras,eq(carteiras.id,imoveis.carteira_id)).where(and(eq(imoveis.ativo,true),eq(carteiras.ativo,true))).orderBy(imoveis.nome).limit(30);return rows.map(row=>row.name);}},
  { label:'unidades', aliases:['unidade','unidades','sala','salas'], table:unidades, activeColumn:unidades.ativo, permission:'unidades:ler', page:'Unidades', module:'Módulo 1', listColumn:unidades.nome },
  { label:'locatários', aliases:['locatario','locatarios','inquilino','inquilinos'], table:locatarios, activeColumn:locatarios.ativo, permission:'locatarios:ler', page:'Locatários', module:'Módulo 1', listColumn:locatarios.nome },
  { label:'imobiliárias', aliases:['imobiliaria','imobiliarias'], table:imobiliarias, activeColumn:imobiliarias.ativo, permission:'imobiliarias:ler', page:'Locatários', module:'Módulo 1', listColumn:imobiliarias.razao_social },
  { label:'contratos', aliases:['contrato','contratos','locacao','locacoes'], table:contratos, permission:'contratos:ler', page:'Contratos', module:'Módulo 1' },
  { label:'cobranças', aliases:['cobranca','cobrancas'], table:cobrancas, permission:'cobrancas:ler', page:'Cobranças', module:'Módulo 1' },
  { label:'recebimentos', aliases:['recebimento','recebimentos'], table:recebimentos, permission:'recebimentos:ler', page:'Cobranças', module:'Módulo 1' },
  { label:'fornecedores', aliases:['fornecedor','fornecedores'], table:fornecedores, activeColumn:fornecedores.ativo, permission:'fornecedores:ler', page:'Fornecedores', module:'Financeiro', listColumn:fornecedores.nome },
  { label:'categorias de despesa', aliases:['categoria de despesa','categorias de despesa','categoria de despesas','categorias de despesas'], table:categorias_despesa, activeColumn:categorias_despesa.ativo, permission:'categorias-despesa:ler', page:'Contas a pagar', module:'Financeiro' },
  { label:'contas financeiras', aliases:['conta financeira','contas financeiras','conta bancaria','contas bancarias'], table:contas_financeiras, activeColumn:contas_financeiras.ativo, permission:'despesas:ler', page:'Fluxo de caixa', module:'Financeiro', listColumn:contas_financeiras.nome },
  { label:'despesas', aliases:['despesa','despesas','conta a pagar','contas a pagar'], table:despesas, permission:'despesas:ler', page:'Contas a pagar', module:'Financeiro' },
  { label:'pagamentos de despesas', aliases:['pagamento de despesa','pagamentos de despesas','pagamentos de contas'], table:pagamentos_despesa, permission:'despesas:ler', page:'Contas a pagar', module:'Financeiro' },
  { label:'profissionais', aliases:['profissional','profissionais','equipe tecnica'], table:profissionais, activeColumn:profissionais.ativo, permission:'profissionais:ler', page:'Obras', module:'Módulo 2', listColumn:profissionais.nome },
  { label:'obras', aliases:['obra','obras','reformas'], table:obras, permission:'obras:ler', page:'Obras', module:'Módulo 2', listColumn:obras.titulo },
  { label:'sócios', aliases:['socio','socios'], table:socios, activeColumn:socios.ativo, permission:'socios:ler', page:'Obras', module:'Módulo 2', listColumn:socios.nome },
  { label:'aportes', aliases:['aporte','aportes'], table:aportes, permission:'aportes:ler', page:'Obras', module:'Módulo 2' },
  { label:'atividades de obra', aliases:['atividade de obra','atividades de obra','atividade da obra','atividades da obra'], table:obra_atividades, permission:'obras:ler', page:'Obras', module:'Módulo 2' },
  { label:'diários de obra', aliases:['diario de obra','diarios de obra','atualizacao da obra'], table:obra_diario, permission:'obras:ler', page:'Obras', module:'Módulo 2' },
  { label:'pendências de obra', aliases:['pendencia de obra','pendencias de obra','problema em obra','problemas em obra'], table:obra_pendencias, permission:'obras:ler', page:'Obras', module:'Módulo 2' },
  { label:'negociações', aliases:['negociacao','negociacoes','acordo','acordos'], table:negociacoes, permission:'negociacoes:ler', page:'Cobranças', module:'Módulo 1', countQuery:async db=>{const rows=await db.select({total:count()}).from(negociacoes).where(isNull(negociacoes.substituida_em));return rows[0]?.total??0;} },
  { label:'documentos', aliases:['documento','documentos','anexo','anexos'], table:documentos, permission:'documentos:ler', page:'Relatórios e exportações', module:'Documentos', countQuery:async db=>{const rows=await db.select({total:count()}).from(documentos).where(ne(documentos.estado,'retirado'));return rows[0]?.total??0;} },
];

async function countRecords(db:ReadDb,record:CountableRecord){
  if(record.countQuery)return record.countQuery(db);
  const query=db.select({total:count()}).from(record.table);
  const rows=record.activeColumn?await query.where(eq(record.activeColumn,true)):await query;
  return rows[0]?.total??0;
}

async function listRecordNames(db:ReadDb,record:CountableRecord){
  if(record.listQuery)return record.listQuery(db);
  if(!record.listColumn)return [];
  const query=db.select({name:record.listColumn}).from(record.table);
  const rows=record.activeColumn?await query.where(eq(record.activeColumn,true)).orderBy(record.listColumn).limit(30):await query.orderBy(record.listColumn).limit(30);
  return rows.map(row=>String(row.name??'')).filter(Boolean);
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,' ').trim();
}

function isCountQuestion(question: string) {
  const normalized = normalize(question);
  return /\b(quantos|quantas|quantidade|numero|total)\b/.test(normalized)
    || /\b(temos|existem|ha)\b.{0,60}\b(cadastrado|cadastrados|cadastrada|cadastradas|registrado|registrados|registrada|registradas)\b/.test(normalized);
}

function isListQuestion(question:string){
  const normalized=normalize(question);
  return /\b(quais|liste|listar|listagem|mostre|mostrar|mostra|lista|nomes)\b/.test(normalized)
    && !/\b(como|onde|passo a passo|erro|renda|valor|recebimento|recebidos|aluguel|saldo|quantos|quantas|relatorio|endereco|codigo|documento|telefone|email)\b/.test(normalized);
}

function safeDestination(record:CountableRecord,permissions:readonly string[]){
  return accessibleDestinations(permissions).some(item=>item.page===record.page)?{page:record.page,module:record.module}:null;
}

export async function answerRecordCount(question: string, permissions: readonly string[]) {
  const countQuestion=isCountQuestion(question),listQuestion=isListQuestion(question);
  if (!countQuestion&&!listQuestion) return null;
  const normalized = normalize(question);
  const candidates = ASSISTANT_RECORD_CATALOG.flatMap(record => record.aliases.map(alias => ({ record, alias: normalize(alias) })))
    .filter(candidate => normalized.includes(candidate.alias))
    .sort((a,b) => b.alias.length - a.alias.length);
  const selected = candidates[0]?.record;
  if (!selected) return null;
  if (!permissions.includes(selected.permission)) return {
    answer:`Sua conta não tem permissão para consultar ${selected.label}. Peça acesso à conta Master.`,
    destination:null, sourceTitle:'Permissões de consulta', offerHumanHelp:false,
  };

  if(listQuestion&&!countQuestion&&selected.listColumn){
    const names=await withRead(db=>listRecordNames(db,selected));
    const answer=names.length?`Encontrei ${names.length} ${names.length===1?'registro':'registros'} de ${selected.label}${selected.activeColumn?' ativos':''}: ${names.join('; ')}${names.length===30?'. Mostrei os 30 primeiros.':''}`:`Não encontrei ${selected.label} cadastrados.`;
    return{answer,destination:safeDestination(selected,permissions),sourceTitle:'Consulta atual do sistema',offerHumanHelp:false};
  }
  if(listQuestion&&!countQuestion)return null;
  const total = await withRead(db=>countRecords(db,selected));
  return {
    answer:`Há ${total.toLocaleString('pt-BR')} ${total===1?'registro':'registros'} de ${selected.label}${selected.activeColumn?' ativos':''} no sistema.`,
    destination:safeDestination(selected,permissions), sourceTitle:'Consulta atual do sistema', offerHumanHelp:false,
  };
}
