import { displayReportCell, reportMoney, type ReportDocument, type ReportRow } from './reports-model';
import type { PDFFont } from 'pdf-lib';

export type ReportPdfFonts = { body: Uint8Array; emphasis: Uint8Array; display: Uint8Array };
let fontRequest: Promise<ReportPdfFonts> | undefined;
async function loadFonts(): Promise<ReportPdfFonts> {
  if (!fontRequest) fontRequest = Promise.all(['NotoSans-Regular.ttf', 'NotoSans-SemiBold.ttf', 'Gelasio-Regular.ttf'].map(async name => {
    const response = await fetch(`/fonts/${name}`);
    if (!response.ok) throw new Error('Não foi possível carregar as fontes do PDF. Tente gerar novamente.');
    return new Uint8Array(await response.arrayBuffer());
  })).then(([body, emphasis, display]) => ({ body, emphasis, display })).catch(error => { fontRequest = undefined; throw error; });
  return fontRequest;
}
type Kind = 'body' | 'emphasis' | 'display';
type Line = { text: string; font: Kind; size: number; muted?: boolean; attention?: boolean };
type Column = { label: string; weight: number; fields: string[]; moneyKey?: string; dateKey?: string };
const LAYOUTS: Record<ReportDocument['id'], Column[]> = {
  contracts: [
    { label: 'Locação', weight: 250, fields: ['id', 'property', 'person', 'units', 'status'] },
    { label: 'Início', weight: 76, fields: ['start'], dateKey: 'start' },
    { label: 'Término', weight: 76, fields: ['end'], dateKey: 'end' },
    { label: 'Aluguel / mês', weight: 97, fields: ['rent'], moneyKey: 'rent' },
  ],
  charges: [
    { label: 'Locação', weight: 190, fields: ['id', 'property', 'person', 'competence', 'status'] },
    { label: 'Venc. original', weight: 63, fields: ['due'], dateKey: 'due' },
    { label: 'Cobrado', weight: 82, fields: ['billed'], moneyKey: 'billed' },
    { label: 'Recebido', weight: 82, fields: ['received'], moneyKey: 'received' },
    { label: 'Saldo', weight: 82, fields: ['balance'], moneyKey: 'balance' },
  ],
  expenses: [
    { label: 'Despesa / fornecedor', weight: 190, fields: ['id', 'property', 'person', 'description', 'category', 'status'] },
    { label: 'Vencimento', weight: 63, fields: ['due'], dateKey: 'due' },
    { label: 'Lançado', weight: 82, fields: ['amount'], moneyKey: 'amount' },
    { label: 'Pago', weight: 82, fields: ['paid'], moneyKey: 'paid' },
    { label: 'Saldo', weight: 82, fields: ['balance'], moneyKey: 'balance' },
  ],
  works: [
    { label: 'Obra / responsável', weight: 182, fields: ['id', 'title', 'property', 'person', 'status'] },
    { label: 'Execução', weight: 71, fields: ['start', 'end'] },
    { label: 'Previsto + reserva', weight: 82, fields: ['budget'], moneyKey: 'budget' },
    { label: 'Comprometido', weight: 82, fields: ['committed'], moneyKey: 'committed' },
    { label: 'Pago a fornecedores', weight: 82, fields: ['supplierPaid'], moneyKey: 'supplierPaid' },
  ],
  cash: [
    { label: 'Movimento / imóvel', weight: 190, fields: ['property', 'description', 'reference', 'person', 'status'] },
    { label: 'Data', weight: 63, fields: ['date'], dateKey: 'date' },
    { label: 'Entrada', weight: 82, fields: ['incoming'], moneyKey: 'incoming' },
    { label: 'Saída', weight: 82, fields: ['outgoing'], moneyKey: 'outgoing' },
    { label: 'Saldo acumulado', weight: 82, fields: ['running'], moneyKey: 'running' },
  ],
  statements: [
    { label: 'Imóvel / unidade / sócio', weight: 220, fields: ['id', 'property', 'unit', 'person', 'percentage', 'status'] },
    { label: 'Recebido', weight: 76, fields: ['received'], moneyKey: 'received' },
    { label: 'Pago', weight: 76, fields: ['paid'], moneyKey: 'paid' },
    { label: 'Resultado do mês', weight: 76, fields: ['monthlyResult'], moneyKey: 'monthlyResult' },
    { label: 'Saldo anterior', weight: 76, fields: ['priorBalance'], moneyKey: 'priorBalance' },
    { label: 'Disponível', weight: 76, fields: ['available'], moneyKey: 'available' },
    { label: 'Parcela do sócio', weight: 76, fields: ['partnerShare'], moneyKey: 'partnerShare' },
    { label: 'Saldo negativo seguinte', weight: 76, fields: ['carryForward'], moneyKey: 'carryForward' },
  ],
};
const HEADINGS = {
  contracts: ['Relatório de locações', 'Locações e contratos'], charges: ['Relatório de locações', 'Recebíveis'],
  expenses: ['Relatório financeiro', 'Despesas'], works: ['Relatório de obras', 'Obras e reparos'],
  cash: ['Relatório financeiro', 'Fluxo de caixa'], statements: ['Prestação de contas interna', 'Resultado por imóvel e unidade'],
};
const numeric = (value: number | null | undefined) => value == null ? 'Não informado' : reportMoney(value);
function reportSummary(model: ReportDocument) {
  const t = model.totals;
  const count = { label: 'Registros', value: String(model.rows.length) };
  switch (model.id) {
    case 'charges': return { label: 'Recebido / baixado', value: numeric(t.received), side: [{ label: 'Cobrado original', value: numeric(t.billed) }, { label: 'Saldo em aberto', value: numeric(t.balance), accent: true }] };
    case 'expenses': return { label: 'Pago', value: numeric(t.paid), side: [{ label: 'Valor lançado', value: numeric(t.amount) }, { label: 'Saldo em aberto', value: numeric(t.balance), accent: true }] };
    case 'works': return { label: 'Custo comprometido', value: numeric(t.committed), side: [{ label: 'Previsto + reserva', value: numeric(t.budget) }, { label: 'Pago a fornecedores', value: numeric(t.supplierPaid) }] };
    case 'cash': return { label: 'Entradas no recorte', value: numeric(t.incoming), side: [{ label: 'Saídas no recorte', value: numeric(t.outgoing) }, { label: 'Fechamento', value: numeric(model.rows.at(-1)?.running as number | undefined), accent: true }] };
    case 'statements': return { label: 'Resultado líquido do mês', value: numeric(t.monthlyResult), side: [{ label: 'Recebido', value: numeric(t.received) }, { label: 'Pago', value: numeric(t.paid) }] };
    default: return { label: 'Aluguel mensal contratado', value: numeric(t.rent), side: [count] };
  }
}

/** The approved Editorial essencial identity. Column grouping never discards source fields. */
export async function createReportPdf(model: ReportDocument, suppliedFonts?: ReportPdfFonts): Promise<Uint8Array> {
  const columns = LAYOUTS[model.id];
  const fields = new Set(columns.flatMap(column => column.fields));
  if (!columns.length || model.columns.some(column => !fields.has(column.key))) throw new Error('Este relatório precisa de um leiaute PDF compatível com todas as suas colunas.');
  const [{ PDFDocument, rgb }, { default: fontkit }, bytes] = await Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit'), suppliedFonts ?? loadFonts()]);
  const pdf = await PDFDocument.create(); pdf.registerFontkit(fontkit);
  const [body, emphasis, display] = await Promise.all([pdf.embedFont(bytes.body, { subset: true }), pdf.embedFont(bytes.emphasis, { subset: true }), pdf.embedFont(bytes.display, { subset: true })]);
  const fonts: Record<Kind, PDFFont> = { body, emphasis, display };
  pdf.setTitle(model.title); pdf.setAuthor('Locações & Recebíveis'); pdf.setCreationDate(new Date(model.generatedAt)); pdf.setLanguage('pt-BR');
  const ink = rgb(23 / 255, 51 / 255, 77 / 255), muted = rgb(88 / 255, 103 / 255, 119 / 255), blue = rgb(49 / 255, 87 / 255, 164 / 255), attention = rgb(150 / 255, 62 / 255, 80 / 255), divider = rgb(212 / 255, 220 / 255, 228 / 255);
  const landscape = model.id === 'statements';
  const width = landscape ? 841.89 : 595.28, height = landscape ? 595.28 : 841.89, margin = 40, content = width - 2 * margin, bottom = 54, leading = 10.5, rowPadding = 8;
  const weights = columns.reduce((sum, column) => sum + column.weight, 0), widths = columns.map(column => column.weight / weights * content);
  const ends = widths.map((_, index) => margin + widths.slice(0, index + 1).reduce((sum, value) => sum + value, 0));
  let page = pdf.addPage([width, height]), y = 0;
  const draw = (text: string, x: number, baseline: number, size = 9.1, font: Kind = 'body', color = ink, right = false) => {
    const measured = fonts[font].widthOfTextAtSize(text, size);
    page.drawText(text, { x: right ? x - measured : x, y: baseline, size, font: fonts[font], color });
  };
  const rule = (baseline: number, color = divider, thickness = .45) => page.drawLine({ start: { x: margin, y: baseline }, end: { x: width - margin, y: baseline }, thickness, color });
  function wrap(value: string, available: number, size: number, font: Kind = 'body'): string[] {
    const lines: string[] = [];
    for (const paragraph of value.replace(/\r/g, '').split('\n')) {
      let current = '';
      for (const character of paragraph) {
        if (current && fonts[font].widthOfTextAtSize(current + character, size) > available) {
          const lastSpace = current.lastIndexOf(' ');
          if (lastSpace > 0) { lines.push(current.slice(0, lastSpace)); current = current.slice(lastSpace + 1) + character; }
          else { lines.push(current); current = character; }
        } else current += character;
      }
      lines.push(current);
    }
    return lines;
  }
  const fit = (value: string, available: number, font: Kind, initial: number, minimum: number) => {
    let size = initial; while (size > minimum && fonts[font].widthOfTextAtSize(value, size) > available) size -= .25;
    return size;
  };
  const sourceValue = (row: ReportRow, key: string) => displayReportCell(row[key], model.columns.find(column => column.key === key) ?? { key, label: key });
  const date = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(model.generatedAt));
  function brand() {
    draw('L·R', margin, height - 55, 11, 'emphasis'); draw('Locações & Recebíveis', margin + 33, height - 54, 8.2);
    draw(`Emissão ${date}`, width - margin, height - 54, 7.7, 'body', muted, true);
  }
  function tableHeader() {
    const lines = columns.map((column, index) => wrap(column.label, widths[index] - (index ? 8 : 0), 8.1, 'emphasis'));
    const count = Math.max(...lines.map(cell => cell.length));
    lines.forEach((cell, index) => cell.forEach((text, line) => draw(text, index ? ends[index] : margin, y - line * leading, 8.1, 'emphasis', muted, index > 0)));
    y -= (count - 1) * leading + 12; rule(y, ink, .65); y -= 8;
  }
  function nextPage(table = true) {
    page = pdf.addPage([width, height]); brand();
    const title = HEADINGS[model.id][1] + (table ? ' · continuação' : ' · notas');
    draw(title, margin, height - 105, fit(title, content, 'display', 23, 18), 'display');
    for (const text of wrap(model.criteria[0]?.value ?? '', content, 8.2)) { draw(text, margin, height - 128, 8.2, 'body', muted); }
    y = height - 165;
    if (table) tableHeader();
  }
  brand();
  draw(HEADINGS[model.id][0], margin, height - 102, 9, 'body', muted);
  const title = HEADINGS[model.id][1]; draw(title, margin, height - 143, fit(title, content, 'display', 37, 27), 'display');
  const period = model.criteria[0]?.value ?? '';
  draw(period, margin, height - 167, fit(period, content, 'body', 10, 8), 'body', muted);
  rule(height - 189);
  draw(model.criteria[0]?.label ?? 'Período', margin, height - 212, 8.1, 'body', muted);
  draw(`Posição em ${date}`, width - margin, height - 212, 8.1, 'body', muted, true);
  y = height - 228;
  for (const line of wrap(model.criteria.slice(1).map(item => `${item.label}: ${item.value}`).join(' · '), content, 7.8)) { draw(line, margin, y, 7.8, 'body', muted); y -= leading; }
  const summary = reportSummary(model), labelY = y - 25, valueY = labelY - 30;
  draw(summary.label, margin, labelY, 8.3, 'body', muted);
  const mainSize = fit(summary.value, content * .53, 'display', 24, 17);
  draw(summary.value, margin, valueY, mainSize, 'display');
  for (const [index, item] of summary.side.entries()) {
    const baseline = labelY - 3 - index * 25;
    draw(item.label, margin + content * .57, baseline, 8.3, 'body', muted);
    draw(item.value, width - margin, baseline, fit(item.value, content * .25, 'emphasis', 9.2, 8), 'emphasis', 'accent' in item && item.accent ? blue : ink, true);
  }
  y = valueY - 23; rule(y); y -= 30;
  const sectionTitle = { contracts: 'Relação de contratos', charges: 'Relação de cobranças', expenses: 'Relação de despesas', works: 'Relação de obras', cash: 'Movimentações do período', statements: 'Demonstrativo' }[model.id];
  draw(sectionTitle, margin, y, 10, 'emphasis'); draw(`${model.rows.length} ${model.rows.length === 1 ? 'registro' : 'registros'}`, width - margin, y, 8, 'body', muted, true);
  y -= 22; tableHeader();

  function identity(row: ReportRow): Line[] {
    const result: Line[] = [];
    const add = (text: string, font: Kind = 'body', size = 8, isMuted = true, isAttention = false) => { for (const line of wrap(text, widths[0] - 8, size, font)) result.push({ text: line, font, size, muted: isMuted, attention: isAttention }); };
    if (model.id === 'statements') {
      add(sourceValue(row, 'property'), 'emphasis', 9.1, false);
      add(`Unidade: ${sourceValue(row, 'unit')}`);
      add(`Sócio: ${sourceValue(row, 'person')} · ${sourceValue(row, 'percentage')}`);
      add(sourceValue(row, 'status'), 'body', 7.3, true, /incompleta/i.test(String(row.status)));
      add(sourceValue(row, 'id'), 'body', 6.8);
      return result;
    }
    add(sourceValue(row, model.id === 'expenses' || model.id === 'cash' ? 'description' : model.id === 'works' ? 'title' : 'person'), 'emphasis', 9.1, false);
    if (model.id === 'expenses') add(`Fornecedor: ${sourceValue(row, 'person')}`);
    add(sourceValue(row, 'property'));
    if (model.id === 'works') add(`Responsável: ${sourceValue(row, 'person')}`);
    if (model.id === 'cash') add(sourceValue(row, 'reference'), 'body', 7.3);
    const details = model.id === 'contracts' ? ['id', 'units', 'status'] : model.id === 'charges' ? ['id', 'competence', 'status'] : model.id === 'expenses' ? ['id', 'category', 'status'] : model.id === 'cash' ? ['person', 'status'] : ['id', 'status'];
    add(details.map(key => sourceValue(row, key)).join(' · '), 'body', 7.3, true, /vencid/i.test(String(row.status)));
    return result;
  }
  function cellsFor(row: ReportRow): Line[][] {
    return columns.map((column, index) => {
      if (!index) return identity(row);
      if (column.moneyKey) {
        const text = sourceValue(row, column.moneyKey), font: Kind = ['balance', 'running'].includes(column.moneyKey) && typeof row[column.moneyKey] === 'number' && row[column.moneyKey] !== 0 ? 'emphasis' : 'body';
        const size = fit(text, widths[index] - 8, font, 9.1, 8);
        return wrap(text, widths[index] - 8, size, font).map(text => ({ text, size, font }));
      }
      const text = column.dateKey ? sourceValue(row, column.dateKey) : `${sourceValue(row, 'start')}\naté ${sourceValue(row, 'end')}`;
      return wrap(text, widths[index] - 6, 8).map(text => ({ text, size: 8, font: 'body' as const, muted: true }));
    });
  }
  for (const [index, row] of model.rows.entries()) {
    const cells = cellsFor(row), count = Math.max(...cells.map(cell => cell.length)), fullHeight = count * leading + rowPadding;
    const keepTotal = index === model.rows.length - 1 ? 36 : 0;
    if (y - fullHeight - keepTotal < bottom && fullHeight + keepTotal < height - 240) nextPage();
    let offset = 0;
    while (offset < count) {
      if (y - rowPadding - leading < bottom) nextPage();
      const take = Math.min(count - offset, Math.max(1, Math.floor((y - bottom - rowPadding) / leading)));
      cells.forEach((cell, cellIndex) => cell.slice(offset, offset + take).forEach((line, lineIndex) => draw(line.text, cellIndex ? ends[cellIndex] : margin, y - 11 - lineIndex * leading, line.size, line.font, line.attention ? attention : line.muted ? muted : ink, cellIndex > 0)));
      y -= take * leading + rowPadding; rule(y, divider, .3); offset += take;
      if (offset < count) nextPage();
    }
  }
  if (!model.rows.length) { draw('Nenhum registro neste recorte.', margin, y - 16, 9, 'body', muted); y -= 42; }
  if (y - 35 < bottom) nextPage();
  y -= 9; rule(y, ink, .7); y -= 18;
  draw(model.id === 'cash' ? 'Total / fechamento' : 'Total', margin, y, 9.3, 'emphasis');
  columns.forEach((column, index) => {
    if (!column.moneyKey) return;
    const value = column.moneyKey === 'running' ? model.rows.at(-1)?.running : model.totals[column.moneyKey];
    const text = numeric(value as number | null | undefined), size = fit(text, widths[index] - 8, 'emphasis', 9.1, 8);
    const lines = wrap(text, widths[index] - 8, size, 'emphasis');
    lines.forEach((line, n) => draw(line, ends[index], y - n * leading, size, 'emphasis', ink, true));
  });
  y -= 30;
  if (y < bottom + 35) nextPage(false);
  draw('Critérios de leitura', margin, y, 8.4, 'emphasis'); y -= 16;
  for (const note of model.notes) {
    const lines = wrap(note, content, 7.5);
    if (y - Math.min(lines.length, 2) * leading < bottom) { nextPage(false); draw('Critérios de leitura', margin, y, 8.4, 'emphasis'); y -= 16; }
    for (const line of lines) { if (y < bottom) nextPage(false); draw(line, margin, y, 7.5, 'body', muted); y -= leading; }
    y -= 6;
  }
  const pages = pdf.getPages();
  for (const [index, target] of pages.entries()) {
    page = target; rule(49);
    draw('Locações & Recebíveis', margin, 32, 7.2, 'body', muted);
    draw(model.title, margin + 180, 32, fit(model.title, content - 245, 'body', 7.2, 6.8), 'body', muted);
    draw(`${index + 1} / ${pages.length}`, width - margin, 32, 7.2, 'body', muted, true);
  }
  return pdf.save();
}
