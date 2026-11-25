import { basename, resolve } from 'node:path';

// Deliberately points the local API at the persistent test database, never the
// default application database. Secrets and port still come from .env.
const configured = './.data/locacoes-qa.sqlite';
if (!/(test|teste|qa|homolog)/i.test(basename(configured))) {
  throw new Error(`API QA recusada: DATABASE_PATH precisa identificar uma base de teste (${configured}).`);
}
process.env.DATABASE_PATH = resolve(configured);
process.env.APP_ENV = 'test';
process.env.UPLOADS_PATH = resolve('./.data/uploads-qa');
await import('../server/index.ts');
