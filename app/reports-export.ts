import type { ReportDocument } from './reports-model';
export { createReportPdf } from './reports-pdf';
export { createReportExcel } from './reports-excel';

export function downloadReport(bytes: Uint8Array, model: ReportDocument, format: 'PDF' | 'Excel') {
  const filename = `relatorio-${model.id}-${model.generatedAt.slice(0, 10)}.${format === 'PDF' ? 'pdf' : 'xlsx'}`;
  const blob = new Blob([new Uint8Array(bytes).buffer], { type: format === 'PDF' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return filename;
}
