import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { ADMIN, bearer, get, loginAs, patch, post, prepare } from './setup.mjs';
import { resetConfigCache } from '../../server/config/env.ts';

const { app } = await prepare();

test('chat recebe a planilha existente e atualiza locatários só depois da confirmação', async t => {
  const auth = bearer(await loginAs(app, ADMIN));
  const otherSession = bearer(await loginAs(app, ADMIN));
  const base = { tipoPessoa: 'PF', email: 'contato@exemplo.test', enderecoCobranca: 'Rua das Flores, 1' };
  const saved = await post(app, '/api/locatarios', { ...base, nome: 'Primeiro locatário', documento: '012.345.678-00' }, auth);
  const changedLater = await post(app, '/api/locatarios', { ...base, nome: 'Segundo locatário', documento: '456.789.012-00' }, auth);
  const same = await post(app, '/api/locatarios', { ...base, nome: 'Terceiro locatário', documento: '789.012.345-00' }, auth);
  assert.equal(saved.status, 201);
  assert.equal(changedLater.status, 201);
  assert.equal(same.status, 201);
  for (let index = 0; index < 198; index++) {
    const response = await post(app, '/api/locatarios', {
      tipoPessoa: 'PF', nome: `A registro de apoio ${String(index).padStart(3, '0')}`,
      documento: String(10000000000 + index),
    }, auth);
    assert.equal(response.status, 201);
  }
  const beyondFirstPage = await post(app, '/api/locatarios', {
    tipoPessoa: 'PF', nome: 'ZZZ locatário após página 1', documento: '19999999999',
  }, auth);
  assert.equal(beyondFirstPage.status, 201);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Locatários');
  const end = 'Rua A & B, 77';
  sheet.addRows([
    ['CPF ou CNPJ', 'Nome completo', 'Novo endereço de cobrança', 'E-mail'],
    ['01234567800', 'Primeiro locatário atualizado', end, null],
    ['45678901200', 'Segundo locatário', end, null],
    ['78901234500', 'Terceiro locatário', base.enderecoCobranca, null],
    ['19999999999', 'ZZZ locatário após página 1', end, null],
    ['99999999999', 'Cadastro inexistente', end, null],
  ]);
  sheet.getRow(950).height = 28;
  sheet.getCell('C950').numFmt = '@';
  const zip = await JSZip.loadAsync(await workbook.xlsx.writeBuffer());
  for (const path of ['xl/workbook.xml', 'xl/sharedStrings.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) {
    const part = zip.file(path);
    if (!part) continue;
    const xml = await part.async('string');
    zip.file(path, xml.replace(/<(\/?)([A-Za-z][\w.]*)(?=[\s/>])/g, '<$1x:$2').replace('xmlns=', 'xmlns:x='));
  }
  const rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  zip.file('xl/_rels/workbook.xml.rels', rels.replace('Target="worksheets/', 'Target="/xl/worksheets/'));
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(new ExcelJS.Workbook().xlsx.load(bytes));

  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-tenant-update';
  resetConfigCache();
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    resetConfigCache();
  });
  const context = 'preciso atualizar os locatarios com base nas informações dessa planilha';
  const modelText = value => new Response(JSON.stringify({
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
  }));
  let proposeCreation = false;
  let chatTurns = 0;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body);
    if (request.text?.format?.type !== 'json_object') {
      if (chatTurns++ % 2 === 0) {
        const agentContext = JSON.parse(request.input[1].content);
        assert.ok(agentContext.atualizacoes_com_planilha.includes('locatarios'));
        assert.ok(request.tools.some(tool => tool.name === 'anexar_planilha_para_atualizar'));
        return new Response(JSON.stringify({ output: [{
          type: 'function_call', name: 'anexar_planilha_para_atualizar', arguments: JSON.stringify({ recurso: 'locatarios' }), call_id: 'call_upload',
        }] }));
      }
      const action = JSON.parse(request.input.at(-1).output);
      assert.deepEqual(action.spreadsheetUpdate, { resource: 'locatarios' });
      return modelText({ answer: 'Anexe a planilha existente para eu conferir os locatários e preparar as alterações.', destination: 'Locatários', offerHumanHelp: false });
    }
    const input = JSON.parse(request.input[1].content);
    assert.equal(input.pedido, context);
    assert.deepEqual(input.cadastros.map(({ resource, mode }) => [resource, mode]), [['locatarios', 'update']]);
    assert.ok(!init.body.includes('01234567800'));
    return modelText(proposeCreation
      ? { resource: 'locatarios', mode: 'create', sheet: 1, header: 1, fields: { tipoPessoa: 1, nome: 2, documento: 3 } }
      : { resource: 'locatarios', mode: 'update', sheet: 1, header: 1,
          identityPairs: [{ field: 'documento', column: 'CPF ou CNPJ', role: 'primary' }, { field: 'nome', column: 'Nome completo', role: 'secondary' }],
          fields: { nome: 'Nome completo', enderecoCobranca: 'Novo endereço de cobrança', email: 'E-mail' } });
  });
  const chat = await post(app, '/api/assistant/chat', { question: context, screen: 'Locatários' }, auth);
  assert.equal(chat.status, 200);
  assert.deepEqual(chat.body.spreadsheetUpdate, { resource: 'locatarios' });
  assert.equal(chat.body.registrationTemplate, undefined);
  assert.match(chat.body.answer, /Anexe a planilha/);

  function upload(file) {
    const body = new FormData();
    body.append('arquivo', file);
    body.append('contexto', context);
    body.append('destino', chat.body.spreadsheetUpdate.resource);
    body.append('acao', 'update');
    return app.request('/api/assistant/imports/auto-preview', { method: 'POST', headers: auth, body });
  }
  const response = await upload(new File([bytes], 'alteracoes.xlsx'));
  const payload = await response.json();
  assert.equal(response.status, 200, JSON.stringify(payload));
  const { preview } = payload;
  assert.equal(preview.mode, 'update');
  assert.equal(preview.rowCount, 5);
  assert.equal(preview.validCount, 3);
  assert.equal(preview.unchanged, 1);
  assert.deepEqual(preview.rows[0].values, [saved.body.codigo, saved.body.nome + ' → Primeiro locatário atualizado', base.enderecoCobranca + ' → ' + end]);
  assert.equal(preview.errors.length, 1);
  assert.equal(preview.errors[0].line, 6);
  assert.ok(preview.token);
  const firstPath = '/api/locatarios/' + saved.body.id;
  const secondPath = '/api/locatarios/' + changedLater.body.id;
  assert.equal((await get(app, firstPath, auth)).body.enderecoCobranca, base.enderecoCobranca);
  const confirmPath = '/api/assistant/templates/locatarios/confirm';
  const confirmation = { token: preview.token };
  assert.equal((await post(app, confirmPath, confirmation, otherSession)).status, 403);
  assert.equal((await patch(app, secondPath, { enderecoCobranca: 'Editado depois da análise' }, auth)).status, 200);
  const result = await post(app, confirmPath, confirmation, auth);
  assert.equal(result.status, 200);
  assert.equal(result.body.updated, 2);
  assert.equal(result.body.created, 0);
  assert.equal(result.body.failed, 2);
  assert.ok(result.body.errors.some(error => /alterado desde a prévia/.test(error.message)));
  assert.ok(result.body.errors.some(error => /Não encontrei/.test(error.message)));
  assert.deepEqual((await post(app, confirmPath, confirmation, auth)).body, result.body);
  const updated = (await get(app, firstPath, auth)).body;
  assert.equal(updated.enderecoCobranca, end);
  assert.equal(updated.nome, 'Primeiro locatário atualizado');
  assert.equal(updated.email, base.email);
  assert.equal(updated.tipoPessoa, 'PF');
  assert.equal((await get(app, secondPath, auth)).body.enderecoCobranca, 'Editado depois da análise');
  assert.equal((await get(app, '/api/locatarios/' + beyondFirstPage.body.id, auth)).body.enderecoCobranca, end);

  const template = await app.request('/api/assistant/templates/locatarios', { headers: auth });
  const recognized = new ExcelJS.Workbook();
  await recognized.xlsx.load(await template.arrayBuffer());
  recognized.worksheets[0].addRow(['PF', 'Registro que seria criado', '999.999.999-99']);
  proposeCreation = true;
  const rejected = await upload(new File([await recognized.xlsx.writeBuffer()], 'modelo-cadastro.xlsx'));
  assert.equal(rejected.status, 400);
  assert.match((await rejected.json()).error.message, /relacionar com segurança/);
  assert.equal((await get(app, '/api/locatarios/' + beyondFirstPage.body.id, auth)).body.enderecoCobranca, end);
});
