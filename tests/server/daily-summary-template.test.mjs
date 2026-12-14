import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDailySummary } from '../../server/email/daily-summary.template.ts';

const rows = (prefix, count) => Array.from({ length: count }, (_, i) => ({ codigo: `${prefix}-${i + 1}`, titulo: 'Aluguel', locatario: `Cliente ${prefix} ${i + 1}`, imovel: 'Edifício', unidade: 'Sala 1', vencimento: '27/11/2026', valor: 'R$ 100,00', saldo: 'R$ 100,00', meio: 'boleto' }));
const data = {
  nome: 'Augusto', data: '27/11/2026', urlSistema: 'https://example.com', indicadores: [{ titulo: 'Saldo vencido', valor: 'R$ 4.000,00' }],
  secoes: [{ titulo: 'Vencidas há 1 a 7 dias', total: 'R$ 4.000,00', linhas: rows('VENCIDO', 40) }],
  novasCobrancas: rows('NOVA', 6), recebimentos: rows('REC', 7).map(row => ({ codigo: row.codigo, locatario: row.locatario, imovel: row.imovel, valor: row.valor, estorno: row.codigo === 'REC-7' })),
  totalRecebidoOntem: 'R$ 600,00', totalEstornadoOntem: 'R$ 100,00',
};
test('modelo aprovado inclui todos os vencimentos, novas cobranças e movimentos em HTML e texto', () => {
  const message = renderDailySummary(data);
  for (const row of [...data.secoes[0].linhas, ...data.novasCobrancas, ...data.recebimentos]) {
    assert.ok(message.html.includes(row.codigo), `HTML deve conter ${row.codigo}`);
    assert.ok(message.text.includes(row.codigo), `Texto deve conter ${row.codigo}`);
  }
  assert.ok(!message.html.includes('Mostrando 3'));
  assert.ok(message.html.includes('JCK / CHECKY'));
  assert.ok(message.html.includes('Vencimento:'));
  assert.ok(message.text.includes('Estorno'));
});
test('o modelo escapa conteúdo e recusa links fora de HTTP/HTTPS', () => {
  const message = renderDailySummary({ ...data, nome: '<img src=x onerror=alert(1)>', urlSistema: 'javascript:alert(1)' });
  assert.ok(!message.html.includes('<img src=x'));
  assert.ok(message.html.includes('&lt;img'));
  assert.ok(!message.html.includes('javascript:'));
  assert.ok(!message.text.includes('javascript:'));
});
