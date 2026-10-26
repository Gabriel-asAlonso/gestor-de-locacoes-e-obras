import { useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';

const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/** Provisional password the manager hands over; 14 characters from an unambiguous alphabet. */
export function generatePassword(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(14));
  return [...bytes].map(value => PASSWORD_ALPHABET[value % PASSWORD_ALPHABET.length]).join('');
}

/** Editable provisional password with "generate another"; used by account creation and reset. */
export function ProvisionalPasswordField({ value, onChange, disabled, hint }: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  hint: string;
}) {
  return <label className="access-password">Senha provisória
    <span>
      <input value={value} onChange={event => onChange(event.target.value)} required minLength={8} maxLength={200} autoComplete="new-password" spellCheck={false} disabled={disabled} />
      <button type="button" className="secondary-button" onClick={() => onChange(generatePassword())} disabled={disabled}><RefreshCw aria-hidden="true" />Gerar outra</button>
    </span>
    <small>{hint}</small>
  </label>;
}

export function CopyPasswordButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); } catch { setCopied(false); }
  };
  return <button type="button" className="secondary-button" onClick={() => { void copy(); }}>
    {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? 'Copiada' : 'Copiar senha'}
  </button>;
}
