import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { AppError, ConflictError, ForbiddenError, ValidationError } from '../common/errors.ts';
import type { BusinessOperation } from '../modules/business-routes.ts';
import type { AgentSession } from './operational-tools.ts';
import { populatedSpreadsheetRows } from './spreadsheet-rows.ts';
import { readAssistantWorkbook } from './spreadsheet-workbook.ts';

const MAX_CHUNK_ROWS = 100;
const CHUNK_TIME_MS = 4_500;
const BATCH_LIFETIME_MS = 30 * 60_000;
const PREVIEW_ROWS = 30;
type Data = Record<string, unknown>;
type ValueKind = 'string' | 'number' | 'boolean';
type Column = { key: string; label: string; required: boolean; kind: ValueKind };
type Registration = { operation: BusinessOperation; resource: string; title: string; columns: Column[]; identityFields?: string[] };
type UpdateRegistration = Registration & { list: BusinessOperation; detail: BusinessOperation; identityFields: string[] };
type BatchRow = { line: number; data: Data; identityValues?: Data; target?: { id: string; before: Data }; display?: Data };
type RowError = { line: number; message: string };
export type RegistrationMapping = {
  resource: string; mode: 'create' | 'update'; sheet: number; header: number; fields: Record<string, number>;
  identityPairs?: Array<{ field: string; column: number; role?: 'primary' | 'secondary' }>;
  identityField?: string | null; identityColumn?: number | null;
};
type BatchProgress = { done: boolean; processed: number; total: number; created: number; updated: number; failed: number; errors: RowError[] };
type Batch = {
  resource: string; userId: string; sessionId: string; expiresAt: number; expiration?: ReturnType<typeof setTimeout>;
  rows: BatchRow[]; cursor: number; total: number; saved: number; mode: RegistrationMapping['mode']; errors: RowError[];
  inFlight?: Promise<BatchProgress>;
};
type FieldSchema = { type?: string; anyOf?: FieldSchema[]; oneOf?: FieldSchema[] };
type ListPagination = { pageSize: number } | null;

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const identityKey = (value: unknown, field: string) => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const normalized = normalize(String(value));
  return /document|cpf|cnpj|telefone|phone/i.test(field) ? normalized.replace(/[^\p{L}\p{N}]/gu, '') : normalized;
};
const label = (value: string) => value.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('-', ' ').replace(/^./, char => char.toUpperCase());

function valueKind(schema: FieldSchema): ValueKind | null {
  if (schema.type === 'string' || schema.type === 'boolean' || schema.type === 'number') return schema.type;
  if (schema.type === 'integer') return 'number';
  const alternatives = (schema.anyOf ?? schema.oneOf)?.filter(option => option.type !== 'null');
  if (alternatives?.length === 1) return valueKind(alternatives[0]!);
  return null;
}

function columnsFor(operation: BusinessOperation) {
  if (!operation.schemas.body) return null;
  const contract = z.toJSONSchema(operation.schemas.body, { io: 'input', unrepresentable: 'any' });
  if (!contract.properties) return null;
  const columns: Column[] = [];
  for (const [key, field] of Object.entries(contract.properties)) {
    const required = contract.required?.includes(key) ?? false;
    const kind = /Ids?$/.test(key) ? null : valueKind(field as FieldSchema);
    if (!kind && required) return null;
    if (kind) columns.push({ key, label: label(key), required, kind });
  }
  return columns;
}

function registrationFor(operation: BusinessOperation): Registration | null {
  if (operation.method !== 'POST' || !/^\/[a-z-]+$/.test(operation.path)) return null;
  const columns = columnsFor(operation);
  if (!columns) return null;
  const resource = operation.path.slice(1);
  return columns.some(column => column.required) ? { operation, resource, columns, title: label(resource) } : null;
}

function updateable(operation: BusinessOperation, operations: ReadonlyMap<string, BusinessOperation>): UpdateRegistration | null {
  const match = /^\/([a-z-]+)\/:id$/.exec(operation.path);
  if (operation.method !== 'PATCH' || !match || !operation.schemas.body) return null;
  const resource = match[1]!;
  const list = operations.get('GET /' + resource);
  const detail = operations.get('GET /' + resource + '/:id');
  const columns = columnsFor(operation)?.filter(column =>
    !/^(id|.+Id|.+Ids|createdAt|createdBy|updatedAt|updatedBy|ativo|status)$/i.test(column.key));
  if (!list || !detail || !columns?.length || !paginationFor(list)) return null;
  return { operation, list, detail, resource, title: label(resource), columns, identityFields: [] };
}

function paginationFor(operation: BusinessOperation): ListPagination {
  if (!operation.schemas.query) return null;
  const query = z.toJSONSchema(operation.schemas.query, { io: 'input', unrepresentable: 'any' }) as {
    properties?: Record<string, { maximum?: number }>;
  };
  const page = query.properties?.page;
  const limit = query.properties?.limit;
  if (!page || !limit) return null;
  return { pageSize: Math.min(200, limit.maximum ?? 200) };
}

function listRecords(value: unknown): Data[] {
  const result = Array.isArray(value) ? value : (value as { data?: unknown } | null)?.data;
  return Array.isArray(result) && result.every(item => item && typeof item === 'object' && !Array.isArray(item))
    ? result as Data[]
    : [];
}

async function listAllRecords(
  registration: UpdateRegistration,
  call: (operation: BusinessOperation, params: Data, query: Data, data: Data, session: AgentSession) => Promise<unknown>,
  session: AgentSession,
) {
  const pageSize = paginationFor(registration.list)?.pageSize ?? 200;
  const firstPage = await call(registration.list, {}, { page: 1, limit: pageSize }, {}, session);
  const firstRecords = listRecords(firstPage);
  const pagination = (firstPage as { pagination?: { total?: number; totalPages?: number } } | null)?.pagination;
  const totalPages = Number.isInteger(pagination?.totalPages) && pagination!.totalPages! > 0 ? pagination!.totalPages! : 1;
  if (totalPages === 1) return firstRecords;

  const pages: unknown[] = [];
  for (let page = 2; page <= totalPages; page += 8) {
    const end = Math.min(totalPages, page + 7);
    pages.push(...await Promise.all(Array.from({ length: end - page + 1 }, (_, index) =>
      call(registration.list, {}, { page: page + index, limit: pageSize }, {}, session),
    )));
  }
  const records = [...firstRecords, ...pages.flatMap(listRecords)];
  if (Number.isInteger(pagination?.total) && records.length < pagination!.total!) {
    throw new ValidationError('Não consegui consultar todos os registros para conferir a planilha. Nenhuma alteração foi preparada.');
  }
  return records;
}

function prepareUpdates(rows: BatchRow[], errors: RowError[], records: Data[], identityPairs: Array<{ field: string; role?: 'primary' | 'secondary' }>) {
  const normalizedPairs = identityPairs.map((pair, index) => ({ ...pair, role: pair.role ?? (index === 0 ? 'primary' as const : 'secondary' as const) }));
  const primary = normalizedPairs.find(pair => pair.role === 'primary')!;
  const indexes = new Map<string, Map<string, Data[]>>();
  for (const record of records) {
    for (const { field } of normalizedPairs) {
      const key = identityKey(record[field], field);
      if (!key) continue;
      const fieldIndex = indexes.get(field) ?? new Map<string, Data[]>();
      fieldIndex.set(key, [...(fieldIndex.get(key) ?? []), record]);
      indexes.set(field, fieldIndex);
    }
  }
  const changes: BatchRow[] = [];
  const seen = new Set<string>();
  let unchanged = 0;
  for (const row of rows) {
    const matches = normalizedPairs.flatMap(({ field, role }) => {
      const key = identityKey(row.identityValues?.[field], field);
      if (!key) return [];
      return [{ field, role, records: indexes.get(field)?.get(key) ?? [] }];
    });
    if (!matches.length) {
      errors.push({ line: row.line, message: 'Não há dados suficientes nesta linha para localizar o cadastro.' });
      continue;
    }
    const primaryMatches = matches.find(item => item.field === primary.field)?.records ?? [];
    const secondaryMatches = matches.filter(item => item.role === 'secondary' && item.records.length)
      .map(item => new Set(item.records.map(record => record.id)));
    let candidates = primaryMatches;
    if (candidates.length > 1) {
      candidates = candidates.filter(record => secondaryMatches.every(set => set.has(record.id)));
    } else if (!candidates.length) {
      const union = new Map<string, Data>();
      for (const item of matches.filter(candidate => candidate.role === 'secondary')) {
        for (const record of item.records) if (typeof record.id === 'string') union.set(record.id, record);
      }
      candidates = [...union.values()].filter(record => secondaryMatches.every(set => set.has(record.id)));
    }
    const target = candidates.length === 1 ? candidates[0] : undefined;
    const conflictingSecondary = target && secondaryMatches.some(set => set.size === 1 && !set.has(target.id));
    if (!target || typeof target.id !== 'string' || conflictingSecondary) {
      const conflicting = Boolean(candidates.length > 1 || primaryMatches.length > 1 || conflictingSecondary);
      errors.push({ line: row.line, message: conflicting
        ? 'Os dados desta linha apontam para registros diferentes. Revise a identificação antes de alterar.'
        : 'Não encontrei um único registro correspondente a esta linha. Confira os dados que identificam o cadastro.' });
      continue;
    }
    if (seen.has(target.id)) {
      errors.push({ line: row.line, message: 'Este registro aparece em mais de uma linha da planilha.' });
      continue;
    }
    seen.add(target.id);
    const data: Data = {};
    const display: Data = {
      Registro: String(target['codigo'] ?? target['nome'] ?? target['descricao'] ?? target.id),
    };
    for (const field of ['nome', 'titulo', 'razaoSocial', 'razao_social', 'descricao']) {
      if (typeof target[field] === 'string') display[field] = target[field];
    }
    for (const [field, value] of Object.entries(row.data)) {
      if (value === target[field]) continue;
      data[field] = value;
      display[field] = String(target[field] ?? 'Em branco') + ' → ' + String(value);
    }
    if (Object.keys(data).length) {
      const checkedFields = new Set([...Object.keys(data), ...identityPairs.map(pair => pair.field)]);
      changes.push({ line: row.line, data,
        target: { id: target.id, before: Object.fromEntries([...checkedFields].map(key => [key, target[key]])) }, display });
    }
    else unchanged++;
  }
  return { changes, unchanged };
}

export async function registrationWorkbook(registration: Registration) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Locações & Recebíveis';
  const sheet = workbook.addWorksheet(registration.title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = registration.columns.map(column => ({
    header: column.label,
    width: Math.max(26, column.label.length + 6),
    ...(column.kind === 'string' ? { style: { numFmt: '@' } } : {}),
  }));
  const guide = workbook.addWorksheet('Como preencher');
  guide.columns = [{ width: 35 }, { width: 66 }];
  guide.addRows([
    ['Campo', 'Instrução'],
    ...registration.columns.map(column => [column.label, column.required ? 'Obrigatório.' : 'Opcional.']),
    ['Preenchimento', 'Use uma linha para cada novo registro.'],
    ['Envio', 'Envie o arquivo no chat. As linhas preenchidas serão validadas antes de pedir a confirmação.'],
  ]);
  for (const tab of workbook.worksheets) {
    tab.getRow(1).height = 24;
    tab.getRow(1).eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF244A71' } };
      cell.alignment = { vertical: 'middle' };
    });
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

function cellValue(cell: ExcelJS.Cell, kind: ValueKind) {
  if (cell.type === ExcelJS.ValueType.Merge) return undefined;
  const value = cell.text.trim();
  if (!value) return undefined;
  if (kind === 'number') {
    const converted = Number(value.replace(',', '.'));
    return Number.isFinite(converted) ? converted : value;
  }
  if (kind === 'boolean') {
    const text = normalize(value);
    if (['sim', 'true', '1'].includes(text)) return true;
    if (['nao', 'false', '0'].includes(text)) return false;
  }
  return value;
}

function registrationSheet(workbook: ExcelJS.Workbook, registration: Registration) {
  return workbook.worksheets.find(sheet => normalize(sheet.name) === normalize(registration.title.slice(0, 31)));
}

async function parseRegistration(file: File, registration: Registration, loadedWorkbook?: ExcelJS.Workbook, mapping?: RegistrationMapping) {
  const workbook = loadedWorkbook ?? await readAssistantWorkbook(new Uint8Array(await file.arrayBuffer()), file.name);
  const sheet = mapping ? workbook.getWorksheet(mapping.sheet) : registrationSheet(workbook, registration);
  if (!sheet) throw new ValidationError('Não encontrei a aba “' + registration.title + '”. Use a aba do modelo de cadastro.');
  const headers = new Map<string, number>();
  const headerLine = mapping?.header ?? 1;
  const header = sheet.getRow(headerLine);
  const identityPairs = mapping?.mode === 'update'
    ? mapping.identityPairs ?? (mapping.identityField && mapping.identityColumn
      ? [{ field: mapping.identityField, column: mapping.identityColumn }]
      : [])
    : [];
  const ignoredColumns: string[] = [];
  if (mapping) {
    for (const [key, index] of Object.entries(mapping.fields)) {
      const column = registration.columns.find(item => item.key === key);
      if (!column || !header.getCell(index).text.trim() || [...headers.values()].includes(index)) {
        throw new ValidationError('O assistente não conseguiu relacionar as colunas a um cadastro válido.');
      }
      headers.set(normalize(column.label), index);
    }
    if (mapping.mode === 'update' && (!identityPairs.length || identityPairs.some(({ field, column }) =>
      !registration.identityFields?.includes(field) || !header.getCell(column).text.trim() ||
      Object.entries(mapping.fields).some(([mappedField, mappedColumn]) => mappedColumn === column && mappedField !== field)))) {
      throw new ValidationError('A planilha precisa ter uma coluna que identifique registros existentes.');
    }
    const identityColumns = identityPairs.map(pair => pair.column);
    const mapped = new Set([...headers.values(), ...identityColumns]);
    header.eachCell((cell, index) => {
      if (!mapped.has(index) && cell.text.trim()) ignoredColumns.push(cell.text.trim().slice(0, 80));
    });
  } else {
    header.eachCell((cell, index) => {
      const name = normalize(cell.text);
      if (!name) return;
      if (headers.has(name) || !registration.columns.some(column => normalize(column.label) === name)) {
        throw new ValidationError('Use os nomes de coluna do modelo, sem repetições.');
      }
      headers.set(name, index);
    });
  }
  if (registration.columns.some(column => column.required && !headers.has(normalize(column.label)))) {
    throw new ValidationError('O cabeçalho precisa manter todos os campos obrigatórios do modelo.');
  }
  const rows: BatchRow[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();
  const dataRows = populatedSpreadsheetRows(sheet, { after: headerLine });
  const columnIndexes = new Set([...headers.values(), ...identityPairs.map(pair => pair.column)]);
  for (const row of dataRows) {
    const line = row.number;
    const data: Data = {};
    let unsupported = false;
    row.eachCell((cell, index) => {
      if (columnIndexes.has(index) && cell.type === ExcelJS.ValueType.Formula) unsupported = true;
      if (!mapping && cell.text.trim() && !columnIndexes.has(index)) unsupported = true;
    });
    if (unsupported) {
      errors.push({ line, message: 'Preencha apenas as colunas do modelo com valores, sem fórmulas.' });
      continue;
    }
    for (const column of registration.columns) {
      const index = headers.get(normalize(column.label));
      if (index === undefined) continue;
      const value = cellValue(row.getCell(index), column.kind);
      if (value !== undefined) data[column.key] = value;
    }
    if (!Object.keys(data).length && mapping?.mode !== 'update') {
      errors.push({ line, message: 'Linha preenchida sem dados nas colunas de cadastro identificadas.' });
      continue;
    }
    if (mapping?.mode === 'update') {
      const identityValues = Object.fromEntries(identityPairs.map(({ field, column }) => [field, row.getCell(column).text.trim()]));
      if (Object.values(identityValues).some(value => !value) || !Object.keys(data).length) {
        errors.push({ line, message: 'Preencha os dados para localizar o registro e ao menos um campo para alterar.' });
        continue;
      }
      rows.push({ line, data, identityValues });
      continue;
    }
    const checked = registration.operation.schemas.body!.safeParse(data);
    if (!checked.success) {
      errors.push({ line, message: checked.error.issues.map(issue => label(String(issue.path[0] ?? 'Dados')) + ': ' + issue.message).join(' ') });
      continue;
    }
    const fingerprint = normalize(JSON.stringify(checked.data));
    if (seen.has(fingerprint)) {
      errors.push({ line, message: 'Este registro aparece novamente na planilha.' });
      continue;
    }
    seen.add(fingerprint);
    rows.push({ line, data });
  }
  return { rows, errors, ignoredColumns };
}

export function createTabularRegistration(
  operations: ReadonlyMap<string, BusinessOperation>,
  call: (operation: BusinessOperation, params: Data, query: Data, data: Data, session: AgentSession) => Promise<unknown>,
) {
  const supported = new Map<string, Registration>();
  for (const operation of operations.values()) {
    const registration = registrationFor(operation);
    if (registration) supported.set(registration.resource, registration);
  }
  const updates = new Map<string, UpdateRegistration>();
  for (const operation of operations.values()) {
    const registration = updateable(operation, operations);
    if (registration) updates.set(registration.resource, registration);
  }
  const batches = new Map<string, Batch>();
  function refreshBatch(token: string, batch: Batch) {
    clearTimeout(batch.expiration);
    batch.expiresAt = Date.now() + BATCH_LIFETIME_MS;
    batch.expiration = setTimeout(() => batches.delete(token), BATCH_LIFETIME_MS);
    batch.expiration.unref();
  }

  function progress(batch: Batch): BatchProgress {
    const done = batch.cursor === batch.total;
    return { done, processed: batch.cursor, total: batch.total,
      created: batch.mode === 'create' ? batch.saved : 0, updated: batch.mode === 'update' ? batch.saved : 0,
      failed: batch.errors.length, errors: done ? batch.errors : [] };
  }

  async function advanceBatch(batch: Batch, registration: Registration, session: AgentSession) {
    const deadline = performance.now() + CHUNK_TIME_MS;
    const end = Math.min(batch.total, batch.cursor + MAX_CHUNK_ROWS);
    do {
      const row = batch.rows[batch.cursor]!;
      try {
        if (batch.mode === 'update' && row.target) {
          const current = await call((registration as UpdateRegistration).detail, { id: row.target.id }, {}, {}, session);
          const record = current && typeof current === 'object' ? current as Data : {};
          if (Object.entries(row.target.before).some(([field, value]) => record[field] !== value)) {
            throw new ConflictError('Este registro foi alterado desde a prévia. Analise a planilha novamente.');
          }
          await call(registration.operation, { id: row.target.id }, {}, row.data, session);
        } else {
          await call(registration.operation, {}, {}, row.data, session);
        }
        batch.saved++;
      } catch (error) {
        batch.errors.push({ line: row.line, message: error instanceof AppError && error.expose ? error.message : 'Erro ao salvar este registro.' });
      }
      batch.cursor++;
    } while (batch.cursor < end && performance.now() < deadline);
    if (batch.cursor === batch.total) batch.rows = [];
    return progress(batch);
  }
  function requireRegistration(resource: string, session: AgentSession) {
    const registration = supported.get(resource);
    if (!registration || !session.permissions.includes(registration.operation.permission)) {
      throw new ForbiddenError('Este cadastro não está disponível em planilha para a sua conta.');
    }
    return registration;
  }
  function requireUpdate(resource: string, session: AgentSession) {
    const registration = updates.get(resource);
    if (!registration || !session.permissions.includes(registration.operation.permission) ||
      !session.permissions.includes(registration.list.permission) || !session.permissions.includes(registration.detail.permission)) {
      throw new ForbiddenError('A consulta e a edição deste cadastro por planilha precisam estar disponíveis para sua conta.');
    }
    return registration;
  }
  return {
    catalog(session: AgentSession) {
      return [...supported.values()].filter(item => session.permissions.includes(item.operation.permission))
        .map(item => item.operation.key);
    },
    updateCatalog(session: AgentSession) {
      return [...updates.values()].filter(item => session.permissions.includes(item.operation.permission) &&
        session.permissions.includes(item.list.permission) && session.permissions.includes(item.detail.permission))
        .map(item => ({ resource: item.resource, title: item.title }));
    },
    async mappingCatalog(session: AgentSession, includeUpdates: boolean, onlyResource?: string) {
      const registrations = [...supported.values()].filter(item => session.permissions.includes(item.operation.permission))
        .map(({ resource, title, columns }) => ({
          resource, title, mode: 'create' as const, required: columns.filter(column => column.required).map(column => column.key),
          optional: columns.filter(column => !column.required).map(column => column.key),
        }));
      if (!includeUpdates) return registrations;
      const candidates = [...updates.values()].filter(item => (!onlyResource || item.resource === onlyResource) &&
        session.permissions.includes(item.operation.permission) &&
        session.permissions.includes(item.list.permission) && session.permissions.includes(item.detail.permission));
      const updateRegistrations = await Promise.all(candidates.map(async registration => {
        const pageSize = paginationFor(registration.list)?.pageSize ?? 200;
        const records = listRecords(await call(registration.list, {}, { page: 1, limit: pageSize }, {}, session));
        const identityFields = [...new Set([
          ...records.flatMap(record => Object.keys(record)
            .filter(key => !/senha|hash|token|secret|createdAt|createdBy|updatedAt|updatedBy|ativo|status/i.test(key) &&
              (typeof record[key] === 'string' || typeof record[key] === 'number'))),
          ...(supported.get(registration.resource)?.columns.map(column => column.key) ?? []),
        ])];
        registration.identityFields = identityFields;
        return identityFields.length ? {
          resource: registration.resource, title: registration.title, mode: 'update' as const,
          required: [], identity: identityFields, optional: registration.columns.map(column => column.key),
        } : null;
      }));
      return [...registrations, ...updateRegistrations.filter((item): item is NonNullable<typeof item> => item !== null)];
    },
    require: requireRegistration,
    detect(workbook: ExcelJS.Workbook) {
      return [...supported.values()].filter(registration => {
        const sheet = registrationSheet(workbook, registration);
        if (!sheet) return false;
        const headers = new Set<string>();
        sheet.getRow(1).eachCell(cell => headers.add(normalize(cell.text)));
        return registration.columns.every(column => !column.required || headers.has(normalize(column.label))) &&
          [...headers].every(name => registration.columns.some(column => normalize(column.label) === name));
      }).map(item => item.resource);
    },
    async preview(resource: string, file: File, session: AgentSession, workbook?: ExcelJS.Workbook, mapping?: RegistrationMapping) {
      const mode = mapping?.mode ?? 'create';
      const registration = mode === 'update' ? requireUpdate(resource, session) : requireRegistration(resource, session);
      const parsed = await parseRegistration(file, registration, workbook, mapping);
      const { errors, ignoredColumns } = parsed;
      let rows = parsed.rows;
      const rowCount = rows.length + errors.length;
      let unchanged = 0;
      let columns = registration.columns;
      if (mode === 'update' && rows.length) {
        const updateRegistration = registration as UpdateRegistration;
        const records = await listAllRecords(updateRegistration, call, session);
        const identityPairs = mapping?.identityPairs ?? (mapping?.identityField && mapping.identityColumn
          ? [{ field: mapping.identityField, column: mapping.identityColumn }]
          : []);
        if (!identityPairs.length || identityPairs.some(({ field }) => !updateRegistration.identityFields.includes(field))) {
          throw new ValidationError('Não identifiquei uma coluna do sistema para localizar os registros.');
        }
        const changes = prepareUpdates(rows, errors, records, identityPairs);
        rows = changes.changes.filter(row => {
          const checked = registration.operation.schemas.body!.safeParse(row.data);
          if (checked.success) return true;
          errors.push({ line: row.line, message: checked.error.issues.map(issue => label(String(issue.path[0] ?? 'Dados')) + ': ' + issue.message).join(' ') });
          return false;
        });
        unchanged = changes.unchanged;
        const fieldsChanged = new Set(rows.flatMap(row => Object.keys(row.data)));
        const sampleRecord = records[0] ?? {};
        const identityDisplayField = ['nome', 'titulo', 'razaoSocial', 'razao_social', 'descricao']
          .find(field => typeof sampleRecord[field] === 'string');
        columns = [
          { key: 'Registro', label: 'Registro', kind: 'string', required: false },
          ...(identityDisplayField && !fieldsChanged.has(identityDisplayField)
            ? [{ key: identityDisplayField, label: label(identityDisplayField), kind: 'string' as const, required: false }]
            : []),
          ...updateRegistration.columns.filter(column => fieldsChanged.has(column.key)),
        ];
      }
      let token: string | null = null;
      if (rows.length) {
        const key = randomUUID();
        const batch = { resource, rows, mode, userId: session.userId, sessionId: session.sessionId,
          expiresAt: 0, cursor: 0, total: rows.length, saved: 0, errors: errors.slice() };
        batches.set(key, batch);
        refreshBatch(key, batch);
        token = key;
      }
      return {
        token, mode, unchanged, fileName: file.name.slice(0, 180), title: registration.title, columns: columns.map(column => column.label),
        rowCount, validCount: rows.length,
        rows: rows.slice(0, PREVIEW_ROWS).map(row => ({ line: row.line, values: columns.map(column => String((row.display ?? row.data)[column.key] ?? '')) })),
        errors, ignoredColumns,
      };
    },
    async confirm(resource: string, token: string, session: AgentSession) {
      const batch = batches.get(token);
      if (!batch || batch.expiresAt <= Date.now() || batch.resource !== resource) {
        throw new ConflictError('A prévia expirou. Consulte os cadastros já salvos antes de enviar o arquivo novamente.');
      }
      if (batch.userId !== session.userId || batch.sessionId !== session.sessionId) throw new ForbiddenError('A prévia pertence a outra sessão.');
      const registration = batch.mode === 'update' ? requireUpdate(resource, session) : requireRegistration(resource, session);
      if (batch.cursor === batch.total) return progress(batch);
      if (batch.inFlight) return batch.inFlight;
      refreshBatch(token, batch);
      batch.inFlight = advanceBatch(batch, registration, session).finally(() => { batch.inFlight = undefined; });
      return batch.inFlight;
    },
  };
}
