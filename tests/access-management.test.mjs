import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AVAILABLE_PERMISSION_CODES, PERMISSION_MODULES, moduleAccess } from '../app/components/access-management/permission-catalog.ts';
import { DELEGABLE_PERMISSIONS, USER_MANAGEMENT_PERMISSIONS } from '../server/permissions/permissions.ts';

test('a matriz de acessos cobre exatamente as permissões concedíveis do backend', () => {
  assert.deepEqual([...AVAILABLE_PERMISSION_CODES].sort(), [...DELEGABLE_PERMISSIONS].sort());
  assert.equal(new Set(AVAILABLE_PERMISSION_CODES).size, AVAILABLE_PERMISSION_CODES.length);
  for (const code of USER_MANAGEMENT_PERMISSIONS) assert.ok(!AVAILABLE_PERMISSION_CODES.includes(code), `${code} é estrutural e não aparece na matriz`);
});

test('resumo por módulo distingue consulta, completo e parcial', () => {
  const patrimonio = PERMISSION_MODULES.find(module => module.id === 'patrimonio');
  assert.equal(moduleAccess(patrimonio, new Set()), 'none');
  assert.equal(moduleAccess(patrimonio, new Set(['carteiras:ler', 'imoveis:ler', 'unidades:ler'])), 'read');
  assert.equal(moduleAccess(patrimonio, new Set(['carteiras:ler'])), 'partial');
  assert.equal(moduleAccess(patrimonio, new Set(AVAILABLE_PERMISSION_CODES)), 'full');
});

test('a tela usa ações reais da API e segue as regras de nível', () => {
  const read = name => readFileSync(new URL(`../app/components/access-management/${name}`, import.meta.url), 'utf8');
  const page = read('access-management-page.tsx');
  const panel = read('user-detail-panel.tsx');
  const dialog = read('create-user-dialog.tsx');
  assert.match(page, /Usuários e permissões/);
  for (const action of ['savePermissions', 'approve', 'create', 'update']) assert.match(page, new RegExp(`userAccessService\\.${action}`));
  assert.match(panel, /Salvar alterações/);
  assert.match(panel, /Aprovar com estes acessos/);
  assert.match(dialog, /canCreateGestor && <label/, 'só o Master vê a opção Gestor');
  assert.doesNotMatch(page + panel + dialog, /value="master"[^}]*onChange/, 'Master nunca é uma opção de cadastro');
  assert.doesNotMatch(page + panel + dialog, /senha_hash|refreshToken/);
});

test('o menu e a página de usuários só existem para Master e Gestor', () => {
  const source = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
  assert.match(source, /isAccountManager = session\.usuario\.perfilCodigo === 'master' \|\| session\.usuario\.perfilCodigo === 'gestor'/);
  assert.match(source, /canViewAccessManagement = isAccountManager && /);
  assert.doesNotMatch(source, /Usuários e acessos/);
});
