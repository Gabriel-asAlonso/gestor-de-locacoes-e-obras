import type { PermissionAction, PermissionModule, PermissionResource } from './access-management.types';

/**
 * Presentation catalogue of the delegable permission codes, kept in sync with the
 * server (`DELEGABLE_PERMISSIONS`). Account management (usuarios:*, permissoes:*) is
 * structural — it comes from the Master/Gestor level — so it never appears here.
 */
const ver = (code: string): PermissionAction => ({ code, label: 'Ver' });
const criar = (code: string, label = 'Criar'): PermissionAction => ({ code, label });
const editar = (code: string, label = 'Editar'): PermissionAction => ({ code, label });

export const PERMISSION_MODULES: PermissionModule[] = [
  { id: 'painel', label: 'Painel', resources: [
    { id: 'painel', label: 'Visão geral', actions: { ver: ver('painel:ler') } },
  ] },
  { id: 'patrimonio', label: 'Patrimônio', resources: [
    { id: 'carteiras', label: 'Carteiras', actions: { ver: ver('carteiras:ler'), criar: criar('carteiras:criar'), editar: editar('carteiras:editar') } },
    { id: 'imoveis', label: 'Imóveis', actions: { ver: ver('imoveis:ler'), criar: criar('imoveis:criar'), editar: editar('imoveis:editar') } },
    { id: 'unidades', label: 'Unidades', actions: { ver: ver('unidades:ler'), criar: criar('unidades:criar'), editar: editar('unidades:editar') } },
  ] },
  { id: 'locacao', label: 'Locação', resources: [
    { id: 'locatarios', label: 'Locatários', actions: { ver: ver('locatarios:ler'), criar: criar('locatarios:criar'), editar: editar('locatarios:editar') } },
    { id: 'imobiliarias', label: 'Imobiliárias', actions: { ver: ver('imobiliarias:ler'), criar: criar('imobiliarias:criar') } },
    { id: 'contratos', label: 'Contratos', actions: { ver: ver('contratos:ler'), criar: criar('contratos:criar'), editar: editar('contratos:editar') } },
  ] },
  { id: 'recebiveis', label: 'Recebíveis', resources: [
    { id: 'cobrancas', label: 'Cobranças', actions: { ver: ver('cobrancas:ler'), criar: criar('cobrancas:criar') } },
    { id: 'recebimentos', label: 'Recebimentos', actions: { ver: ver('recebimentos:ler'), criar: criar('recebimentos:registrar', 'Registrar') }, extras: [{ code: 'recebimentos:estornar', label: 'Estornar' }] },
    { id: 'negociacoes', label: 'Negociações', actions: { ver: ver('negociacoes:ler'), criar: criar('negociacoes:registrar', 'Registrar') } },
  ] },
  { id: 'financeiro', label: 'Financeiro', resources: [
    { id: 'despesas', label: 'Despesas', actions: { ver: ver('despesas:ler'), criar: criar('despesas:criar') }, extras: [{ code: 'despesas:pagar', label: 'Pagar' }, { code: 'despesas:estornar', label: 'Estornar' }] },
    { id: 'fornecedores', label: 'Fornecedores', actions: { ver: ver('fornecedores:ler'), criar: criar('fornecedores:criar') } },
    { id: 'categorias', label: 'Categorias de despesa', actions: { ver: ver('categorias-despesa:ler') } },
    { id: 'rateios', label: 'Rateios e prestação de contas', actions: { ver: ver('rateios:ler'), editar: editar('rateios:gerir', 'Gerir') } },
  ] },
  { id: 'obras', label: 'Obras', resources: [
    { id: 'obras', label: 'Obras', actions: { ver: ver('obras:ler'), criar: criar('obras:criar'), editar: editar('obras:editar', 'Gerenciar') } },
    { id: 'profissionais', label: 'Profissionais', actions: { ver: ver('profissionais:ler'), criar: criar('profissionais:criar') } },
    { id: 'socios', label: 'Sócios', actions: { ver: ver('socios:ler'), editar: editar('socios:gerir', 'Gerir') } },
    { id: 'aportes', label: 'Aportes', actions: { ver: ver('aportes:ler'), criar: criar('aportes:registrar', 'Registrar') }, extras: [{ code: 'aportes:pagar', label: 'Pagar cotas' }] },
    { id: 'documentos', label: 'Documentos', actions: { ver: ver('documentos:ler'), editar: editar('documentos:gerir', 'Gerir') } },
  ] },
  { id: 'administracao', label: 'Auditoria e migração', resources: [
    { id: 'auditoria', label: 'Auditoria', actions: { ver: ver('logs:auditoria:ler') } },
    { id: 'tecnicos', label: 'Logs técnicos', actions: { ver: ver('logs:tecnicos:ler') } },
    { id: 'migracoes', label: 'Migrações', actions: { ver: ver('migracoes:ler'), editar: editar('migracoes:resolver', 'Resolver') } },
  ] },
];

export const resourceCodes = (resource: PermissionResource) => [
  ...Object.values(resource.actions).map(action => action.code),
  ...(resource.extras ?? []).map(action => action.code),
];
export const moduleCodes = (module: PermissionModule) => module.resources.flatMap(resourceCodes);

export const AVAILABLE_PERMISSION_CODES = PERMISSION_MODULES.flatMap(moduleCodes);

export type ModuleAccess = 'none' | 'read' | 'full' | 'partial';
export const MODULE_ACCESS_LABEL: Record<ModuleAccess, string> = {
  none: 'Sem acesso', read: 'Consulta', full: 'Completo', partial: 'Parcial',
};

export function moduleAccess(module: PermissionModule, selected: ReadonlySet<string>): ModuleAccess {
  const codes = moduleCodes(module);
  const granted = codes.filter(code => selected.has(code));
  if (!granted.length) return 'none';
  if (granted.length === codes.length) return 'full';
  const readCodes = module.resources.flatMap(resource => resource.actions.ver ? [resource.actions.ver.code] : []);
  if (granted.length === readCodes.length && readCodes.every(code => selected.has(code))) return 'read';
  return 'partial';
}

/** Modules where the account has any access, for compact summaries in the user list. */
export const accessibleModules = (selected: ReadonlySet<string>) =>
  PERMISSION_MODULES.filter(module => moduleAccess(module, selected) !== 'none');
