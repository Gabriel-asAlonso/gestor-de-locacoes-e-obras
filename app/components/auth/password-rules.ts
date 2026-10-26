/** Personal password rules — mirror of `personalPassword` in server/auth/dto.ts. */
export const PASSWORD_REQUIREMENTS = [
  { id: 'tamanho', label: 'Ao menos 8 caracteres', test: (value: string) => value.length >= 8 && value.length <= 200 },
  { id: 'letra', label: 'Ao menos uma letra', test: (value: string) => /\p{L}/u.test(value) },
  { id: 'numero', label: 'Ao menos um número', test: (value: string) => /\d/.test(value) },
] as const;

export interface PersonalPasswordErrors {
  novaSenha?: string;
  confirmarSenha?: string;
}

export function validatePersonalPassword(novaSenha: string, confirmarSenha: string): PersonalPasswordErrors {
  const errors: PersonalPasswordErrors = {};
  if (!novaSenha) errors.novaSenha = 'Crie sua senha pessoal.';
  else if (novaSenha.length > 200) errors.novaSenha = 'A senha deve ter no máximo 200 caracteres.';
  else {
    const missing = PASSWORD_REQUIREMENTS.find(requirement => !requirement.test(novaSenha));
    if (missing) errors.novaSenha = `A senha precisa ter: ${missing.label.toLocaleLowerCase('pt-BR')}.`;
  }
  if (!confirmarSenha) errors.confirmarSenha = 'Confirme a nova senha.';
  else if (confirmarSenha !== novaSenha) errors.confirmarSenha = 'As senhas não coincidem.';
  return errors;
}
