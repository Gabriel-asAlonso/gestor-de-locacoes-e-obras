import { z } from 'zod';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { listSuppliers } from '../suppliers/suppliers.service.ts';
import { listExpenseCategories } from '../expense-categories/categories.service.ts';
import type { OpenAIClient, ProviderFailure } from './provider-client.ts';

/** Structured fields the vision model reads off a nota/recibo. Every field is nullable so the model
 * reports "não encontrei" instead of inventing a value; `confianca` lets the UI flag weak extractions. */
export const extractedExpenseSchema = z.strictObject({
  tipoDocumento: z.enum(['nota_fiscal', 'recibo', 'boleto', 'fatura', 'comprovante', 'outro']),
  fornecedorNome: z.string().nullable(),
  fornecedorDocumento: z.string().nullable(),
  valor: z.string().nullable(),
  vencimento: z.string().nullable(),
  dataEmissao: z.string().nullable(),
  competencia: z.string().nullable(),
  descricao: z.string().nullable(),
  numeroDocumento: z.string().nullable(),
  confianca: z.enum(['alta', 'media', 'baixa']),
  observacoes: z.string().nullable(),
});
export type ExtractedExpense = z.infer<typeof extractedExpenseSchema>;

export interface ExpenseSuggestion {
  fornecedorId: string | null;
  categoriaId: string | null;
  descricao: string;
  valor: string;
  vencimento: string;
  competencia: string;
  numeroDocumento: string;
}
export interface ExpenseExtractionResult {
  extraction: ExtractedExpense;
  fornecedor: { id: string; nome: string } | null;
  fornecedores: Array<{ id: string; nome: string }>;
  categorias: Array<{ id: string; nome: string }>;
  suggestion: ExpenseSuggestion;
}

const INSTRUCTIONS = [
  'Você lê uma nota fiscal, recibo, boleto ou fatura (imagem ou PDF) e extrai os campos financeiros.',
  'Responda somente com os dados que aparecem no documento. Nunca invente valores: se um campo não estiver legível, use null.',
  'valor: somente o total a pagar, em reais, no formato 0.00 (ponto decimal, sem "R$" nem separador de milhar).',
  'vencimento e dataEmissao: no formato AAAA-MM-DD. competencia: AAAA-MM (o mês de referência).',
  'fornecedorNome: a razão social ou nome de quem emitiu/recebe o pagamento. descricao: um resumo curto do que foi pago.',
  'confianca: "alta" se os campos principais (fornecedor e valor) estão claros; "media" ou "baixa" quando o documento está incompleto ou ilegível.',
].join(' ');

const normalize = (value: string) =>
  value.trim().replace(/\s+/g, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');

function documentPart(bytes: Uint8Array, mimeType: string, fileName: string) {
  const base64 = Buffer.from(bytes).toString('base64');
  if (mimeType === 'application/pdf') {
    return { type: 'input_file', filename: fileName, file_data: `data:application/pdf;base64,${base64}` };
  }
  return { type: 'input_image', image_url: `data:${mimeType};base64,${base64}`, detail: 'auto' };
}

type ModelPayload = { output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };

/** Runs the vision extraction. Returns the parsed fields, a provider failure, or null when the model's
 * answer could not be parsed into the expected shape. */
export async function extractExpenseDocument(
  client: OpenAIClient,
  model: string,
  apiKey: string,
  document: { bytes: Uint8Array; mimeType: string; fileName: string },
  signal: AbortSignal,
): Promise<{ extraction: ExtractedExpense } | ProviderFailure | null> {
  const result = await client.call(model, apiKey, {
    store: false,
    max_output_tokens: 900,
    input: [
      { role: 'system', content: INSTRUCTIONS },
      { role: 'user', content: [
        documentPart(document.bytes, document.mimeType, document.fileName),
        { type: 'input_text', text: 'Extraia os campos deste documento em JSON.' },
      ] },
    ],
    text: { format: { type: 'json_schema', name: 'extracted_expense', strict: true, schema: z.toJSONSchema(extractedExpenseSchema) } },
  }, signal);
  if ('providerIssue' in result) return result;
  const payload = await result.response.json() as ModelPayload;
  const raw = (payload.output ?? [])
    .flatMap(item => item.content ?? [])
    .filter(part => part.type === 'output_text')
    .map(part => part.text ?? '')
    .join('');
  if (!raw.trim()) return null;
  try {
    const parsed = extractedExpenseSchema.safeParse(JSON.parse(raw));
    return parsed.success ? { extraction: parsed.data } : null;
  } catch { return null; }
}

/** Maps the raw extraction to a despesa draft: matches an existing fornecedor by name and offers the
 * category list, all gated by the reader's own permissions. The user reviews everything before it is saved. */
export async function buildExpenseSuggestion(
  extraction: ExtractedExpense,
  permissions: readonly string[],
): Promise<Omit<ExpenseExtractionResult, 'extraction'>> {
  const canSuppliers = permissions.includes(PERMISSIONS.FORNECEDORES_LER);
  const canCategories = permissions.includes(PERMISSIONS.CATEGORIAS_DESPESA_LER);

  let fornecedores: Array<{ id: string; nome: string }> = [];
  let fornecedor: { id: string; nome: string } | null = null;
  if (canSuppliers) {
    const { data } = await listSuppliers({});
    fornecedores = data.map(supplier => ({ id: supplier.id, nome: supplier.nome }));
    if (extraction.fornecedorNome) {
      const target = normalize(extraction.fornecedorNome);
      fornecedor = fornecedores.find(supplier => normalize(supplier.nome) === target)
        ?? fornecedores.find(supplier => normalize(supplier.nome).includes(target) || target.includes(normalize(supplier.nome)))
        ?? null;
    }
  }
  const categorias = canCategories ? (await listExpenseCategories()).data.map(category => ({ id: category.id, nome: category.nome })) : [];

  const suggestion: ExpenseSuggestion = {
    fornecedorId: fornecedor?.id ?? null,
    categoriaId: null,
    descricao: (extraction.descricao ?? (extraction.fornecedorNome ? `Pagamento a ${extraction.fornecedorNome}` : '')).slice(0, 500),
    valor: extraction.valor ?? '',
    vencimento: extraction.vencimento ?? extraction.dataEmissao ?? '',
    competencia: extraction.competencia ?? '',
    numeroDocumento: extraction.numeroDocumento ?? '',
  };
  return { fornecedor, fornecedores, categorias, suggestion };
}
