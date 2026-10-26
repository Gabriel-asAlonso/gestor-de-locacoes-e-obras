import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePersonalPassword } from '../app/components/auth/password-rules.ts';
import { personalPassword } from '../server/auth/dto.ts';

test('regras da senha pessoal no navegador espelham as da API', () => {
  for (const senha of ['curta1', 'somenteletras', '1234567890', 'Senha-forte-1', 'ação2026x']) {
    const front = !validatePersonalPassword(senha, senha).novaSenha;
    assert.equal(front, personalPassword.safeParse(senha).success, senha);
  }
  assert.equal(validatePersonalPassword('Senha-forte-1', 'outra').confirmarSenha, 'As senhas não coincidem.');
  assert.ok(validatePersonalPassword('', '').novaSenha);
});

test('o modal obrigatório não pode ser dispensado e a redefinição pede confirmação', () => {
  const read = path => readFileSync(new URL(`../app/${path}`, import.meta.url), 'utf8');
  const dialog = read('components/auth/password-setup-dialog.tsx');
  const gate = read('session-gate.tsx');
  const panel = read('components/access-management/user-detail-panel.tsx');
  const reset = read('components/access-management/reset-password-dialog.tsx');
  assert.match(gate, /session\.usuario\.trocaSenhaObrigatoria/);
  assert.match(dialog, /useModalFocus\(panelRef, ignoreEscape/);
  assert.doesNotMatch(dialog, /className="drawer-backdrop" onClick/, 'clicar fora não fecha o modal obrigatório');
  assert.match(panel, /canResetPassword && <button/);
  assert.match(reset, /Redefinir senha/);
  assert.doesNotMatch(dialog + reset, /senha_hash/);
});
