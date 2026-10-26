import type { PermissionAction, PermissionColumn } from './access-management.types';
import { MODULE_ACCESS_LABEL, PERMISSION_MODULES, moduleAccess, moduleCodes } from './permission-catalog';

const COLUMNS: { id: PermissionColumn; label: string }[] = [
  { id: 'ver', label: 'Ver' }, { id: 'criar', label: 'Criar' }, { id: 'editar', label: 'Editar' },
];

/**
 * Resource × action matrix. `grantable` holds the codes the actor may hand out:
 * Master grants anything; a Gestor only what it holds itself, so the rest stays
 * visibly locked instead of failing on save.
 */
export function PermissionMatrix({ selected, grantable, locked, onChange }: {
  selected: ReadonlySet<string>;
  grantable: ReadonlySet<string>;
  locked: boolean;
  onChange: (next: Set<string>) => void;
}) {
  const toggle = (code: string) => {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code); else next.add(code);
    onChange(next);
  };
  const toggleModule = (codes: string[]) => {
    const editable = codes.filter(code => grantable.has(code));
    const next = new Set(selected);
    const allOn = editable.length > 0 && editable.every(code => next.has(code));
    for (const code of editable) { if (allOn) next.delete(code); else next.add(code); }
    onChange(next);
  };
  const cell = (resourceLabel: string, action: PermissionAction, showLabel: boolean) => {
    const canGrant = grantable.has(action.code);
    const on = selected.has(action.code);
    return <label className={`access-cell ${!canGrant && !on ? 'is-ungrantable' : ''}`} title={canGrant ? undefined : 'Você não possui este acesso para concedê-lo'}>
      <input type="checkbox" checked={on} disabled={locked || !canGrant} onChange={() => toggle(action.code)} aria-label={`${resourceLabel}: ${action.label}`} />
      <span aria-hidden="true" />
      {showLabel && <small>{action.label}</small>}
    </label>;
  };

  return <table className="access-matrix">
    <thead><tr><th scope="col">Recurso</th>{COLUMNS.map(column => <th scope="col" key={column.id}>{column.label}</th>)}<th scope="col">Outros</th></tr></thead>
    {PERMISSION_MODULES.map(module => {
      const codes = moduleCodes(module);
      const editable = codes.filter(code => grantable.has(code));
      const onCount = editable.filter(code => selected.has(code)).length;
      const access = moduleAccess(module, selected);
      return <tbody key={module.id}>
        <tr className="access-matrix-module">
          <th scope="rowgroup" colSpan={5}>
            <label>
              <input type="checkbox" checked={editable.length > 0 && onCount === editable.length} disabled={locked || !editable.length}
                ref={input => { if (input) input.indeterminate = onCount > 0 && onCount < editable.length; }}
                onChange={() => toggleModule(codes)} aria-label={`Todos os acessos de ${module.label}`} />
              <span aria-hidden="true" />
              {module.label}
            </label>
            <em className={`access-module-${access}`}>{MODULE_ACCESS_LABEL[access]}</em>
          </th>
        </tr>
        {module.resources.map(resource => <tr key={resource.id}>
          <th scope="row">{resource.label}</th>
          {COLUMNS.map(column => {
            const action = resource.actions[column.id];
            return <td key={column.id}>{action && cell(resource.label, action, action.label !== column.label)}</td>;
          })}
          <td className="access-matrix-extras">{resource.extras?.map(action => <span key={action.code}>{cell(resource.label, action, true)}</span>)}</td>
        </tr>)}
      </tbody>;
    })}
  </table>;
}
