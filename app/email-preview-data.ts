import type { DailySummaryTemplateData, SummaryLine } from '../shared/daily-summary-template';
import type { EmailPreferences } from '../shared/email-preferences';

/** Independent illustrative values: never loads business records into a settings preview. */
export function emailPreviewData(content: EmailPreferences['content'], timezone: string, nome: string): DailySummaryTemplateData {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const date = (offset: number) => { const value = new Date(`${today}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + offset); return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(value); };
  const line = (code: string, client: string, value: string, offset: number): SummaryLine => ({ codigo: code, titulo: 'Aluguel mensal', locatario: client, imovel: 'Edifício Exemplo', unidade: 'Sala 101', vencimento: date(offset), valor: value, saldo: value, meio: 'boleto' });
  return {
    nome, data: date(0), urlSistema: '',
    indicadores: [
      ...(content.dueSoon ? [{ titulo: 'Saldo vencendo em até 7 dias', valor: 'R$ 3.000,00' }] : []),
      ...(content.overdue ? [{ titulo: 'Saldo vencido', valor: 'R$ 2.400,00' }] : []),
      ...(content.payables && content.dueSoon ? [{ titulo: 'Contas a pagar em até 7 dias', valor: 'R$ 850,00' }] : []),
      ...(content.payables && content.overdue ? [{ titulo: 'Contas a pagar vencidas', valor: 'R$ 320,00' }] : []),
      ...(content.newCharges ? [{ titulo: 'Novas cobranças em aberto', valor: 'R$ 1.800,00' }] : []),
      ...(content.receipts ? [{ titulo: 'Recebido líquido ontem', valor: 'R$ 1.900,00' }] : []),
    ],
    secoes: [
      ...(content.dueSoon ? [{ titulo: 'Vencem hoje', total: 'R$ 1.200,00', linhas: [line('EXEMPLO-001', 'Cliente Exemplo A', 'R$ 1.200,00', 0)] }, { titulo: 'Vencem nos próximos 1 a 3 dias', total: 'R$ 1.800,00', linhas: [line('EXEMPLO-002', 'Cliente Exemplo B', 'R$ 1.800,00', 2)] }] : []),
      ...(content.overdue ? [{ titulo: 'Vencidas há 1 a 7 dias', total: 'R$ 2.400,00', linhas: [line('EXEMPLO-003', 'Cliente Exemplo C', 'R$ 2.400,00', -4)] }] : []),
    ],
    contasPagar: content.payables ? [
      ...(content.dueSoon ? [{ titulo: 'Vencem nos próximos 1 a 3 dias', total: 'R$ 850,00', linhas: [{ ...line('PAG-EXEMPLO-001', 'Fornecedor Exemplo', 'R$ 850,00', 2), titulo: 'Manutenção preventiva', imovel: 'Conta a pagar', unidade: '' }] }] : []),
      ...(content.overdue ? [{ titulo: 'Vencidas há 1 a 7 dias', total: 'R$ 320,00', linhas: [{ ...line('PAG-EXEMPLO-002', 'Fornecedor Exemplo B', 'R$ 320,00', -3), titulo: 'Conta de energia', imovel: 'Conta a pagar', unidade: '' }] }] : []),
    ] : [],
    contratosVencendo: content.contractExpirations ? [
      { codigo: 'CTR-EXEMPLO-021', locatario: 'Cliente Exemplo G', imovel: 'Edifício Exemplo', termino: date(12), diasRestantes: 12 },
      { codigo: 'CTR-EXEMPLO-009', locatario: 'Cliente Exemplo H', imovel: 'Centro Exemplo', termino: date(-5), diasRestantes: -5 },
    ] : [],
    novasCobrancas: content.newCharges ? [line('EXEMPLO-004', 'Cliente Exemplo D', 'R$ 1.800,00', 12)] : [],
    recebimentos: content.receipts ? [{ codigo: 'REC-EXEMPLO-001', locatario: 'Cliente Exemplo E', imovel: 'Edifício Exemplo', valor: 'R$ 2.000,00', estorno: false }, { codigo: 'REC-EXEMPLO-002', locatario: 'Cliente Exemplo F', imovel: 'Edifício Exemplo', valor: 'R$ 100,00', estorno: true }] : [],
    totalRecebidoOntem: content.receipts ? 'R$ 2.000,00' : 'R$ 0,00', totalEstornadoOntem: content.receipts ? 'R$ 100,00' : 'R$ 0,00',
  };
}
