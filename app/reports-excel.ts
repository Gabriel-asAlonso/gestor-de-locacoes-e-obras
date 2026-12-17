import type { Cell, Font, Worksheet } from 'exceljs';
import type { ReportColumn, ReportDocument } from './reports-model';

const COLOR = { ink: 'FF17334D', muted: 'FF586777', line: 'FFD4DCE4', blue: 'FF3157A4', attention: 'FF963E50', attentionBg: 'FFFBEFF1', white: 'FFFFFFFF' };
const MONEY = '[$R$-pt-BR] #,##0.00;[Red]-[$R$-pt-BR] #,##0.00;[$R$-pt-BR] 0.00';
const HEADER = 11, FIRST = HEADER + 1;
const TITLES = { contracts: 'Locações e contratos', charges: 'Recebíveis', expenses: 'Despesas', works: 'Obras e reparos', cash: 'Fluxo de caixa', statements: 'Resultado por imóvel e unidade' };
type Summary = { label: string; key?: string; count?: boolean; closing?: boolean; accent?: boolean };
const SUMMARIES: Record<ReportDocument['id'], Summary[]> = {
  contracts: [{ label: 'Aluguel mensal contratado', key: 'rent' }, { label: 'Contratos', count: true }],
  charges: [{ label: 'Recebido / baixado', key: 'received' }, { label: 'Cobrado original', key: 'billed' }, { label: 'Saldo operacional', key: 'balance', accent: true }],
  expenses: [{ label: 'Pago', key: 'paid' }, { label: 'Valor lançado', key: 'amount' }, { label: 'Saldo em aberto', key: 'balance', accent: true }],
  works: [{ label: 'Custo comprometido', key: 'committed' }, { label: 'Previsto + reserva', key: 'budget' }, { label: 'Pago a fornecedores', key: 'supplierPaid' }],
  cash: [{ label: 'Entradas no recorte', key: 'incoming' }, { label: 'Saídas no recorte', key: 'outgoing' }, { label: 'Fechamento', key: 'running', closing: true, accent: true }],
  statements: [{ label: 'Recebido', key: 'received' }, { label: 'Pago', key: 'paid' }, { label: 'Parcela dos sócios', key: 'partnerShare', accent: true }],
};
const font = (size = 10, color = COLOR.ink, bold = false): Partial<Font> => ({ name: 'Arial', size, color: { argb: color }, bold });
const white = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: COLOR.white } };

function merge(sheet: Worksheet, top: number, left: number, bottom: number, right: number, value: Cell['value']): Cell {
  sheet.mergeCells(top, left, bottom, right);
  const cell = sheet.getCell(top, left); cell.value = value;
  return cell;
}
function rule(sheet: Worksheet, row: number, first: number, last: number, color = COLOR.line) {
  for (let col = first; col <= last; col++) sheet.getCell(row, col).border = { bottom: { style: 'thin', color: { argb: color } } };
}
function wrappedLines(value: unknown, width: number): number {
  const capacity = Math.max(6, Math.floor(width - 3));
  return String(value ?? '').split('\n').reduce((count, part) => count + Math.max(1, Math.ceil(part.length / capacity)), 0);
}
function columnWidth(column: ReportColumn) {
  if (column.kind === 'money') return Math.max(22, column.width ?? 0);
  if (column.kind === 'date') return 20;
  if (column.key === 'id') return 15;
  if (column.key === 'status') return 17;
  if (column.key === 'competence') return 17;
  if (column.key === 'property') return Math.max(31, column.width ?? 0);
  return column.width ?? 26;
}
function base(sheet: Worksheet, lastRow: number, lastCol: number) {
  sheet.views = [{ state: 'normal', showGridLines: false }];
  sheet.properties.defaultRowHeight = 22;
  sheet.getColumn(1).width = 4;
  sheet.getColumn(lastCol + 1).width = 4;
  for (let row = 1; row <= lastRow; row++) {
    for (let col = 1; col <= lastCol + 1; col++) {
      const cell = sheet.getCell(row, col);
      cell.font = font(); cell.fill = white; cell.alignment = { vertical: 'middle' };
    }
  }
  sheet.getRow(1).height = 15;
  sheet.getRow(3).height = 36;
  sheet.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .35, right: .35, top: .45, bottom: .45, header: .15, footer: .2 } };
}

/** Editorial essencial, approved without frozen-row or frozen-column dividers. */
export async function createReportExcel(model: ReportDocument): Promise<Uint8Array> {
  if (!SUMMARIES[model.id].length || model.columns.length < 6) throw new Error('Este relatório ainda não está disponível para exportação.');
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Locações & Recebíveis'; workbook.created = new Date(model.generatedAt);
  workbook.calcProperties.fullCalcOnLoad = true;
  const sheet = workbook.addWorksheet('Dados', { properties: { tabColor: { argb: COLOR.ink } } });
  const lastCol = model.columns.length + 1, lastData = HEADER + model.rows.length, totalRow = lastData + 1, endRow = totalRow + 4;
  base(sheet, endRow, lastCol);
  model.columns.forEach((col, i) => { sheet.getColumn(i + 2).width = columnWidth(col); });
  const brand = merge(sheet, 2, 2, 2, lastCol - 4, 'L·R  Locações & Recebíveis'); brand.font = font(10, COLOR.ink, true);
  const issued = merge(sheet, 2, lastCol - 3, 2, lastCol, `Emissão ${new Date(model.generatedAt).toLocaleDateString('pt-BR')}`); issued.font = font(10, COLOR.muted); issued.alignment = { vertical: 'middle', horizontal: 'right' };
  const title = merge(sheet, 3, 2, 3, lastCol, TITLES[model.id]); title.font = { name: 'Georgia', size: 22, color: { argb: COLOR.ink } };
  const contextText = `${model.criteria[0]?.label ?? 'Período'}: ${model.criteria[0]?.value ?? ''}. Posição atual na emissão.`;
  const context = merge(sheet, 4, 2, 4, lastCol, contextText); context.font = font(10, COLOR.muted); context.alignment = { wrapText: true, vertical: 'middle' };
  sheet.getRow(4).height = Math.max(28, wrappedLines(contextText, model.columns.reduce((sum, col) => sum + columnWidth(col), 0)) * 14 + 8);
  rule(sheet, 4, 2, lastCol);

  const header = sheet.getRow(HEADER); header.height = 44;
  model.columns.forEach((column, i) => {
    const cell = header.getCell(i + 2); cell.value = column.label; cell.font = font(10, COLOR.ink, true);
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  rule(sheet, HEADER, 2, lastCol, COLOR.ink);
  for (const [index, source] of model.rows.entries()) {
    const row = sheet.getRow(FIRST + index);
    row.height = Math.min(409, Math.max(36, ...model.columns.map(col => wrappedLines(source[col.key], columnWidth(col)) * 14 + 10)));
    for (const [i, column] of model.columns.entries()) {
      const cell = row.getCell(i + 2), value = source[column.key];
      cell.value = value == null ? 'Não informado' : column.kind === 'money' ? Number(value) / 100 : column.kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(`${value}T12:00:00Z`) : value;
      cell.alignment = { vertical: 'middle', wrapText: true, horizontal: column.kind === 'money' || column.kind === 'number' ? 'right' : column.kind === 'date' || ['competence', 'status'].includes(column.key) ? 'center' : 'left' };
      if (column.key === 'id') cell.font = font(10, COLOR.muted);
      if (column.kind === 'money') cell.numFmt = MONEY;
      if (column.kind === 'date') cell.numFmt = 'dd/mm/yyyy';
    }
    rule(sheet, row.number, 2, lastCol);
  }
  sheet.autoFilter = { from: { row: HEADER, column: 2 }, to: { row: Math.max(HEADER, lastData), column: lastCol } };
  const firstMoney = model.columns.findIndex(column => column.total);
  merge(sheet, totalRow, 2, totalRow, Math.max(2, firstMoney + 1), 'Total do recorte').font = font(10, COLOR.ink, true);
  sheet.getRow(totalRow).height = 32;
  model.columns.forEach((column, i) => {
    const cell = sheet.getCell(totalRow, i + 2);
    if (column.total) {
      const value = model.totals[column.key];
      const result = value == null ? 'Não informado' : value / 100;
      const range = `${sheet.getColumn(i + 2).letter}${FIRST}:${sheet.getColumn(i + 2).letter}${lastData}`;
      cell.value = model.rows.length ? { formula: `IF(COUNT(${range})<ROWS(${range}),"Não informado",SUM(${range}))`, result } : result;
      cell.numFmt = MONEY; cell.font = font(10, column.key === 'balance' ? COLOR.blue : COLOR.ink, true); cell.alignment = { horizontal: 'right', vertical: 'middle' };
    }
    cell.border = { top: { style: 'thin', color: { argb: COLOR.ink } }, bottom: { style: 'double', color: { argb: COLOR.line } } };
    if (model.rows.length && ['balance', 'running'].includes(column.key)) sheet.addConditionalFormatting({ ref: `${sheet.getColumn(i + 2).letter}${FIRST}:${sheet.getColumn(i + 2).letter}${lastData}`, rules: [{ type: 'cellIs', operator: 'greaterThan', formulae: [0], priority: 1, style: { font: { bold: true, color: { argb: COLOR.blue } } } }] });
    if (model.rows.length && column.key === 'status') sheet.addConditionalFormatting({ ref: `${sheet.getColumn(i + 2).letter}${FIRST}:${sheet.getColumn(i + 2).letter}${lastData}`, rules: [{ type: 'expression', formulae: [`ISNUMBER(SEARCH("Vencida",${sheet.getColumn(i + 2).letter}${FIRST}))`], priority: 2, style: { font: { bold: true, color: { argb: COLOR.attention } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.attentionBg } } } }] });
  });
  const summarySpans = [[2, lastCol - 5], [lastCol - 3, lastCol - 2], [lastCol - 1, lastCol]];
  for (const [index, item] of SUMMARIES[model.id].entries()) {
    const [left, right] = summarySpans[index], label = merge(sheet, 6, left, 6, right, item.label);
    label.font = font(10, COLOR.muted); label.alignment = { vertical: 'middle', horizontal: index ? 'right' : 'left', wrapText: true };
    const columnIndex = model.columns.findIndex(col => col.key === item.key), sourceCell = item.count ? null : sheet.getCell(item.closing ? lastData : totalRow, columnIndex + 2);
    const amount = item.count ? model.rows.length : item.closing ? model.rows.at(-1)?.[item.key!] : model.totals[item.key!];
    const result = item.count ? Number(amount) : amount == null ? 'Não informado' : Number(amount) / 100;
    const cell = merge(sheet, 7, left, 8, right, model.id !== 'statements' && sourceCell && (model.rows.length || !item.closing) ? { formula: sourceCell.address, result } : result);
    cell.font = font(16, item.accent ? COLOR.blue : COLOR.ink, index === 0 || Boolean(item.accent)); cell.alignment = { vertical: 'middle', horizontal: index ? 'right' : 'left' };
    if (!item.count) cell.numFmt = MONEY;
  }
  merge(sheet, 10, 2, 10, lastCol - 4, model.id === 'cash' ? 'Movimentações do período' : model.id === 'charges' ? 'Relação de cobranças' : 'Registros do recorte').font = font(10, COLOR.ink, true);
  const count = merge(sheet, 10, lastCol - 3, 10, lastCol, `${model.rows.length} ${model.rows.length === 1 ? 'registro' : 'registros'}`); count.font = font(10, COLOR.muted); count.alignment = { horizontal: 'right', vertical: 'middle' };
  const criteriaText = model.criteria.slice(1).map(c => `${c.label}: ${c.value}`).join('. ');
  for (const [offset, text] of [[2, criteriaText], [3, 'O período seleciona registros; os saldos representam a posição na emissão. Critérios completos na aba Critérios e notas.']] as const) {
    const cell = merge(sheet, totalRow + offset, 2, totalRow + offset, lastCol, text); cell.font = font(10, COLOR.muted); cell.alignment = { wrapText: true, vertical: 'middle' };
    sheet.getRow(totalRow + offset).height = Math.max(28, wrappedLines(text, model.columns.reduce((sum, col) => sum + columnWidth(col), 0)) * 14 + 10);
  }
  sheet.pageSetup.printTitlesRow = `${HEADER}:${HEADER}`;
  sheet.pageSetup.printArea = `B2:${sheet.getColumn(lastCol).letter}${endRow - 1}`;
  sheet.headerFooter.oddFooter = `&LLocações && Recebíveis&C${model.title.replace(/&/g, '&&')}&RPágina &P de &N`;

  const info = workbook.addWorksheet('Critérios e notas', { properties: { tabColor: { argb: COLOR.muted } } });
  const metadata: Array<[string, string | number]> = [['Relatório', model.title], ['Emissão', new Date(model.generatedAt).toLocaleString('pt-BR')], ['Registros', model.rows.length], ...model.criteria.map(c => [c.label, c.value] as [string, string])];
  const infoEnd = 8 + metadata.length + model.notes.length * 2;
  base(info, infoEnd, 7); info.getColumn(2).width = 32; info.getColumn(3).width = 3;
  for (let col = 4; col <= 7; col++) info.getColumn(col).width = 24;
  merge(info, 2, 2, 2, 7, 'L·R  Locações & Recebíveis').font = font(10, COLOR.ink, true);
  merge(info, 3, 2, 3, 7, 'Critérios e notas de leitura').font = { name: 'Georgia', size: 22, color: { argb: COLOR.ink } };
  rule(info, 4, 2, 7);
  let infoRow = 6;
  for (const [label, value] of metadata) {
    info.getCell(infoRow, 2).value = label; info.getCell(infoRow, 2).font = font(10, COLOR.muted); info.getCell(infoRow, 2).alignment = { vertical: 'middle', wrapText: true };
    merge(info, infoRow, 4, infoRow, 7, value).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    info.getRow(infoRow).height = Math.max(32, Math.max(wrappedLines(label, 32), wrappedLines(value, 96)) * 14 + 10); rule(info, infoRow, 2, 7); infoRow++;
  }
  infoRow += 2; info.getCell(infoRow, 2).value = 'Critérios de leitura'; info.getCell(infoRow, 2).font = font(10, COLOR.ink, true); infoRow++;
  for (const note of model.notes) {
    const cell = merge(info, infoRow, 2, infoRow, 7, note); cell.font = font(10, COLOR.muted); cell.alignment = { vertical: 'top', wrapText: true };
    info.getRow(infoRow).height = Math.min(409, Math.max(38, wrappedLines(note, 120) * 15 + 14)); infoRow += 2;
  }
  info.pageSetup.printArea = `B2:G${infoRow - 1}`;
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
