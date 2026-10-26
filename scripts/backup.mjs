/**
 * Online backup of the SQLite database and the uploads directory.
 *
 * `VACUUM INTO` writes a consistent snapshot even while the API is serving (WAL mode),
 * which a plain file copy cannot guarantee. The snapshot is integrity-checked before the
 * backup is kept. Uploads are copied next to it and the pair is packed into one .tar.gz,
 * so database and files are always restored from the same point in time.
 *
 * Usage (production reads the same env file as the API):
 *   node --env-file=/etc/locacoes/locacoes.env scripts/backup.mjs
 * Settings: DATABASE_PATH, UPLOADS_PATH, BACKUP_DIR (default ./.data/backups),
 * BACKUP_RETENTION_DAYS (default 30).
 */
import { DatabaseSync } from 'node:sqlite';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const databasePath = resolve(process.env.DATABASE_PATH || './.data/locacoes.sqlite');
const uploadsPath = resolve(process.env.UPLOADS_PATH || './.data/uploads');
const backupDir = resolve(process.env.BACKUP_DIR || './.data/backups');
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS || 30);

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const name = `locacoes-${stamp}`;
const workDir = join(backupDir, name);
const archive = `${workDir}.tar.gz`;

try {
  if (!existsSync(databasePath)) throw new Error(`Banco não encontrado: ${databasePath}`);
  if (!Number.isInteger(retentionDays) || retentionDays < 1) throw new Error('BACKUP_RETENTION_DAYS deve ser um inteiro positivo.');
  mkdirSync(workDir, { recursive: true });

  const snapshot = join(workDir, 'locacoes.sqlite');
  const source = new DatabaseSync(databasePath, { readOnly: true });
  try {
    source.exec('PRAGMA busy_timeout=5000');
    source.prepare('VACUUM INTO ?').run(snapshot);
  } finally {
    source.close();
  }

  const copy = new DatabaseSync(snapshot, { readOnly: true });
  try {
    const integrity = String(copy.prepare('PRAGMA integrity_check').get()?.['integrity_check']);
    if (integrity !== 'ok') throw new Error(`Cópia do banco reprovada na verificação de integridade: ${integrity}`);
  } finally {
    copy.close();
  }

  if (existsSync(uploadsPath)) cpSync(uploadsPath, join(workDir, 'uploads'), { recursive: true });
  execFileSync('tar', ['-czf', `${name}.tar.gz`, name], { cwd: backupDir });
  rmSync(workDir, { recursive: true, force: true });

  const cutoff = Date.now() - retentionDays * 86_400_000;
  let removed = 0;
  for (const entry of readdirSync(backupDir)) {
    if (!/^locacoes-\d{8}-\d{6}\.tar\.gz$/.test(entry)) continue;
    const path = join(backupDir, entry);
    if (statSync(path).mtimeMs < cutoff) { rmSync(path); removed += 1; }
  }

  console.log(JSON.stringify({ backup: archive, bytes: statSync(archive).size, removidos: removed }));
} catch (error) {
  rmSync(workDir, { recursive: true, force: true });
  console.error(`Backup falhou: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
