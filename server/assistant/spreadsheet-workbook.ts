import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { SaxesParser } from 'saxes';
import { ValidationError } from '../common/errors.ts';
import { MAX_ASSISTANT_SPREADSHEET_BYTES } from './spreadsheet-rows.ts';

const spreadsheetNamespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const escapeXml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll('\r', '&#13;');

function normalizeSpreadsheetXml(xml: string) {
  const parts: string[] = [];
  let changed = false;
  // ExcelJS looks up SpreadsheetML elements by unqualified name.
  const parser = new SaxesParser({ xmlns: true });
  const elementName = (tag: { uri: string; name: string; local: string }) =>
    tag.uri === spreadsheetNamespace ? tag.local : tag.name;
  parser.on('opentag', tag => {
    const name = elementName(tag);
    if (name !== tag.name) changed = true;
    parts.push('<', name);
    for (const attribute of Object.values(tag.attributes)) {
      const key = attribute.uri === relationshipNamespace && attribute.local === 'id' ? 'r:id' : attribute.name;
      if (key !== attribute.name) {
        changed = true;
        if (tag.ns.r !== relationshipNamespace) parts.push(' xmlns:r="', relationshipNamespace, '"');
      }
      parts.push(' ', key, '="', escapeXml(attribute.value), '"');
    }
    parts.push('>');
  });
  parser.on('closetag', tag => parts.push('</', elementName(tag), '>'));
  parser.on('text', value => parts.push(escapeXml(value)));
  parser.on('cdata', value => parts.push(escapeXml(value)));
  parser.on('doctype', () => { throw new Error('Unsupported spreadsheet XML declaration'); });
  parser.write(xml).close();
  return changed ? parts.join('') : null;
}

async function loadWithNormalizedXml(bytes: Buffer) {
  const zip = await JSZip.loadAsync(bytes);
  let changed = false;
  for (const entry of Object.values(zip.files)) {
    if (!/^xl\/(?:workbook|styles|sharedStrings|worksheets\/[^/]+)\.xml$/.test(entry.name)) continue;
    const xml = await entry.async('string');
    if (!/<\/?[\w.-]+:/.test(xml)) continue;
    const normalized = normalizeSpreadsheetXml(xml);
    if (normalized === null) continue;
    zip.file(entry.name, normalized);
    changed = true;
  }
  return changed ? loadWorkbook(await zip.generateAsync({ type: 'nodebuffer' })) : null;
}

function loadWorkbook(bytes: Buffer) {
  return new ExcelJS.Workbook().xlsx.load(bytes as unknown as Parameters<ExcelJS.Workbook['xlsx']['load']>[0]);
}

export async function readAssistantWorkbook(bytes: Uint8Array, fileName: string) {
  if (!bytes.length || bytes.byteLength > MAX_ASSISTANT_SPREADSHEET_BYTES) throw new ValidationError('A planilha precisa ter até 10 MB.');
  if (!fileName.toLowerCase().endsWith('.xlsx')) throw new ValidationError('Envie uma planilha .xlsx. Arquivos .xls, .xlsm e outros formatos não são aceitos.');
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new ValidationError('O arquivo não parece ser uma planilha .xlsx válida.');

  const buffer = Buffer.from(bytes);
  let workbook = await loadWorkbook(buffer).catch(() => null);
  if (!workbook?.worksheets.length || workbook.worksheets.some(sheet => sheet.actualRowCount === 0)) {
    workbook = await loadWithNormalizedXml(buffer).catch(() => null) ?? workbook;
  }
  if (!workbook) throw new ValidationError('Não consegui ler as abas deste arquivo .xlsx. Abra no Excel, salve uma nova cópia e tente novamente.');
  if (!workbook.worksheets.length) throw new ValidationError('Não encontrei nenhuma aba na planilha.');
  return workbook;
}
