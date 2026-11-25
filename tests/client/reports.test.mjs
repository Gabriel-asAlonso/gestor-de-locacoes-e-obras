import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import ExcelJS from 'exceljs';
import { PDFDocument } from 'pdf-lib';

mkdirSync('.tmp', { recursive: true });
const moduleFile = resolve('.tmp', `reports-${randomUUID()}.mjs`);
await build({ stdin: { contents: `export * from './app/reports-model';export * from './app/reports-export';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: moduleFile });
const { buildReportDocument, reportFilterOptions, hasReportPermission, canViewReports, validateReportFilters, createReportExcel, createReportPdf } = await import(pathToFileURL(moduleFile).href);
after(() => unlinkSync(moduleFile));
const permissions = ['contratos:ler', 'cobrancas:ler', 'recebimentos:ler', 'despesas:ler', 'obras:ler'];
const filters = { start: '2026-11-01', end: '2026-11-30', property: 'all', person: 'all', status: 'all' };
const stamp = '2026-11-16T12:00:00.000Z';
const pdfFonts = Object.fromEntries([['body', 'NotoSans-Regular.ttf'], ['emphasis', 'NotoSans-SemiBold.ttf'], ['display', 'Gelasio-Regular.ttf']].map(([key, name]) => [key, new Uint8Array(readFileSync(`public/fonts/${name}`))]));
const sources = () => ({
  properties: [{ id: 'I-1', databaseId: 'property-id', name: 'Imóvel A' }], units: [],
  contracts: [{ id: 'CT-1', databaseId: 'contract-id', property: 'Imóvel A', tenant: 'José & Cia', units: ['Sala 1'], startIso: '2026-01-01', endIso: '2027-01-01', rent: 1284.93, estado: 'ativo' }],
  charges: [{ id: 'COB-1', databaseId: 'charge-id', property: 'Imóvel A', tenant: 'José & Cia', competence: '11/2026', status: 'Negociada', receivedAmount: 400.10, operationalBalance: 800, items: [{ dueDateIso: '2026-11-05', amount: 1000.10, received: 400.10 }, { dueDateIso: '2026-12-05', amount: 100, received: 0 }], cashFlow: { receipts: [{ id: 'r1', date: '2026-11-10', amount: 390.10 }], dues: [{ id: 'p1', date: '2026-11-20', amount: 800 }] } }],
  expenses: [{ id: 'DES-1', databaseId: 'expense-id', supplier: 'Fornecedor A', supplierId: 'supplier-id', description: 'Energia', category: 'Consumo', amount: 100, balance: 30, dueIso: '2026-11-12', status: 'Pendente', allocationType: 'Imóvel', allocationId: 'property-id', payments: [{ id: 'paid', dateIso: '2026-11-12', amount: 70 }] }],
  works: [{ id: 'OBR-1', databaseId: 'work-id', property: 'Imóvel A', manager: 'Maria', title: 'Reforma', startDateIso: '2026-10-01', endDateIso: '2026-12-01', status: 'Em andamento', budget: 1000, reserve: 100 }],
  workFinances: { 'work-id': { totalCommitted: 800, supplierPaid: 200 } },
});
const report = (id, f = filters, source = sources(), granted = permissions) => buildReportDocument(id, f, source, granted, stamp, '2026-11-16');

test('permissões controlam a página, filtros e geração; rateios demonstrativos nunca são exportados', () => {
  assert.equal(canViewReports([]), false); assert.equal(canViewReports(['obras:ler']), true);
  assert.equal(hasReportPermission('cash', ['cobrancas:ler', 'despesas:ler']), false);
  assert.throws(() => report('charges', filters, sources(), ['cobrancas:ler']), /perfil/);
  assert.deepEqual(reportFilterOptions('charges', sources(), []), { properties: [], persons: [], statuses: [] });
  assert.throws(() => report('statements'), /apuração real/);
});
test('datas reais, ordem, limite e seleção vazia', () => {
  assert.match(validateReportFilters({ ...filters, start: '2026-02-30' }), /válidas/);
  assert.match(validateReportFilters({ ...filters, start: '2026-12-01' }), /posterior/);
  assert.match(validateReportFilters({ ...filters, start: '2020-01-01' }), /366/);
  assert.equal(report('contracts', { ...filters, person: 'Outro' }).rows.length, 0);
});
test('contratos e obras usam interseção da vigência, valores em centavos e dados ausentes distintos de zero', () => {
  assert.equal(report('contracts').totals.rent, 128493);
  const w = report('works'); assert.equal(w.totals.budget, 110000); assert.equal(w.totals.committed, 80000); assert.equal(w.totals.supplierPaid, 20000);
  const src = sources(); src.workFinances = {}; assert.equal(report('works', filters, src).rows[0].committed, null); assert.equal(report('works', filters, src).totals.committed, null);
  src.contracts[0].startIso = ''; assert.equal(report('contracts', filters, src).rows.length, 0); assert.match(report('contracts', filters, src).notes.at(-1), /sem datas/);
});
test('cobrança é consolidada uma vez; saldo negociado não é recalculado a partir dos itens originais', () => {
  const model = report('charges'); assert.equal(model.rows.length, 1); assert.equal(model.totals.billed, 110010); assert.equal(model.totals.received, 40010); assert.equal(model.totals.balance, 80000);
  assert.match(model.notes.join(' '), /todos os itens/); assert.match(model.notes.join(' '), /data de crédito/);
});
test('despesas vinculadas, pagamentos efetivos e filtros não incluem outros imóveis', () => {
  const model = report('expenses'); assert.equal(model.rows[0].property, 'Imóvel A'); assert.equal(model.totals.paid, 7000); assert.equal(model.totals.balance, 3000);
  assert.equal(report('expenses', { ...filters, property: 'Imóvel B' }).rows.length, 0);
  const src = sources(); src.expenses[0].allocationType = 'Carteira'; assert.equal(report('expenses', { ...filters, property: 'Imóvel A' }, src).rows.length, 0);
});
test('fluxo reutiliza datas de crédito, acordo vigente e separa realizado de projetado', () => {
  const src = sources(); src.charges[0].cashFlow.receipts.push({ id: 'opening', date: '2026-10-01', amount: 100 });
  const model = report('cash', filters, src); assert.equal(model.rows.length, 3); assert.equal(model.totals.incoming, 119010); assert.equal(model.totals.outgoing, 7000); assert.equal(model.rows.at(-1).running, 122010);
  assert.deepEqual(model.rows.map(row => row.person), ['Entradas', 'Saídas', 'Entradas']);
  const realized = report('cash', { ...filters, status: 'Realizado' }, src); assert.equal(realized.rows.length, 2); assert.equal(realized.rows.at(-1).running, 42010);
});
test('Excel mantém tipos numéricos, mesmos totais e textos que parecem fórmula como texto', async () => {
  const src = sources(); src.contracts[0].tenant = '=HYPERLINK("https://example.invalid")';
  const model = report('contracts', filters, src); const bytes = await createReportExcel(model);
  const book = new ExcelJS.Workbook(); await book.xlsx.load(bytes); const sheet = book.getWorksheet('Dados');
  assert.equal(sheet.getCell('D12').value, src.contracts[0].tenant); assert.equal(sheet.getCell('H12').value, 1284.93); assert.equal(sheet.getCell('H13').result, 1284.93); assert.ok(book.getWorksheet('Critérios e notas')); assert.equal(sheet.getCell('F12').value instanceof Date, true);
});

test('Excel editorial preserva todos os campos dos cinco relatórios, totais, filtros e ausência de divisores', async () => {
  mkdirSync('outputs/excel-editorial-aplicado', { recursive: true });
  for (const id of ['contracts', 'charges', 'expenses', 'works', 'cash']) {
    const model = report(id), before = JSON.stringify(model), bytes = await createReportExcel(model);
    assert.equal(JSON.stringify(model), before);
    const book = new ExcelJS.Workbook(); await book.xlsx.load(bytes);
    const sheet = book.getWorksheet('Dados'); assert.equal(book.worksheets.length, 2);
    assert.ok(book.worksheets.every(s => s.views.every(view => view.state === 'normal' && !view.xSplit && !view.ySplit)));
    assert.equal(sheet.getCell('B3').font.name, 'Georgia');
    assert.deepEqual(sheet.autoFilter, `B11:${sheet.getColumn(model.columns.length + 1).letter}${11 + model.rows.length}`);
    for (const [i, col] of model.columns.entries()) {
      assert.equal(sheet.getCell(11, i + 2).value, col.label);
      for (const [rowIndex, source] of model.rows.entries()) {
        const cell = sheet.getCell(rowIndex + 12, i + 2), value = source[col.key];
        if (value == null) assert.equal(cell.value, 'Não informado');
        else if (col.kind === 'money') assert.equal(cell.value, value / 100);
        else if (col.kind === 'date') assert.equal(cell.value.toISOString().slice(0, 10), value);
        else assert.equal(cell.value, value);
      }
      if (col.total) assert.equal(sheet.getCell(12 + model.rows.length, i + 2).result, model.totals[col.key] == null ? 'Não informado' : model.totals[col.key] / 100);
    }
    const info = book.getWorksheet('Critérios e notas'), text = info.getSheetValues().flat(2).join(' ');
    for (const note of model.notes) assert.ok(text.includes(note));
    if (id === 'cash') assert.equal(sheet.getCell('I7').result, model.rows.at(-1).running / 100, 'Fechamento usa o último saldo, não soma saldos acumulados');
    writeFileSync(`outputs/excel-editorial-aplicado/fixture-${id}.xlsx`, bytes);
    writeFileSync(`outputs/excel-editorial-aplicado/fixture-${id}.json`, JSON.stringify(model));
  }
});

test('Excel mantém ausência financeira distinta de zero e exporta 200 registros com nomes extensos', async () => {
  const missing = sources(); missing.workFinances = {};
  const bytes = await createReportExcel(report('works', filters, missing));
  const book = new ExcelJS.Workbook(); await book.xlsx.load(bytes); const sheet = book.getWorksheet('Dados');
  assert.equal(sheet.getCell('J12').value, 'Não informado'); assert.equal(sheet.getCell('J13').result, 'Não informado');
  assert.equal(sheet.getCell('B7').result, 'Não informado');
  writeFileSync('outputs/excel-editorial-aplicado/ausencia.xlsx', bytes);
  const src = sources(); src.contracts = Array.from({length:200}, (_,i)=>({...src.contracts[0],id:`CT-${i}`,tenant:i===0?'NomeMuitoExtensoSemEspaços'.repeat(5)+' José Ω':`Locatário ${i}`,rent:i===0?1284930:0}));
  const stress = await createReportExcel(report('contracts', filters, src));
  const large = new ExcelJS.Workbook(); await large.xlsx.load(stress); const data = large.getWorksheet('Dados');
  assert.equal(data.getCell('B211').value, 'CT-199'); assert.equal(data.getCell('H212').result, 1284930); assert.equal(data.getCell('H13').value, 0);
  assert.equal(data.getCell('D12').value, src.contracts[0].tenant); assert.ok(data.getRow(12).height > data.getRow(13).height);
  writeFileSync('outputs/excel-editorial-aplicado/teste-200-contratos.xlsx', stress);
});
test('PDF pagina 200 registros e textos longos sem perder registros; contém fonte Unicode incorporada', async () => {
  const src = sources(); src.contracts = Array.from({ length: 200 }, (_, i) => ({ ...src.contracts[0], id: `CT-${i}`, tenant: i === 0 ? 'NomeMuitoExtensoSemEspaços'.repeat(5) + ' José Ω' : `Locatário ${i}`, rent: i === 0 ? 1284930 : 0 }));
  const model = report('contracts', filters, src); const bytes = await createReportPdf(model, pdfFonts);
  const pdf = await PDFDocument.load(bytes); assert.ok(pdf.getPageCount() > 5); assert.equal(pdf.getTitle(), model.title); assert.equal(model.rows.length, 200);
  assert.ok(pdf.getPages().every(page => page.getWidth() < page.getHeight()), 'Approved portrait orientation');
  mkdirSync('outputs/pdf-editorial-aplicado', { recursive: true }); writeFileSync('outputs/pdf-editorial-aplicado/teste-200-contratos.pdf', bytes);
});

test('identidade editorial gera os cinco relatórios, incluindo ausências e campos longos, sem alterar o modelo', async () => {
  mkdirSync('outputs/pdf-editorial-aplicado', { recursive: true });
  for (const id of ['contracts', 'charges', 'expenses', 'works', 'cash']) {
    const model = report(id), before = JSON.stringify(model), bytes = await createReportPdf(model, pdfFonts), pdf = await PDFDocument.load(bytes);
    assert.equal(JSON.stringify(model), before); assert.equal(pdf.getTitle(), model.title); assert.ok(pdf.getPageCount() >= 1);
    assert.ok(pdf.getPages().every(page => Math.abs(page.getWidth() - 595.28) < .01 && Math.abs(page.getHeight() - 841.89) < .01));
    writeFileSync(`outputs/pdf-editorial-aplicado/fixture-${id}.pdf`, bytes);
    writeFileSync(`outputs/pdf-editorial-aplicado/fixture-${id}.json`, JSON.stringify(model));
  }
  const src = sources(); src.workFinances = {}; const model = report('works', filters, src);
  writeFileSync('outputs/pdf-editorial-aplicado/ausencia.pdf', await createReportPdf(model, pdfFonts));
});

test('campos novos não são silenciosamente omitidos da exportação PDF', async () => {
  const model = report('contracts'); model.columns.push({ key: 'nova-coluna', label: 'Nova coluna' });
  await assert.rejects(createReportPdf(model, pdfFonts), /todas as suas colunas/);
});
