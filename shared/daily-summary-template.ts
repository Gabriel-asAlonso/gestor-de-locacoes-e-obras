export interface SummaryLine {
  titulo: string;
  locatario: string;
  imovel: string;
  unidade: string;
  codigo: string;
  vencimento: string;
  valor: string;
  saldo: string;
  meio: string;
}

export interface SummarySection { titulo: string; linhas: SummaryLine[]; total: string }
export interface ReceiptLine { codigo: string; locatario: string; imovel: string; valor: string; estorno: boolean }
export interface ContractLine { codigo: string; locatario: string; imovel: string; termino: string; diasRestantes: number }
export interface DailySummaryTemplateData {
  nome: string;
  data: string;
  urlSistema: string;
  indicadores: Array<{ titulo: string; valor: string }>;
  secoes: SummarySection[];
  contasPagar?: SummarySection[];
  contratosVencendo?: ContractLine[];
  novasCobrancas: SummaryLine[];
  recebimentos: ReceiptLine[];
  totalRecebidoOntem: string;
  totalEstornadoOntem: string;
}

const colors = { navy: '#17334d', blue: '#3157a4', ink: '#192f46', muted: '#4c6177', line: '#dce5ee', canvas: '#eef2f6', white: '#ffffff', attention: '#963e50', light: '#f5f8fc' };
const esc = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
const copy = `font-family:Arial,Helvetica,sans-serif;color:${colors.ink};`;

export function renderDailySummaryHtml(data: DailySummaryTemplateData) {
  const url = /^https?:\/\//i.test(data.urlSistema) ? data.urlSistema : '';
  const payables = data.contasPagar ?? [];
  const contractsDue = data.contratosVencendo ?? [];
  const row = (line: SummaryLine) => `<tr><td class="entry-copy" style="padding:16px 12px 16px 0;border-bottom:1px solid ${colors.line};vertical-align:top;${copy}font-size:13px;line-height:1.6;word-break:break-word"><strong>${esc(line.locatario)}</strong><br><span style="color:${colors.muted}">${esc(line.imovel)}${line.unidade ? ` · ${esc(line.unidade)}` : ''}</span><br><span style="font-size:12px;color:${colors.muted}">${esc(line.titulo)} · ${esc(line.codigo)}</span></td><td class="entry-value" width="145" align="right" style="padding:16px 0;border-bottom:1px solid ${colors.line};vertical-align:top;${copy}font-size:14px;line-height:1.6"><strong style="white-space:nowrap">${esc(line.saldo)}</strong><br><span style="font-size:12px;color:${colors.muted};white-space:nowrap">Vencimento: ${esc(line.vencimento)}</span><br><span style="font-size:11px;color:${colors.muted}">${esc(line.meio)}</span></td></tr>`;
  const block = (title: string, count: number, total: string, rows: SummaryLine[], overdue = false) => {
    return `<tr><td class="body-pad" style="padding:28px 32px 0"><table ${table}><tr><td style="${copy}font-size:17px;font-weight:bold;line-height:1.4">${esc(title)}</td><td width="105" align="right" style="font-size:12px;color:${overdue ? colors.attention : colors.blue};font-weight:bold">${count} ${count === 1 ? 'item' : 'itens'}</td></tr><tr><td colspan="2" style="padding:6px 0 12px;border-bottom:2px solid ${overdue ? colors.attention : colors.navy};font-size:12px;color:${colors.muted}">Saldo em aberto <strong style="color:${colors.ink}">${esc(total)}</strong></td></tr>${rows.map(row).join('')}</table></td></tr>`;
  };
  const countDue = data.secoes.filter(s => !s.titulo.startsWith('Vencidas')).reduce((n, s) => n + s.linhas.length, 0);
  const payableDueCount = payables.filter(s => !s.titulo.startsWith('Vencidas')).reduce((n, s) => n + s.linhas.length, 0);
  const countOverdue = data.secoes.filter(s => s.titulo.startsWith('Vencidas')).reduce((n, s) => n + s.linhas.length, 0);
  const payableOverdueCount = payables.filter(s => s.titulo.includes('Vencidas')).reduce((n, s) => n + s.linhas.length, 0);
  const payableBlocks = payables.map(section => block(section.titulo, section.linhas.length, section.total, section.linhas, section.titulo.includes('Vencidas'))).join('');
  const contracts = contractsDue.length ? `<tr><td class="body-pad" style="padding:28px 32px 0"><table ${table}><tr><td colspan="2" style="${copy}font-size:17px;font-weight:bold;line-height:1.4;padding-bottom:10px">Vencimento de contratos</td></tr>${contractsDue.map(contract => `<tr><td style="padding:14px 0;border-bottom:1px solid ${colors.line};font-size:13px;line-height:1.6"><strong>${esc(contract.locatario)}</strong><br><span style="color:${colors.muted}">${esc(contract.imovel)} · ${esc(contract.codigo)}</span></td><td width="145" align="right" style="padding:14px 0;border-bottom:1px solid ${colors.line};font-size:12px;line-height:1.6;color:${contract.diasRestantes < 0 ? colors.attention : colors.muted}"><strong>${contract.diasRestantes < 0 ? `Prazo ultrapassado há ${Math.abs(contract.diasRestantes)} dias` : contract.diasRestantes === 0 ? 'Vence hoje' : `Vence em ${contract.diasRestantes} dias`}</strong><br>${esc(contract.termino)}</td></tr>`).join('')}</table></td></tr>` : '';
  const metrics = data.indicadores.map((item, index) => `<td class="metric" width="50%" valign="top" style="padding:16px 18px;background:${index < 2 ? colors.light : colors.white};border:1px solid ${colors.line};${copy}"><span style="display:block;font-size:12px;line-height:1.5;color:${colors.muted}">${esc(item.titulo)}</span><strong class="metric-value" style="display:block;margin-top:7px;font-size:${index < 2 ? '27' : '20'}px;line-height:1.2;letter-spacing:-.5px;color:${item.titulo.toLowerCase().includes('vencid') ? colors.attention : colors.navy};white-space:nowrap">${esc(item.valor)}</strong></td>`);
  const metricRows = Array.from({ length: Math.ceil(metrics.length / 2) }, (_, index) => `<tr>${metrics.slice(index * 2, index * 2 + 2).join('')}${metrics.slice(index * 2, index * 2 + 2).length === 1 ? '<td width="50%"></td>' : ''}</tr>`).join('');
  const receipts = data.recebimentos.length ? `<tr><td class="body-pad" style="padding:28px 32px 0"><h2 style="margin:0 0 8px;font-size:17px;color:${colors.navy}">Recebimentos e estornos de ontem</h2><p style="font-size:12px;line-height:1.6;color:${colors.muted}">Recebido: ${esc(data.totalRecebidoOntem)} · Estornado: ${esc(data.totalEstornadoOntem)}</p><table ${table}>${data.recebimentos.map(r => `<tr><td style="padding:14px 0;border-bottom:1px solid ${colors.line};font-size:13px;line-height:1.6"><strong>${esc(r.locatario)}</strong><br>${esc(r.imovel)} · ${esc(r.codigo)}</td><td align="right" style="padding:14px 0;border-bottom:1px solid ${colors.line};font-size:13px"><strong>${esc(r.valor)}</strong><br><span style="font-size:12px;color:${colors.muted}">${r.estorno ? 'Estorno' : 'Recebimento'}</span></td></tr>`).join('')}</table></td></tr>` : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Seu resumo financeiro</title><style>body{margin:0!important}table{border-spacing:0}a:focus-visible{outline:2px solid ${colors.blue};outline-offset:4px}@media screen and (max-width:480px){.outer-pad{padding:12px 8px!important}.body-pad{padding-left:20px!important;padding-right:20px!important}.masthead{padding:22px 20px!important}.headline{font-size:27px!important}.metric{padding:14px 12px!important}.metric-value{font-size:21px!important}.entry-copy,.entry-value{display:block!important;width:auto!important;text-align:left!important}.entry-copy{padding:15px 0 4px!important;border-bottom:0!important}.entry-value{padding:0 0 15px!important}.entry-value br{display:none}.entry-value span{margin-left:8px;display:inline-block;white-space:normal!important}.internal-label{display:none!important}}@media screen and (max-width:360px){.metric{display:block!important;width:auto!important}.metric-value{font-size:24px!important}}</style></head><body style="margin:0;padding:0;background:${colors.canvas};${copy}"><div style="display:none;font-size:1px;color:${colors.canvas};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden">${countDue + payableDueCount} itens a vencer e ${countOverdue + payableOverdueCount} vencidos. Confira seu resumo financeiro de ${esc(data.data)}.</div><table ${table}><tr><td class="outer-pad" align="center" style="padding:32px 16px"><!--[if mso]><table role="presentation" width="640" align="center"><tr><td><![endif]--><table ${table} style="border-collapse:collapse;max-width:640px;background:${colors.white};border:1px solid ${colors.line}"><tr><td class="masthead" bgcolor="${colors.navy}" style="padding:26px 32px;background:${colors.navy}"><table ${table}><tr><td width="45"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${colors.blue}" width="34" height="34" align="center" style="background:${colors.blue};color:${colors.white};font-size:12px;font-weight:bold;border-radius:6px">L·R</td></tr></table></td><td style="color:${colors.white};font-size:14px;font-weight:bold;letter-spacing:.3px">JCK / CHECKY<br><span style="font-size:10px;letter-spacing:1px;font-weight:normal;color:#c5d3e2">LOCAÇÕES &amp; RECEBÍVEIS</span></td><td class="internal-label" align="right" style="color:#c5d3e2;font-size:10px;letter-spacing:1px">RESUMO INTERNO</td></tr></table></td></tr><tr><td class="body-pad" style="padding:30px 32px 0"><p style="margin:0 0 10px;color:${colors.blue};font-size:11px;letter-spacing:1px;font-weight:bold">${esc(data.data)} · RESUMO DIÁRIO</p><h1 class="headline" style="margin:0 0 14px;color:${colors.navy};font-size:32px;font-weight:600;line-height:1.15;letter-spacing:-1px">Seu financeiro,<br>em uma leitura.</h1><p style="margin:0 0 24px;font-size:13px;line-height:1.7;color:${colors.muted}">Olá, ${esc(data.nome)}. Confira os vencimentos e as movimentações selecionados para o seu dia.</p><table ${table}>${metricRows}</table><p style="margin:14px 0 0;font-size:12px;line-height:1.6;color:${colors.muted}">${countDue + payableDueCount} ${countDue + payableDueCount === 1 ? 'item a vencer' : 'itens a vencer'} em até 7 dias &nbsp;·&nbsp; ${countOverdue + payableOverdueCount} ${countOverdue + payableOverdueCount === 1 ? 'item vencido' : 'itens vencidos'}</p></td></tr>${data.secoes.map(s => block(s.titulo, s.linhas.length, s.total, s.linhas, s.titulo.startsWith('Vencidas'))).join('')}${data.novasCobrancas.length ? block('Novas cobranças em aberto', data.novasCobrancas.length, data.indicadores.find(i=>i.titulo==='Novas cobranças em aberto')?.valor ?? 'Consulte no sistema', data.novasCobrancas) : ''}${payableBlocks}${contracts}${receipts}<tr><td class="body-pad" style="padding:32px"><table ${table}><tr><td style="border-top:1px solid ${colors.line};padding-top:24px"><p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:${colors.muted}">Consulte os detalhes e registre as atualizações na plataforma.</p>${url ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${colors.blue}" style="background:${colors.blue};border-radius:6px"><a href="${esc(url)}" target="_blank" style="display:inline-block;padding:14px 22px;color:${colors.white};font-size:13px;font-weight:bold;text-decoration:none;line-height:20px">Abrir JCK/Checky &rarr;</a></td></tr></table>` : ''}</td></tr></table></td></tr><tr><td class="body-pad" bgcolor="${colors.light}" style="padding:20px 32px;background:${colors.light};border-top:1px solid ${colors.line};font-size:11px;line-height:1.8;color:${colors.muted}"><strong style="color:${colors.navy}">Um lembrete para a sua rotina.</strong><br>Mensagem automática de uso interno. Os valores refletem os registros disponíveis na geração do resumo. Nenhum aviso é enviado ao locatário.<br><span style="font-size:10px">Gerencie os assuntos e o horário em Configurações → Notificações por e-mail.</span></td></tr></table><!--[if mso]></td></tr></table><![endif]--><p style="margin:20px 0 0;color:${colors.muted};font-size:10px;letter-spacing:.5px">JCK / CHECKY &nbsp;·&nbsp; GESTÃO DE LOCAÇÕES</p></td></tr></table></body></html>`;
}

export function renderDailySummary(data: DailySummaryTemplateData): { subject: string; text: string; html: string } {
  const subject = `JCK/Checky · Resumo financeiro de ${data.data}`;
  const lineText = (line: SummaryLine) => `${line.codigo} · ${line.titulo} · ${line.locatario} · ${line.imovel}${line.unidade ? ` · ${line.unidade}` : ''} · vencimento ${line.vencimento} · saldo ${line.saldo} · ${line.meio}`;
  const text = [
    `Resumo financeiro diário · ${data.data}`,
    `Olá, ${data.nome}.`,
    ...data.indicadores.map(item => `${item.titulo}: ${item.valor}`),
    ...data.secoes.flatMap(section => [section.titulo, `Saldo em aberto: ${section.total}`, ...section.linhas.map(lineText)]),
    ...((data.contasPagar ?? []).flatMap(section => [section.titulo, `Saldo a pagar: ${section.total}`, ...section.linhas.map(lineText)])),
    ...((data.contratosVencendo ?? []).map(contract => `Contrato ${contract.codigo} · ${contract.locatario} · ${contract.imovel} · término previsto ${contract.termino} · ${contract.diasRestantes < 0 ? `prazo ultrapassado há ${Math.abs(contract.diasRestantes)} dias` : `vence em ${contract.diasRestantes} dias`}`)),
    ...(data.novasCobrancas.length ? ['Novas cobranças em aberto', ...data.novasCobrancas.map(lineText)] : []),
    ...(data.recebimentos.length ? ['Recebimentos e estornos de ontem', `Recebido: ${data.totalRecebidoOntem} · Estornado: ${data.totalEstornadoOntem}`, ...data.recebimentos.map(line => `${line.codigo} · ${line.locatario} · ${line.imovel} · ${line.estorno ? 'Estorno' : 'Recebimento'} · ${line.valor}`)] : []),
    /^https?:\/\//i.test(data.urlSistema) ? `Acessar o sistema: ${data.urlSistema}` : '',
    'Mensagem automática de uso interno. Nenhum aviso é enviado ao locatário.',
  ].filter(Boolean).join('\n');
  return { subject, text, html: renderDailySummaryHtml(data) };
}
