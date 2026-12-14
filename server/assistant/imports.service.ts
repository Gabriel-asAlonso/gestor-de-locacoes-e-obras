import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import { asc } from 'drizzle-orm';
import { imoveis, obras } from '../../db/schema.ts';
import { fromHundredths } from '../../db/fixed-point.ts';
import { ValidationError } from '../common/errors.ts';
import { withRead, withTransaction, type WriteContext } from '../database/connection.ts';
import { importWorkLedger } from '../migration-issues/import-work-ledger.ts';
import { listPortfolios } from '../portfolios/portfolios.service.ts';
import { propertyCreateSchema, type PropertyCreateDto } from '../properties/dto.ts';
import { listProperties } from '../properties/properties.service.ts';
import { nextCode } from '../common/codes.ts';
import { populatedSpreadsheetRows } from './spreadsheet-rows.ts';
import { readAssistantWorkbook } from './spreadsheet-workbook.ts';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

type Payment = { date: string; amountCents: bigint; supplier: string; sheet: string; row: number; invoice: string; receipt: string; inferredSupplier: boolean };
type LedgerSheet = { name: string; rows: number; dates: string[]; payments: Payment[]; inferredSupplierRows: number[]; blockingRows: number[] };
type ParsedWorkbook = { hash: string; detectedWorkTitle: string; ledgerSheets: LedgerSheet[]; skippedSheets: Array<{ name: string; amountRows: number; reason: string }>; payments: Payment[] };

function cellString(cell: ExcelJS.Cell) {
  if (cell.value === null || cell.value === undefined) return '';
  return typeof cell.value === 'string' ? cell.value.trim() : cell.text.trim();
}

function dateValue(cell: ExcelJS.Cell): string | null {
  const raw = cell.value;
  if (raw instanceof Date && Number.isFinite(raw.valueOf())) return raw.toISOString().slice(0, 10);
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const date = new Date(Date.UTC(1899, 11, 30) + raw * 86_400_000);
    if (Number.isFinite(date.valueOf())) return date.toISOString().slice(0, 10);
  }
  const text = cellString(cell);
  const br = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(text);
  if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return iso ? text : null;
}

function amountCents(cell: ExcelJS.Cell): bigint | null {
  const raw = cell.value;
  if (typeof raw === 'number' && Number.isFinite(raw)) return BigInt(Math.round(raw * 100));
  if (typeof raw !== 'string') return null;
  const value = raw.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  const normalized = value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : value;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'));
}

function formulaCell(cell: ExcelJS.Cell) {
  return Boolean(cell.value && typeof cell.value === 'object' && 'formula' in cell.value);
}

function headerRow(sheet: ExcelJS.Worksheet): number | null {
  const max = Math.min(sheet.rowCount, 30);
  for (let rowNumber = 1; rowNumber <= max; rowNumber++) {
    const values = [1, 2, 3, 4, 5].map((column) => normalize(cellString(sheet.getRow(rowNumber).getCell(column))));
    if (values[0] === 'data' && values[1] === 'descricao' && values[2] === 'valor' && values[3] === 'nf' && values[4] === 'rc') return rowNumber;
  }
  return null;
}

function centsString(cents: bigint) {
  return fromHundredths(cents);
}

export function recognizeSpecialImports(workbook: ExcelJS.Workbook) {
  return {
    properties: workbook.worksheets.some(sheet => Boolean(propertyHeader(sheet))),
    payments: workbook.worksheets.some(sheet => headerRow(sheet) !== null),
  };
}

async function parseWorkbook(bytes: Uint8Array, fileName: string, targetWorkTitle?: string, loadedWorkbook?: ExcelJS.Workbook): Promise<{ parsed: ParsedWorkbook; previewHash: string; batch: Record<string, unknown> }> {
  const workbook = loadedWorkbook ?? await readAssistantWorkbook(bytes, fileName);
  const ledgerSheets: LedgerSheet[] = [];
  const skippedSheets: ParsedWorkbook['skippedSheets'] = [];
  let detectedWorkTitle = '';
  for (const sheet of workbook.worksheets) {
    const header = headerRow(sheet);
    const filledRows = populatedSpreadsheetRows(sheet, { after: header ?? 0 });
    if (!header) {
      let amountRows = 0;
      for (const row of filledRows) {
        const hasTextReference = [1, 2].some((column) => typeof row.getCell(column).value === 'string' && cellString(row.getCell(column)) !== '');
        const categoryCells = [4, 5, 6].map((column) => typeof row.getCell(column).value === 'string' ? normalize(cellString(row.getCell(column))) : '');
        const repeatedCategoryRow = categoryCells[0] !== '' && categoryCells.every((value) => value === categoryCells[0]);
        if (hasTextReference && !repeatedCategoryRow && amountCents(row.getCell(3)) !== null) amountRows++;
      }
      if (amountRows) skippedSheets.push({ name: sheet.name.trim(), amountRows, reason: 'Não há uma coluna de data de pagamento. Esses valores não serão importados como pagamentos.' });
      else skippedSheets.push({ name: sheet.name.trim(), amountRows: 0, reason: 'Formato não reconhecido; nenhuma linha será importada.' });
      continue;
    }

    const title = cellString(sheet.getRow(1).getCell(1)).replace(/\s+/g, ' ').trim();
    if (title && !detectedWorkTitle) detectedWorkTitle = title;
    const current: LedgerSheet = { name: sheet.name.trim(), rows: 0, dates: [], payments: [], inferredSupplierRows: [], blockingRows: [] };
    let lastDateRow = header;
    for (const row of filledRows) {
      const cell = row.getCell(1);
      if (!formulaCell(cell) && dateValue(cell)) lastDateRow = row.number;
    }
    let previousSupplier = '';
    for (const row of filledRows) {
      const rowNumber = row.number;
      if (rowNumber > lastDateRow) break;
      const dateCell = row.getCell(1);
      const descriptionCell = row.getCell(2);
      const valueCell = row.getCell(3);
      if (formulaCell(dateCell) || formulaCell(descriptionCell) || formulaCell(valueCell)) {
        const otherData = [dateCell, descriptionCell, valueCell].some((cell) => !formulaCell(cell) && cell.value !== null && cell.value !== undefined && cell.value !== '');
        if (otherData) current.blockingRows.push(rowNumber);
        continue;
      }
      const date = dateValue(dateCell);
      const amount = amountCents(valueCell);
      const description = cellString(descriptionCell).replace(/\s+/g, ' ').trim();
      if (!date && amount === null && !description) continue;
      if (!date && amount === null) continue;
      if (!date || amount === null || amount <= 0n) { current.blockingRows.push(rowNumber); continue; }
      const inferredSupplier = !description;
      const supplier = description || previousSupplier;
      if (!supplier || supplier.length > 200) { current.blockingRows.push(rowNumber); continue; }
      if (description) previousSupplier = description;
      const invoice = cellString(row.getCell(4));
      const receipt = cellString(row.getCell(5));
      current.rows++;
      current.dates.push(date);
      if (inferredSupplier) current.inferredSupplierRows.push(rowNumber);
      current.payments.push({ date, amountCents: amount, supplier, sheet: current.name, row: rowNumber, invoice, receipt, inferredSupplier });
    }
    ledgerSheets.push(current);
  }
  const payments = ledgerSheets.flatMap((sheet) => sheet.payments);
  if (!detectedWorkTitle) detectedWorkTitle = targetWorkTitle?.trim() || '';
  if (!payments.length) throw new ValidationError('Não encontrei linhas de pagamento com data, descrição e valor reconhecíveis. Nenhum dado foi alterado.');
  const hash = createHash('sha256').update(bytes).digest('hex');
  const selectedTitle = (targetWorkTitle || detectedWorkTitle).trim();
  if (!selectedTitle) throw new ValidationError('Selecione a obra à qual estes pagamentos pertencem.');
  const previewHash = createHash('sha256').update(`${hash}\0${normalize(selectedTitle)}`).digest('hex');

  const supplierByKey = new Map<string, string>();
  for (const payment of payments) {
    const key = normalize(payment.supplier);
    if (!supplierByKey.has(key)) supplierByKey.set(key, payment.supplier);
  }
  const supplierPayments = new Map<string, Payment[]>();
  for (const payment of payments) {
    const supplier = supplierByKey.get(normalize(payment.supplier))!;
    const list = supplierPayments.get(supplier) ?? [];
    list.push(payment);
    supplierPayments.set(supplier, list);
  }
  const allDates = payments.map((payment) => payment.date).sort();
  const batch = {
    lote: `a-${hash.slice(0, 24)}-${createHash('sha256').update(normalize(selectedTitle)).digest('hex').slice(0, 8)}`,
    corte: allDates.at(-1)!,
    obras: [{ chave: 'target-work', titulo: selectedTitle, aba: ledgerSheets.map((sheet) => sheet.name).join(', ') }],
    fornecedores: [...supplierPayments.keys()],
    contratacoes: [...supplierPayments.entries()].map(([supplier, rows]) => {
      const total = rows.reduce((sum, payment) => sum + payment.amountCents, 0n);
      const dates = rows.map((payment) => payment.date).sort();
      return {
        obra: 'target-work', fornecedor: supplier,
        descricao: `Histórico de pagamentos importado · ${supplier}`,
        valorContratado: centsString(total), dataContratacao: dates[0]!, vencimento: dates.at(-1)!,
        observacoes: `Pagamentos históricos da planilha, agrupados pelo fornecedor ${supplier}.`,
        programado: '0.00', linhasProgramadas: [],
        pagamentos: rows.map((payment) => ({
          dataPagamento: payment.date, valor: centsString(payment.amountCents),
          observacoes: [`Aba ${payment.sheet}, linha ${payment.row}`, payment.invoice ? `NF ${payment.invoice}` : '', payment.receipt ? `RC ${payment.receipt}` : '', payment.inferredSupplier ? 'Fornecedor repetido da linha anterior' : ''].filter(Boolean).join(' · '),
        })),
      };
    }),
    pendencias: [],
  };
  return { parsed: { hash, detectedWorkTitle, ledgerSheets, skippedSheets, payments }, previewHash, batch };
}

export type SpreadsheetImportPreview = {
  previewHash: string;
  fileName: string;
  fileSize: number;
  selectedWorkTitle: string;
  detectedWorkTitle: string;
  eligible: boolean;
  alreadyApplied: boolean;
  blockedReason: string | null;
  paymentCount: number;
  supplierCount: number;
  totalPaid: string;
  dateRange: { from: string; to: string };
  sheets: Array<{ name: string; payments: number; totalPaid: string; inferredSupplierRows: number[]; blockingRows: number[] }>;
  excludedSheets: ParsedWorkbook['skippedSheets'];
  suppliers: Array<{ name: string; payments: number; totalPaid: string; firstPayment: string; lastPayment: string }>;
  workOptions: Array<{ id: string; title: string }>;
  reviewNotes: string[];
};

export async function previewSpreadsheetImport(file: File, targetWorkTitle?: string, workbook?: ExcelJS.Workbook): Promise<{ preview: SpreadsheetImportPreview; batch: Record<string, unknown> }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { parsed, previewHash, batch } = await parseWorkbook(bytes, file.name, targetWorkTitle, workbook);
  const workOptions = await withRead((db) => db.select({ id: obras.id, title: obras.titulo }).from(obras).orderBy(asc(obras.titulo)).limit(200));
  const workFound = workOptions.some((work) => normalize(work.title) === normalize((batch.obras as Array<{ titulo: string }>)[0]!.titulo));
  let importPreview: Awaited<ReturnType<typeof importWorkLedger>> | null = null;
  const blockedReasons: string[] = [];
  if (!workFound) blockedReasons.push(`A obra “${(batch.obras as Array<{ titulo: string }>)[0]!.titulo}” não existe entre as obras disponíveis. Selecione a obra correta ou cadastre-a antes de importar.`);
  const invalidRows = parsed.ledgerSheets.flatMap((sheet) => sheet.blockingRows.map((row) => `${sheet.name}!${row}`));
  if (invalidRows.length) blockedReasons.push(`${invalidRows.length} linha(s) têm data, valor ou fórmula que não puderam ser validados (${invalidRows.slice(0, 5).join(', ')}${invalidRows.length > 5 ? ', …' : ''}). Corrija a planilha antes de importar.`);
  let blockedReason: string | null = blockedReasons.length ? blockedReasons.join(' ') : null;
  if (!blockedReason) {
    try { importPreview = await importWorkLedger(batch, { apply: false, context: { system: 'assistente:previsualizacao', reason: 'Prévia de importação de pagamentos históricos' } }); }
    catch (error) { blockedReason = error instanceof Error ? error.message : 'Não foi possível validar os registros no banco.'; }
  }
  const payments = parsed.payments;
  const total = payments.reduce((sum, payment) => sum + payment.amountCents, 0n);
  const inferredRows = parsed.ledgerSheets.flatMap((sheet) => sheet.inferredSupplierRows.map((row) => `${sheet.name} · linha ${row}`));
  const preview: SpreadsheetImportPreview = {
    previewHash, fileName: file.name.replace(/[\u0000-\u001f]/g, '').slice(0, 180), fileSize: file.size,
    selectedWorkTitle: (batch.obras as Array<{ titulo: string }>)[0]!.titulo, detectedWorkTitle: parsed.detectedWorkTitle,
    eligible: Boolean(importPreview) && !importPreview!.jaAplicado && !blockedReason,
    alreadyApplied: importPreview?.jaAplicado ?? false, blockedReason,
    paymentCount: payments.length, supplierCount: new Set(payments.map((payment) => normalize(payment.supplier))).size,
    totalPaid: centsString(total), dateRange: { from: [...payments.map((payment) => payment.date)].sort()[0]!, to: [...payments.map((payment) => payment.date)].sort().at(-1)! },
    sheets: parsed.ledgerSheets.map((sheet) => ({ name: sheet.name, payments: sheet.payments.length, totalPaid: centsString(sheet.payments.reduce((sum, payment) => sum + payment.amountCents, 0n)), inferredSupplierRows: sheet.inferredSupplierRows, blockingRows: sheet.blockingRows })),
    excludedSheets: parsed.skippedSheets, workOptions,
    suppliers: (batch.contratacoes as Array<{ fornecedor: string; valorContratado: string; pagamentos: Array<{ dataPagamento: string }> }>).map((row) => ({
      name: row.fornecedor, payments: row.pagamentos.length, totalPaid: row.valorContratado,
      firstPayment: row.pagamentos.map((payment) => payment.dataPagamento).sort()[0]!, lastPayment: row.pagamentos.map((payment) => payment.dataPagamento).sort().at(-1)!,
    })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    reviewNotes: [
      'As abas reconhecidas são tratadas como pagamentos já realizados; o assistente cria contratos históricos totalmente pagos e os pagamentos correspondentes.',
      'Linhas sem fornecedor usam o último fornecedor preenchido acima; essas linhas aparecem destacadas na prévia.',
      'Abas sem data são excluídas desta importação e não serão convertidas em pagamentos.',
      ...(inferredRows.length ? [`Fornecedor herdado da linha anterior em ${inferredRows.join('; ')}.`] : []),
    ],
  };
  return { preview, batch };
}

export async function applySpreadsheetImport(file: File, targetWorkTitle: string, expectedPreviewHash: string, context: WriteContext) {
  const result = await previewSpreadsheetImport(file, targetWorkTitle);
  if (result.preview.previewHash !== expectedPreviewHash) throw new ValidationError('A planilha ou a obra selecionada mudou depois da prévia. Gere uma nova prévia e confira novamente.');
  if (!result.preview.eligible) throw new ValidationError(result.preview.blockedReason ?? 'Esta planilha não está pronta para importação.');
  return importWorkLedger(result.batch, { apply: true, context: { ...context, reason: 'Importação de pagamentos da planilha confirmada pelo usuário' } });
}

const PROPERTY_COLUMNS = [
  { key:'nome', aliases:['nome do imovel','imovel','nome'] },
  { key:'endereco', aliases:['endereco','endereco completo'] },
  { key:'carteira', aliases:['carteira','nome da carteira'] },
  { key:'tipo', aliases:['tipo','tipo de imovel'] },
  { key:'cep', aliases:['cep'] },
  { key:'logradouro', aliases:['logradouro','rua'] },
  { key:'numero', aliases:['numero'] },
  { key:'complemento', aliases:['complemento'] },
  { key:'bairro', aliases:['bairro'] },
  { key:'cidade', aliases:['cidade'] },
  { key:'uf', aliases:['uf','estado'] },
  { key:'inscricaoMunicipal', aliases:['inscricao municipal'] },
  { key:'matricula', aliases:['matricula'] },
  { key:'cartorioRegistro', aliases:['cartorio de registro','cartorio'] },
  { key:'gestorDescricao', aliases:['descricao do gestor','gestor'] },
  { key:'observacoes', aliases:['observacoes','observacao'] },
] as const;
type PropertyBatchRow = { row:number; payload:PropertyCreateDto; carteiraNome:string };
export type PropertyBatchPreview = {
  previewHash:string; fileName:string; fileSize:number; eligible:boolean; rowCount:number; validCount:number;
  blockedReason:string|null; errors:Array<{row:number;message:string}>;
  properties:Array<{row:number;nome:string;endereco:string;carteira:string;tipo:string}>;
};

function propertyHeader(sheet:ExcelJS.Worksheet):{row:number;columns:Map<string,number>}|null {
  for(let rowNumber=1;rowNumber<=Math.min(sheet.rowCount,20);rowNumber++){
    const columns=new Map<string,number>();
    sheet.getRow(rowNumber).eachCell((cell, column) => {
      const value=normalize(cellString(cell));
      for(const definition of PROPERTY_COLUMNS) if((definition.aliases as readonly string[]).includes(value)){columns.set(definition.key,column);break;}
    });
    if(columns.has('nome')&&columns.has('endereco')&&columns.has('carteira'))return{row:rowNumber,columns};
  }
  return null;
}

async function parsePropertyBatch(file:File, loadedWorkbook?:ExcelJS.Workbook):Promise<{preview:PropertyBatchPreview;rows:PropertyBatchRow[]}> {
  const bytes=new Uint8Array(await file.arrayBuffer());
  const workbook=loadedWorkbook??await readAssistantWorkbook(bytes,file.name);
  const selected=workbook.worksheets.map(sheet=>({sheet,header:propertyHeader(sheet)})).find(item=>item.header);
  if(!selected?.header)throw new ValidationError('Não encontrei as colunas Nome do imóvel, Endereço e Carteira. Use o modelo de cadastro de imóveis do assistente.');
  const sheet=selected.sheet, header=selected.header;
  const portfolios=(await listPortfolios({sortBy:'nome',sortOrder:'asc'})).data;
  const existing=(await listProperties({sortBy:'nome',sortOrder:'asc'})).data;
  const propertyKey = (name: string, address: string) => JSON.stringify([normalize(name), normalize(address)]);
  const existingByNameAndAddress = new Map(existing.map(item => [propertyKey(item.nome, item.endereco), item]));
  const rowsByNameAndAddress = new Map<string, number>();
  const errors:Array<{row:number;message:string}>=[], rows:PropertyBatchRow[]=[];
  const filledRows = populatedSpreadsheetRows(sheet, { after: header.row, columns: new Set(header.columns.values()) });
  for (const row of filledRows) {
    const rowNumber = row.number;
    const values:Record<string,string>={};
    let hasFormula=false;
    for(const [key,column] of header.columns){
      const cell=row.getCell(column);
      if(formulaCell(cell)){hasFormula=true;continue;}
      values[key]=cellString(cell).replace(/\s+/g,' ').trim();
    }
    if(hasFormula){errors.push({row:rowNumber,message:'Fórmulas não são aceitas. Substitua-as por valores.'});continue;}
    const carteira=portfolios.find(item=>normalize(item.nome)===normalize(values['carteira']??''));
    if(!carteira){errors.push({row:rowNumber,message:`A carteira “${values['carteira']||'não informada'}” não foi encontrada. Use o nome de uma carteira ativa já cadastrada.`});continue;}
    const input:Record<string,unknown>={carteiraId:carteira.id};
    for(const column of PROPERTY_COLUMNS){const value=values[column.key];if(column.key!=='carteira'&&value)input[column.key]=value;}
    const parsed=propertyCreateSchema.safeParse(input);
    if(!parsed.success){errors.push({row:rowNumber,message:parsed.error.issues.map(issue=>`${issue.path.join('.')}: ${issue.message}`).join(' ')});continue;}
    const key = propertyKey(parsed.data.nome, parsed.data.endereco);
    const duplicate=existingByNameAndAddress.get(key);
    if(duplicate){errors.push({row:rowNumber,message:`Já existe o imóvel “${duplicate.nome}” com esse endereço. Revise para evitar duplicidade.`});continue;}
    const duplicateInFile=rowsByNameAndAddress.get(key);
    if(duplicateInFile!==undefined){errors.push({row:rowNumber,message:`Esta linha repete o imóvel da linha ${duplicateInFile}.`});continue;}
    rowsByNameAndAddress.set(key, rowNumber);
    rows.push({row:rowNumber,payload:parsed.data,carteiraNome:carteira.nome});
  }
  const hash=createHash('sha256').update(bytes).digest('hex');
  const preview:PropertyBatchPreview={
    previewHash:hash,fileName:file.name.replace(/[\u0000-\u001f]/g,'').slice(0,180),fileSize:file.size,
    eligible:rows.length>0&&errors.length===0,rowCount:rows.length+errors.length,validCount:rows.length,
    blockedReason:errors.length?`Corrija ${errors.length} linha(s) antes de importar. Nenhum imóvel foi criado.`:rows.length?null:'Não encontrei linhas preenchidas para importar.',
    errors,properties:rows.map(item=>({row:item.row,nome:item.payload.nome,endereco:item.payload.endereco,carteira:item.carteiraNome,tipo:item.payload.tipo})),
  };
  return{preview,rows};
}

export async function previewPropertyBatchImport(file:File, workbook?:ExcelJS.Workbook) {
  return (await parsePropertyBatch(file,workbook)).preview;
}

export async function applyPropertyBatchImport(file:File,expectedPreviewHash:string,context:WriteContext) {
  const parsed=await parsePropertyBatch(file);
  if(parsed.preview.previewHash!==expectedPreviewHash)throw new ValidationError('A planilha mudou depois da prévia. Gere uma nova prévia e revise novamente.');
  if(!parsed.preview.eligible)throw new ValidationError(parsed.preview.blockedReason??'A planilha não está pronta para importar.');
  await withTransaction({...context,reason:'Cadastro em lote de imóveis confirmado no assistente'},async(db,audit)=>{
    const codes=await db.select({codigo:imoveis.codigo}).from(imoveis);
    let nextPropertyNumber = Number(nextCode('IMO', codes.map(row => row.codigo)).slice(4));
    for(const item of parsed.rows){
      const codigo = 'IMO-' + String(nextPropertyNumber++).padStart(3, '0');
      const input=item.payload;
      await db.insert(imoveis).values({
        codigo,carteira_id:input.carteiraId,nome:input.nome,endereco:input.endereco,tipo:input.tipo,
        cep:input.cep,logradouro:input.logradouro,numero:input.numero,complemento:input.complemento,bairro:input.bairro,
        cidade:input.cidade,uf:input.uf,inscricao_municipal:input.inscricaoMunicipal,matricula:input.matricula,
        cartorio_registro:input.cartorioRegistro,gestor_descricao:input.gestorDescricao,observacoes:input.observacoes,
        created_by:audit.created_by,updated_by:audit.updated_by,
      });
    }
  });
  return{criados:parsed.rows.length,imoveis:parsed.rows.map(item=>({nome:item.payload.nome,endereco:item.payload.endereco,carteira:item.carteiraNome}))};
}
