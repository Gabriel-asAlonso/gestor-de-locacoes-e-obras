import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.APP_ENV ||= 'test';
process.env.LOG_LEVEL ||= 'error';
process.env.JWT_SECRET ||= 'test-access-secret-0123456789abcdef-xyz';
process.env.JWT_REFRESH_SECRET ||= 'test-refresh-secret-0123456789abcdef-xyz';
process.env.DATABASE_PATH = join(tmpdir(), `locacoes-dbtest-${randomUUID()}.sqlite`);

const { migrate, migrationFiles } = await import('../../db/migrations.ts');
const { openSqlite } = await import('../../db/local.ts');
const { pingDatabase, assertSchemaReady } = await import('../../server/database/connection.ts');

function applyMigrationPrefix(sqlite, count) {
  const files = migrationFiles().slice(0, count);
  sqlite.exec('BEGIN IMMEDIATE; CREATE TABLE __drizzle_migrations (id INTEGER PRIMARY KEY, tag TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, created_at INTEGER NOT NULL)');
  try {
    for (const file of files) {
      for (const statement of file.content.split('--> statement-breakpoint').filter(value => value.trim())) sqlite.exec(statement);
      sqlite.prepare('INSERT INTO __drizzle_migrations(id,tag,hash,created_at) VALUES(?,?,?,?)').run(file.idx, file.tag, file.hash, file.when);
    }
    sqlite.exec('COMMIT');
  } catch (error) {
    if (sqlite.isTransaction) sqlite.exec('ROLLBACK');
    throw error;
  }
}

test('banco vazio: assertSchemaReady falha claramente (migrations não aplicadas)', async () => {
  await assert.rejects(() => assertSchemaReady(), /migrations|usuarios/i);
});

test('backend recusa banco parado na migration 0013', async () => {
  const sqlite = openSqlite();
  try {
    applyMigrationPrefix(sqlite, 14);
    const tables = sqlite
      .prepare("SELECT count(*) AS n FROM sqlite_schema WHERE type='table' AND substr(name,1,2)!='__' AND substr(name,1,7)!='sqlite_'")
      .get();
    assert.equal(tables.n, 39);
  } finally {
    sqlite.close();
  }
  await assert.rejects(() => assertSchemaReady(), /migrations pendentes/i);
});

test('migrations pendentes atualizam 0013 até o schema atual', () => {
  const sqlite = openSqlite();
  try {
    assert.deepEqual(migrate(sqlite), ['0014_migracao_pendencias', '0015_reforcos_integridade_incrementais', '0016_greedy_shooting_star', '0017_gestor_e_master_unico', '0018_senha_provisoria', '0019_fornecedor_telefone', '0020_obras_pagamentos_referencias', '0021_chief_saracen', '0022_email_preferences', '0023_steep_lord_hawal', '0024_rateio_monthly_closures', '0025_assistente_solicitacoes', '0026_shallow_warbird', '0027_amused_ares', '0028_chubby_silverclaw']);
    const tables = sqlite
      .prepare("SELECT count(*) AS n FROM sqlite_schema WHERE type='table' AND substr(name,1,2)!='__' AND substr(name,1,7)!='sqlite_'")
      .get();
    assert.equal(tables.n, 49);
  } finally {
    sqlite.close();
  }
});

test('após migrations: conexão responde e schema está pronto', async () => {
  assert.equal(await pingDatabase(), true);
  await assert.doesNotReject(() => assertSchemaReady());
});
