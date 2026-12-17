import ExcelJS from 'exceljs';

export const MAX_ASSISTANT_SPREADSHEET_BYTES = 10 * 1024 * 1024;

export function populatedSpreadsheetRows(
  sheet: ExcelJS.Worksheet,
  options: { after?: number; columns?: ReadonlySet<number> } = {},
) {
  const rows: ExcelJS.Row[] = [];
  sheet.eachRow(row => {
    if (row.number <= (options.after ?? 0)) return;
    let populated = false;
    row.eachCell((cell, column) => {
      if (cell.type === ExcelJS.ValueType.Merge) return;
      // Formulas are content and still go through the importer's formula validation.
      if (cell.type !== ExcelJS.ValueType.Formula && !cell.text.trim()) return;
      if (!options.columns || options.columns.has(column)) populated = true;
    });
    if (!populated) return;
    rows.push(row);
  });
  return rows;
}
