import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { resetConfigCache } from '../../server/config/env.ts';
import { answerAssistant } from '../../server/assistant/assistant.service.ts';

const originalApiKey = process.env.OPENAI_API_KEY;
const originalModel = process.env.OPENAI_MODEL;
const originalJwtSecret = process.env.JWT_SECRET;
const originalJwtRefreshSecret = process.env.JWT_REFRESH_SECRET;
const originalFetch = globalThis.fetch;

const contractQuestion = { question: 'Como cadastro um contrato?', screen: 'Contratos', history: [] };
const contractPermissions = ['contratos:ler'];

function mockResponse(payload) {
  return new Response(JSON.stringify({
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(payload) }] }],
    usage: { input_tokens: 30, output_tokens: 20, total_tokens: 50 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

beforeEach(() => {
  delete process.env.OPENAI_API_KEY;
  process.env.OPENAI_MODEL = 'gpt-6-luna';
  process.env.JWT_SECRET = 'assistant-test-access-secret-0123456789abcdef';
  process.env.JWT_REFRESH_SECRET = 'assistant-test-refresh-secret-0123456789';
  globalThis.fetch = originalFetch;
  resetConfigCache();
});

afterEach(() => {
  if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = originalApiKey;
  if (originalModel === undefined) delete process.env.OPENAI_MODEL;
  else process.env.OPENAI_MODEL = originalModel;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  if (originalJwtRefreshSecret === undefined) delete process.env.JWT_REFRESH_SECRET;
  else process.env.JWT_REFRESH_SECRET = originalJwtRefreshSecret;
  globalThis.fetch = originalFetch;
  resetConfigCache();
});

test('sem chave, usa orientação revisada e mantém a navegação autorizada', async () => {
  const result = await answerAssistant(contractQuestion, contractPermissions);

  assert.match(result.answer, /^A IA ainda não está configurada/);
  assert.equal(result.sourceTitle, 'Contratos');
  assert.deepEqual(result.destination, { page: 'Contratos', module: 'Módulo 1' });
  assert.equal(result.offerHumanHelp, true);
});

test('o fallback não chama um segundo modelo nem simula uma resposta operacional', async () => {
  process.env.OPENAI_API_KEY = 'unit-test-secret';
  let providerCalled = false;
  globalThis.fetch = async (url, options) => {
    providerCalled = true;
    return mockResponse({ answer: 'Resposta não autorizada.', destination: null, sourceArticleId: null, offerHumanHelp: false });
  };
  resetConfigCache();

  const result = await answerAssistant(contractQuestion, contractPermissions, { providerUnavailable: true });

  assert.equal(providerCalled, false);
  assert.match(result.answer, /Não consegui consultar a IA agora/);
  assert.doesNotMatch(result.answer, /Resposta não autorizada/);
  assert.deepEqual(result.destination, { page: 'Contratos', module: 'Módulo 1' });
  assert.equal(result.offerHumanHelp, true);
});

test('não exibe resposta do modelo sem artigo de apoio válido', async () => {
  process.env.OPENAI_API_KEY = 'unit-test-secret';
  globalThis.fetch = async () => mockResponse({
    answer: 'Dado inventado sem fonte.',
    destination: null,
    sourceArticleId: null,
    offerHumanHelp: false,
  });
  resetConfigCache();

  const result = await answerAssistant(contractQuestion, contractPermissions);

  assert.match(result.answer, /^Não consegui confirmar uma resposta confiável da IA/);
  assert.doesNotMatch(result.answer, /Dado inventado/);
  assert.equal(result.offerHumanHelp, true);
});

test('remove destino de navegação quando a pessoa não tem permissão para a tela', async () => {
  process.env.OPENAI_API_KEY = 'unit-test-secret';
  globalThis.fetch = async () => mockResponse({
    answer: 'Abra Contratos e selecione Novo contrato.',
    destination: 'Contratos',
    sourceArticleId: 'contracts',
    offerHumanHelp: false,
  });
  resetConfigCache();

  const result = await answerAssistant(contractQuestion, []);

  assert.equal(result.destination, null);
});

test('fallback para pergunta desconhecida usa a documentação sem inventar acesso a dados', async () => {
  process.env.OPENAI_API_KEY = 'unit-test-secret';
  let providerCalled = false;
  globalThis.fetch = async (_url, options) => {
    providerCalled = true;
    const request = JSON.parse(options.body);
    assert.match(request.input[1].content, /Mapa da plataforma/);
    return mockResponse({
      answer: 'Não encontrei essa orientação na documentação do sistema.',
      destination: null,
      sourceArticleId: 'system-map',
      offerHumanHelp: true,
    });
  };
  resetConfigCache();

  const result = await answerAssistant({ question: 'Qual é a cor favorita do diretor?', history: [] }, []);

  assert.equal(providerCalled, false);
  assert.equal(result.sourceTitle, 'Mapa da plataforma');
  assert.equal(result.destination, null);
  assert.equal(result.offerHumanHelp, true);
});
