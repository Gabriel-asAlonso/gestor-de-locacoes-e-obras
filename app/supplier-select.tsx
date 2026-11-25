"use client";

import { useState, type SelectHTMLAttributes } from 'react';
import type { SupplierRecord } from './services/registry.service';

export function SupplierSelect({ suppliers, currentId, currentName, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { suppliers: SupplierRecord[]; currentId?: string; currentName?: string }) {
  return <select {...props}><option value="" disabled>Selecione um fornecedor</option>{currentId && !suppliers.some(s => s.databaseId === currentId) && <option value={currentId}>{currentName || 'Fornecedor vinculado'} (cadastro existente)</option>}{suppliers.map(supplier => <option key={supplier.databaseId} value={supplier.databaseId}>{supplier.name}{supplier.phone ? ` · ${supplier.phone}` : ''}</option>)}</select>;
}

export function SupplierLinkEditor({ suppliers, currentId, currentName, onSave, locked = false }: { suppliers: SupplierRecord[]; currentId: string; currentName: string; onSave: (id: string) => Promise<void>; locked?: boolean }) {
  const [value, setValue] = useState(currentId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  return <form className="supplier-link-editor" onSubmit={async event => { event.preventDefault(); if (locked || saving || value === currentId) return; setSaving(true); setError(''); try { await onSave(value); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar o fornecedor.'); } finally { setSaving(false); } }}><label>Fornecedor cadastrado<SupplierSelect suppliers={suppliers} currentId={currentId} currentName={currentName} value={value} onChange={event => setValue(event.target.value)} required disabled={saving || locked} /></label><button className="secondary-button" disabled={locked || saving || !value || value === currentId}>{saving ? 'Salvando…' : 'Salvar fornecedor'}</button>{locked && <p className="field-help">O fornecedor é preservado porque este registro possui histórico de pagamentos.</p>}{error && <p className="field-error" role="alert">{error}</p>}</form>;
}
