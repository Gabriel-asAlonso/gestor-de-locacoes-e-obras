import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, ADMIN, bearer, loginAs, get } from './setup.mjs';
import { DEFAULT_EMAIL_PREFERENCES, emailScheduleAt, emailDayWindow } from '../../shared/email-preferences.ts';
import { createUser } from '../../server/users/users.service.ts';
import { buildRecipientData } from '../../server/email/daily-summary.service.ts';
import { withRead } from '../../server/database/connection.ts';
import { auditoria_eventos } from '../../db/schema.ts';
import { eq } from 'drizzle-orm';

const { app } = await prepare();
const token = await loginAs(app, ADMIN);
const put = async (body, access = token) => {
  const response = await app.request('/api/email/preferences', { method: 'PUT', headers: { ...bearer(access), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
};

test('preferências exigem sessão e preservam escolha no banco por usuário', async () => {
  assert.equal((await get(app, '/api/email/preferences')).status, 401);
  assert.deepEqual((await get(app, '/api/email/preferences', bearer(token))).body, { ...DEFAULT_EMAIL_PREFERENCES, destinatarioEmail: ADMIN.email });
  const selected = { time: '09:35', timezone: 'America/Manaus', content: { dueSoon: false, overdue: true, newCharges: false, receipts: true, payables: true, contractExpirations: true } };
  assert.equal((await put(selected)).status, 200);
  assert.deepEqual((await get(app, '/api/email/preferences', bearer(token))).body, { ...selected, destinatarioEmail: ADMIN.email });
  assert.equal((await put({ ...selected, time: '10:15' })).status, 200);
  assert.equal((await get(app, '/api/email/preferences', bearer(token))).body.time, '10:15');
  const audits = await withRead(db => db.select().from(auditoria_eventos).where(eq(auditoria_eventos.entidade, 'email_preferencias')));
  assert.equal(audits.length, 2);
  assert.ok(audits[1].depois.preferencias);
  await createUser({ nome: 'Leitor', email: 'leitor-email@teste.com', senha: 'senha-email-1234', papelCodigo: 'usuario', status: 'ativo' }, { system: 'test:email' });
  const reader = await loginAs(app, { email: 'leitor-email@teste.com', senha: 'senha-email-1234' });
  assert.equal((await get(app, '/api/email/preferences', bearer(reader))).status, 403);
});

test('assuntos desativados e permissões removem conteúdo e indicadores do e-mail', () => {
  const charge = { createdAt: '2026-11-26T16:00:00Z', locatarioNome: 'Cliente', imovelNome: 'Imóvel', unidades: [], codigo: 'COB-1', formaPagamentoPrevista: 'boleto', competencia: '2026-11', saldoOperacional: '30.00', total: '30.00', itens: [{ nome: 'Aluguel', vencimento: '2026-11-28', valor: '10.00', saldo: '10.00' }, { nome: 'Taxa', vencimento: '2026-11-20', valor: '20.00', saldo: '20.00' }] };
  const receipts = [{ codigo: 'REC-1', locatario: 'Cliente', imovel: 'Imóvel', valorRecebido: '50', valor: '50', estornoDeId: null }];
  const make = (content, permissions = ['cobrancas:ler', 'recebimentos:ler']) => buildRecipientData('Nome', new Set(permissions), [charge], receipts, '2026-11-27', '2026-11-26', '', { ...DEFAULT_EMAIL_PREFERENCES, content });
  const all = make(DEFAULT_EMAIL_PREFERENCES.content);
  assert.equal(all.secoes.length, 2); assert.equal(all.novasCobrancas.length, 1); assert.equal(all.recebimentos.length, 1);
  const overdue = make({ dueSoon: false, overdue: true, newCharges: false, receipts: false });
  assert.equal(overdue.secoes.length, 1); assert.ok(overdue.secoes[0].titulo.startsWith('Vencidas'));
  assert.equal(overdue.indicadores.length, 1); assert.equal(overdue.novasCobrancas.length, 0); assert.equal(overdue.recebimentos.length, 0);
  assert.equal(make({ dueSoon: false, overdue: false, newCharges: false, receipts: false }), null);
  assert.equal(make(DEFAULT_EMAIL_PREFERENCES.content, []), null);
});

test('validação recusa horários, fusos e campos de destinatário inválidos; permite pausar todos os assuntos', async () => {
  for (const value of [{ time: '24:00' }, { time: '8:00' }, { timezone: 'UTC' }, { usuarioId: 'outro' }, { email: 'locatario@teste.com' }, { content: { dueSoon: 'sim' } }]) {
    assert.equal((await put({ ...DEFAULT_EMAIL_PREFERENCES, ...value })).status, 400);
  }
  const paused = { ...DEFAULT_EMAIL_PREFERENCES, content: { dueSoon: false, overdue: false, newCharges: false, receipts: false } };
  assert.equal((await put(paused)).status, 200);
});

test('agendamento usa dia e hora locais, inclusive na virada de data', () => {
  const pref = { ...DEFAULT_EMAIL_PREFERENCES, time: '08:00' };
  assert.equal(emailScheduleAt(pref, new Date('2026-11-27T10:59:59Z')).due, false);
  assert.equal(emailScheduleAt(pref, new Date('2026-11-27T11:00:00Z')).due, true);
  assert.equal(emailScheduleAt({ ...pref, timezone: 'America/Manaus' }, new Date('2026-11-27T11:00:00Z')).due, false);
  assert.equal(emailScheduleAt({ ...pref, timezone: 'America/Rio_Branco' }, new Date('2026-11-28T02:00:00Z')).day, '2026-11-27');
  assert.deepEqual(emailDayWindow('2026-11-27', 'America/Manaus'), { start: '2026-11-27T04:00:00.000Z', end: '2026-11-28T04:00:00.000Z' });
});
