/**
 * Gera um ZIP reproduzível exclusivamente a partir do commit atual.
 * Recusa árvore suja e valida a lista final para impedir material local.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

function git(args, options = {}) {
  const result = spawnSync('git', args, {
    cwd: projectRoot,
    encoding: options.encoding ?? 'utf8',
    input: options.input,
    maxBuffer: 20 * 1024 * 1024,
  });
  if (result.status !== 0) {
    const detail = String(result.stderr || result.stdout || '').trim();
    throw new Error(`git ${args.join(' ')} falhou${detail ? `: ${detail}` : '.'}`);
  }
  return String(result.stdout ?? '').trim();
}

const status = git(['status', '--porcelain', '--untracked-files=all']);
if (status) throw new Error('A árvore de trabalho não está limpa. Faça commit ou descarte conscientemente as alterações antes de empacotar.');

const version = JSON.parse(git(['show', 'HEAD:package.json'])).version;
const revision = git(['rev-parse', '--short=12', 'HEAD']);
const outputDir = resolve(projectRoot, 'outputs');
const outputPath = resolve(outputDir, `locacoes-recebiveis-modulo-1-${version}-${revision}.zip`);
mkdirSync(outputDir, { recursive: true });
rmSync(outputPath, { force: true });

git(['archive', '--format=zip', `--output=${outputPath}`, '--prefix=locacoes-recebiveis-modulo-1/', 'HEAD']);

// `git archive` aplica export-ignore. A listagem do ZIP confirma o resultado real,
// sem confiar apenas no .gitignore ou em uma lista paralela de arquivos.
const archiveListResult = spawnSync('tar', ['-tf', outputPath], {
  cwd: projectRoot,
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
});
if (archiveListResult.status !== 0) {
  rmSync(outputPath, { force: true });
  throw new Error('Não foi possível conferir o conteúdo do ZIP gerado com `tar -tf`.');
}

const entries = String(archiveListResult.stdout).split(/\r?\n/).filter(Boolean);
const forbidden = entries.filter((entry) => {
  const hasPrivateEnv = /(?:^|\/)\.env(?!\.example(?:\/|$))(?:[./]|$)/i.test(entry);
  const hasForbiddenPath = /(?:^|\/)(?:\.git(?:\/|$)|\.data(?:\/|$)|node_modules(?:\/|$)|migracao\/dados(?:\/|$)|\.claude(?:\/|$)|\.openai(?:\/|$)|\.vinext(?:\/|$)|dist(?:\/|$)|\.wrangler(?:\/|$)|\.sites-runtime(?:\/|$)|outputs(?:\/|$)|work(?:\/|$))/i.test(entry);
  const hasSensitiveExtension = /\.(?:sqlite|sqlite-shm|sqlite-wal|db|pem|key|p12|pfx)$/i.test(entry);
  return hasPrivateEnv || hasForbiddenPath || hasSensitiveExtension;
});
if (forbidden.length) {
  rmSync(outputPath, { force: true });
  throw new Error(`Pacote recusado; conteúdo proibido encontrado: ${forbidden.slice(0, 10).join(', ')}`);
}

console.log(JSON.stringify({
  package: basename(outputPath),
  path: outputPath,
  revision,
  entries: entries.length,
}, null, 2));

