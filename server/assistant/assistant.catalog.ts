export const ASSISTANT_SCREENS = [
  'Visão geral', 'Carteiras', 'Imóveis', 'Unidades', 'Locatários', 'Contratos', 'Cobranças',
  'Contas a pagar', 'Fornecedores', 'Fluxo de caixa', 'Rateios', 'Obras', 'Nova obra',
  'Detalhe da obra', 'Usuários e permissões', 'Logs e auditoria', 'Migrações', 'Relatórios e exportações',
] as const;

export type AssistantScreen = typeof ASSISTANT_SCREENS[number];

export const ASSISTANT_DESTINATIONS = [
  { page: 'Visão geral', module: 'Módulo 1', anyOf: [['painel:ler']] },
  { page: 'Carteiras', module: 'Módulo 1', anyOf: [['carteiras:ler']] },
  { page: 'Imóveis', module: 'Módulo 1', anyOf: [['imoveis:ler']] },
  { page: 'Unidades', module: 'Módulo 1', anyOf: [['unidades:ler']] },
  { page: 'Locatários', module: 'Módulo 1', anyOf: [['locatarios:ler']] },
  { page: 'Contratos', module: 'Módulo 1', anyOf: [['contratos:ler']] },
  { page: 'Cobranças', module: 'Módulo 1', anyOf: [['cobrancas:ler']] },
  { page: 'Contas a pagar', module: 'Financeiro', anyOf: [['despesas:ler']] },
  { page: 'Fornecedores', module: 'Financeiro', anyOf: [['fornecedores:ler']] },
  { page: 'Fluxo de caixa', module: 'Financeiro', anyOf: [['cobrancas:ler','despesas:ler']] },
  { page: 'Rateios', module: 'Financeiro', anyOf: [['despesas:ler']] },
  { page: 'Obras', module: 'Módulo 2', anyOf: [['obras:ler']] },
  { page: 'Relatórios e exportações', module: 'Módulo 1', anyOf: [
    ['contratos:ler'], ['cobrancas:ler','recebimentos:ler'], ['despesas:ler'], ['obras:ler'],
    ['cobrancas:ler','recebimentos:ler','despesas:ler'],
  ] },
] as const;

export type AssistantDestinationPage = typeof ASSISTANT_DESTINATIONS[number]['page'];

export function accessibleDestinations(permissions: readonly string[]) {
  return ASSISTANT_DESTINATIONS.filter(destination =>
    destination.anyOf.some(required => required.every(permission => permissions.includes(permission))));
}

export function canNavigateTo(page: string, permissions: readonly string[]) {
  return accessibleDestinations(permissions).some(destination => destination.page === page);
}
