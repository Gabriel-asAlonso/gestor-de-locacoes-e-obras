import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { ADMIN, bearer, get, loginAs, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';

const { app } = await prepare();

test('o anexo reconhece locatários e conta somente linhas preenchidas', async () => {
  const auth = bearer(await loginAs(app, ADMIN));
  const response = await app.request('/api/assistant/templates/locatarios', { headers: auth });
  assert.equal(response.status, 200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  const sheet = workbook.getWorksheet('Locatarios');
  assert.ok(sheet);
  sheet.name = 'Locatários';
  sheet.getRow(1000).height = 22;
  sheet.getCell('A1000').numFmt = '@';
  sheet.getCell('A2').value = 'PF';
  sheet.getCell('B2').value = 'Locatário Teste A';
  sheet.getCell('C2').value = '000.000.000-01';
  sheet.getCell('A100').value = 'PJ';
  sheet.getCell('B100').value = 'Locatário Teste B';
  sheet.getCell('C100').value = '00.000.000/0001-02';

  async function upload(book) {
    const body = new FormData();
    body.append('arquivo', new File([await book.xlsx.writeBuffer()], 'modelo-locatarios-preenchido.xlsx'));
    const preview = await app.request('/api/assistant/imports/auto-preview', { method: 'POST', headers: auth, body });
    return { status: preview.status, body: await preview.json() };
  }
  const saved = new ExcelJS.Workbook();
  await saved.xlsx.load(await workbook.xlsx.writeBuffer());
  assert.equal(saved.worksheets[0].rowCount, 1000);
  const preview = await upload(saved);
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  assert.equal(preview.body.kind, 'registration');
  assert.equal(preview.body.preview.resource, 'locatarios');
  assert.deepEqual(preview.body.preview.rows.map(row => row.line), [2, 100]);
  assert.deepEqual(preview.body.preview.errors, []);
  assert.ok(preview.body.preview.token);
  assert.equal((await get(app, '/api/locatarios', auth)).body.data.length, 0);

  for (let index = 3; index <= 106; index++) {
    if (index === 100) continue;
    sheet.getCell('B' + index).value = 'Locatário teste ' + index;
    sheet.getCell('C' + index).value = String(index);
  }
  const bulk = await upload(workbook);
  assert.equal(bulk.status, 200);
  assert.equal(bulk.body.preview.rowCount, 105);
  assert.equal(bulk.body.preview.validCount, 105);
  assert.equal(bulk.body.preview.rows.length, 30);
  const token = bulk.body.preview.token;
  const path = '/api/assistant/templates/locatarios/confirm';
  const send = async () => {
    const response = await app.request(path, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  let progress = await send();
  assert.equal(progress.done, false);
  assert.ok(progress.processed <= 100);
  while (!progress.done) progress = await send();
  assert.equal(progress.created, 105);
  assert.equal(progress.failed, 0);
  assert.deepEqual(await send(), progress);
  assert.equal((await get(app, '/api/locatarios', auth)).body.data.length, 105);
});

test('a IA identifica um formato desconhecido e o importador lê as 20 mil linhas de dados', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-spreadsheet-inference';
  resetConfigCache();
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    resetConfigCache();
  });
  let upstreamCalls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    upstreamCalls++;
    const request = JSON.parse(init.body);
    const sent = JSON.parse(request.input[1].content);
    assert.deepEqual(sent.abas[0].columns.map(field => field.header), ['Nome completo do inquilino', 'CPF ou CNPJ', 'Pessoa']);
    assert.ok(!init.body.includes('Registro de teste'));
    assert.ok(!init.body.includes('20000020'));
    const mapping = { resource: 'locatarios', sheet: 1, header: 2, fields: { nome: 1, documento: 2, tipoPessoa: 3 } };
    return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(mapping) }] }] }));
  });
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Cadastro por imóvel');
  sheet.addRow(['Relação de novos inquilinos']);
  sheet.addRow(['Nome completo do inquilino', 'CPF ou CNPJ', 'Pessoa']);
  for (let index = 1; index <= 20_000; index++) {
    sheet.getRow(2 + index * 2).values = ['Registro de teste ' + index, String(20000000 + index), 'PF'];
  }
  sheet.getCell('B90000').numFmt = '@';
  sheet.getRow(90000).height = 22;
  const body = new FormData();
  body.append('arquivo', new File([await workbook.xlsx.writeBuffer()], 'lista-novos-inquilinos.xlsx'));
  const response = await app.request('/api/assistant/imports/auto-preview', { method: 'POST', headers: auth, body });
  const payload = await response.json();
  assert.equal(response.status, 200, JSON.stringify(payload));
  assert.equal(upstreamCalls, 1);
  assert.equal(payload.preview.rowCount, 20_000);
  assert.equal(payload.preview.validCount, 20_000);
  assert.equal(payload.preview.errors.length, 0);
  assert.ok(payload.preview.token);
  assert.equal((await get(app, '/api/locatarios', auth)).body.data.length, 105);
});
