/** Adds a realistic, idempotent finance/cash-flow scenario to the persistent QA DB. */
const baseUrl = process.env.QA_API_URL || 'http://127.0.0.1:3001';
const credentials = { email: 'admin.qa@teste.local', senha: 'Teste@123456' };
const cohort = 'QA Financeiro 2026-11';

const login = await fetch(`${baseUrl}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(credentials),
});
if (!login.ok) throw new Error(`Login QA falhou (${login.status}): ${await login.text()}`);
const { token } = await login.json();

async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path} falhou (${response.status}): ${JSON.stringify(data)}`);
  return data;
}
const collection = async (path) => (await request(path)).data;
const post = (path, body) => request(path, { method: 'POST', body });
const dateIso = (date) => date.toISOString().slice(0, 10);
const monthStart = (offset) => {
  const now = new Date();
  return dateIso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)));
};
const monthDay = (offset, day) => {
  const date = new Date(`${monthStart(offset)}T00:00:00Z`);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return dateIso(date);
};
const plusDays = (iso, amount) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return dateIso(date);
};
const existing = await collection('/carteiras');
if (existing.some((row) => row.nome === `${cohort} · Carteira principal`)) {
  const description = `${cohort} · Cenário de estresse de liquidez`;
  const expenses = await collection('/despesas');
  if (!expenses.some((row) => row.descricao === description)) {
    const [suppliers, categories, properties] = await Promise.all([
      collection('/fornecedores'), collection('/categorias-despesa'), collection('/imoveis'),
    ]);
    const supplier = suppliers.find((row) => row.nome === `${cohort} · Matriz Engenharia`);
    const category = categories.find((row) => /manuten/i.test(row.nome)) ?? categories[0];
    const property = properties.find((row) => row.nome === 'Edifício Aurora QA');
    if (!supplier || !category || !property) throw new Error('Não localizei os vínculos QA para o cenário de estresse.');
    const due = monthDay(0, 9);
    await post('/despesas', {
      fornecedorId: supplier.id, categoriaId: category.id, descricao: description, valor: '58000.00',
      competencia: monthStart(0).slice(0, 7), vencimento: due, previsaoPagamento: due,
      alocacaoTipo: 'Imóvel', alocacaoReferencia: property.id, tipoLancamento: 'Única',
      formaPagamentoPrevista: 'transferencia', contaDescricaoPrevista: 'Conta movimento · QA',
      observacoes: `${cohort} · teste de menor saldo e alerta de risco projetado.`,
    });
    console.log(`Incluído ${description}, vencimento ${due}.`);
  } else {
    console.log(`Cenário ${cohort} já existe; nenhuma duplicata foi criada.`);
  }
  process.exit(0);
}

const initial = {
  suppliers: await collection('/fornecedores'),
  categories: await collection('/categorias-despesa'),
};
const supplierSpecs = [
  ['Água Clara Manutenção', '(11) 98810-2101'], ['Elétrica Horizonte', '(11) 98810-2102'],
  ['Prisma Elevadores', '(11) 98810-2103'], ['Verde Vivo Paisagismo', '(11) 98810-2104'],
  ['Alfa Segurança Patrimonial', '(11) 98810-2105'], ['Nuvem Telecom', '(11) 98810-2106'],
  ['Matriz Engenharia', '(11) 98810-2107'], ['Brisa Limpeza Técnica', '(11) 98810-2108'],
];
const suppliers = [];
for (const [nome, telefone] of supplierSpecs) {
  suppliers.push(initial.suppliers.find((row) => row.nome === `${cohort} · ${nome}`)
    ?? await post('/fornecedores', { nome: `${cohort} · ${nome}`, telefone }));
}

const portfolio = await post('/carteiras', {
  nome: `${cohort} · Carteira principal`, titularNome: 'Patrimônio de Testes Ltda.',
  titularDocumento: 'QA-FIN-2026-11', gestorDescricao: 'Carteira destinada à validação financeira.',
});
const propertySpecs = [
  ['Edifício Aurora QA', 'edificio_comercial'], ['Centro Empresarial Ipê QA', 'centro_comercial'],
  ['Parque Logístico Norte QA', 'complexo_logistico'], ['Galeria das Palmeiras QA', 'centro_comercial'],
];
const properties = [];
const contracts = [];
for (let propertyIndex = 0; propertyIndex < propertySpecs.length; propertyIndex += 1) {
  const [propertyName, type] = propertySpecs[propertyIndex];
  const property = await post('/imoveis', {
    carteiraId: portfolio.id, nome: propertyName, endereco: `Rua de Validação Financeira, ${100 + propertyIndex} - São Paulo/SP`, tipo: type,
    cidade: 'São Paulo', uf: 'SP', bairro: 'Centro de Testes',
  });
  properties.push(property);
  for (let unitIndex = 0; unitIndex < 2; unitIndex += 1) {
    const contractIndex = propertyIndex * 2 + unitIndex;
    const unit = await post('/unidades', {
      imovelId: property.id, nome: unitIndex ? `Loja ${propertyIndex + 1}02` : `Conjunto ${propertyIndex + 1}01`,
      tipo: unitIndex ? 'loja' : 'sala_comercial', areaPrivativa: unitIndex ? '118.00' : '86.00', areaTotal: unitIndex ? '130.00' : '98.00',
    });
    const tenant = await post('/locatarios', {
      tipoPessoa: 'PJ', nome: `${cohort} · Locatário ${contractIndex + 1}`, documento: `QA-FIN-${String(contractIndex + 1).padStart(4, '0')}`,
      nomeFantasia: `Operação ${contractIndex + 1}`, telefone: `(11) 97700-${String(1000 + contractIndex).slice(-4)}`,
    });
    const rent = [2800, 4200, 3600, 5800, 3100, 7400, 2600, 5100][contractIndex];
    const contract = await post('/contratos', {
      imovelId: property.id, locatarioId: tenant.id, unidadeIds: [unit.id], inicio: '2026-01-01', terminoPrevisto: '2028-12-31',
      aluguelMensal: `${rent}.00`, diaVencimento: [5, 10, 15, 20][contractIndex % 4], indiceReajuste: 'IPCA', mesReajuste: 1,
      formaPagamentoPrevista: contractIndex % 2 ? 'pix' : 'boleto', finalidade: 'comercial',
      encargos: [{ nome: 'Aluguel', natureza: 'aluguel', valorBase: null }, { nome: 'Condomínio', natureza: 'encargo', valorBase: `${[420, 650, 520, 780][propertyIndex]}.00` }],
    });
    contracts.push({ contract, tenant, unit, property, rent, contractIndex });
  }
}

const chargeRows = [];
for (const item of contracts) {
  for (let monthOffset = -2; monthOffset <= 4; monthOffset += 1) {
    const dueDay = [5, 10, 15, 20][item.contractIndex % 4];
    const due = monthDay(monthOffset, dueDay);
    const charge = await post('/cobrancas', {
      contratoId: item.contract.id, competencia: monthStart(monthOffset),
      formaPagamentoPrevista: item.contractIndex % 2 ? 'pix' : 'boleto',
      observacoes: `${cohort} · competência ${monthStart(monthOffset).slice(0, 7)}`,
      itens: [
        { ordem: 1, nome: 'Aluguel', natureza: 'aluguel', vencimento: due, valor: `${item.rent}.00` },
        { ordem: 2, nome: 'Condomínio', natureza: 'encargo', vencimento: due, valor: `${[420, 650, 520, 780][Math.floor(item.contractIndex / 2)]}.00` },
      ],
    });
    chargeRows.push({ ...item, charge, monthOffset });
  }
}

let receiptsCreated = 0, receiptsReversed = 0;
for (const row of chargeRows) {
  const { monthOffset, contractIndex, charge } = row;
  let amount = 0;
  if (monthOffset === -2 && contractIndex <= 2) amount = Number(charge.total);
  if (monthOffset === -1 && contractIndex <= 3) amount = Number(charge.total);
  if (monthOffset === -1 && contractIndex === 4) amount = 700;
  if (monthOffset === 0 && contractIndex === 0) amount = Number(charge.total);
  if (monthOffset === 0 && contractIndex === 1) amount = 900;
  if (monthOffset === 0 && contractIndex === 2) amount = 1100;
  if (!amount) continue;
  const paidDate = monthOffset === 0 ? '2026-11-03' : plusDays(charge.itens[0].vencimento, 1);
  const futureCredit = monthOffset === 0 && contractIndex === 2;
  const allocations = [];
  let remaining = amount;
  for (const chargeItem of charge.itens) {
    const allocated = Math.min(remaining, Number(chargeItem.valor));
    if (allocated > 0) allocations.push({ cobrancaItemId: chargeItem.id, valor: allocated.toFixed(2) });
    remaining -= allocated;
  }
  const receipt = await post('/recebimentos', {
    cobrancaId: charge.id, dataRecebimento: paidDate, ...(futureCredit ? { dataCredito: '2026-11-07' } : {}),
    valor: amount.toFixed(2), valorRecebido: amount.toFixed(2), formaPagamento: 'pix',
    contaDescricao: 'Conta movimento · QA', referencia: `${cohort}-REC-${contractIndex}-${monthOffset}`,
    pagadorDescricao: row.tenant.nome, observacoes: `${cohort} · ${amount < Number(charge.total) ? 'recebimento parcial' : 'recebimento liquidado'}`,
    alocacoes: allocations,
  });
  receiptsCreated += 1;
  if (monthOffset === -1 && contractIndex === 3) {
    await request(`/recebimentos/${receipt.id}/estornar`, { method: 'POST', body: { motivo: `${cohort} · estorno de conferência` } });
    receiptsReversed += 1;
  }
}

let negotiationsCreated = 0;
for (const row of chargeRows.filter((row) => (row.monthOffset === -1 && row.contractIndex === 5) || (row.monthOffset === -2 && row.contractIndex === 7))) {
  const negotiation = await post('/negociacoes', {
    cobrancaId: row.charge.id, desconto: '150.00', acrescimo: '0.00', entradaPrevista: '300.00',
    entradaVencimento: '2026-11-20', quantidadeParcelas: 3, primeiroVencimento: '2026-12-20', dataAcordo: '2026-11-04',
    motivo: 'inadimplencia_temporaria', formaPagamentoPrevista: 'pix',
    observacoes: `${cohort} · acordo de teste com entrada e parcelas futuras`,
  });
  negotiationsCreated += 1;
  // Leave the agreement scheduled and unpaid so it appears in the projection.
  void negotiation;
}

const categoryRows = initial.categories;
const expenseSpecs = [
  ['Manutenção predial', 0], ['Energia áreas comuns', 5], ['Água e esgoto', 6],
  ['Telecom e conectividade', 3], ['Seguro patrimonial', 2], ['Serviços de limpeza', 1],
  ['Elevadores', 2], ['Jardinagem', 3], ['Inspeção elétrica', 1], ['Administração imobiliária', 0],
];
let expensesCreated = 0, expensePayments = 0, expenseReversals = 0;
const expenseRows = [];
for (let monthOffset = -1; monthOffset <= 4; monthOffset += 1) {
  for (let index = 0; index < expenseSpecs.length; index += 1) {
    const [description, supplierIndex] = expenseSpecs[index];
    const property = properties[index % properties.length];
    const dueDay = 6 + (index % 6) * 3;
    const due = monthDay(monthOffset, dueDay);
    const largeFutureOutflow = monthOffset === 1 && index === 0;
    const amount = largeFutureOutflow ? 24500 : 550 + (index * 177) + (monthOffset === -1 ? 0 : Math.max(monthOffset, 0) * 55);
    const expense = await post('/despesas', {
      fornecedorId: suppliers[supplierIndex].id, categoriaId: categoryRows[index % categoryRows.length].id,
      descricao: `${cohort} · ${description}${largeFutureOutflow ? ' · manutenção estrutural' : ''}`,
      valor: `${amount}.00`, competencia: monthStart(monthOffset).slice(0, 7), vencimento: due,
      previsaoPagamento: due, alocacaoTipo: 'Imóvel', alocacaoReferencia: property.id,
      tipoLancamento: 'Única', formaPagamentoPrevista: index % 2 ? 'pix' : 'transferencia',
      contaDescricaoPrevista: 'Conta movimento · QA', observacoes: `${cohort} · cenário por ${property.nome}`,
    });
    expensesCreated += 1;
    expenseRows.push({ expense, monthOffset, index, amount });
  }
}

for (const { expense, monthOffset, index, amount } of expenseRows) {
  const paymentAmounts = monthOffset === -1 && index < 4 ? [amount]
    : monthOffset === -1 && index === 4 ? [180]
      : monthOffset === 0 && index === 0 ? [Math.round(amount * 0.55)]
        : monthOffset === 0 && index === 1 ? [160, Math.round(amount * 0.25)] : [];
  for (let step = 0; step < paymentAmounts.length; step += 1) {
    const payment = await post(`/despesas/${expense.id}/pagamentos`, {
      dataPagamento: monthOffset === -1 ? plusDays(expense.vencimento, 1) : '2026-11-03',
      valor: `${paymentAmounts[step]}.00`, formaPagamento: step % 2 ? 'transferencia' : 'pix',
      observacoes: `${cohort} · ${paymentAmounts.length > 1 ? `baixa ${step + 1} parcial` : 'baixa registrada'}`,
    });
    expensePayments += 1;
    if (monthOffset === -1 && index === 2 && step === 0) {
      await request(`/despesas/${expense.id}/pagamentos/${payment.pagamentoId}/estornar`, {
        method: 'POST', body: { motivo: `${cohort} · estorno de conferência` },
      });
      expenseReversals += 1;
    }
  }
}

const result = {
  cohort, portfolio: portfolio.nome, properties: properties.length, contracts: contracts.length,
  charges: chargeRows.length, receipts: receiptsCreated, receiptReversals: receiptsReversed,
  negotiations: negotiationsCreated, suppliers: suppliers.length, expenses: expensesCreated,
  expensePayments, expenseReversals,
};
console.log(JSON.stringify(result, null, 2));
