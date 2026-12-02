#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import {
  appendFileSync, createReadStream, createWriteStream, linkSync, mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { experimental_readRawConfig } from 'wrangler';

const ROOT = new URL('../', import.meta.url);
const CONFIG = fileURLToPath(new URL('wrangler.jsonc', ROOT));
const USAGE = 'Usage: node scripts/backup.mjs (--local | --env <name>) [--out dir]';
const SCHEMA = `SELECT type, name, sql FROM sqlite_schema WHERE sql IS NOT NULL
  AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' ORDER BY rowid`;

function wrangler(action, binding, flags, args, staging) {
  try {
    return execFileSync('npx', ['wrangler', 'd1', action, binding, ...flags, '--config', CONFIG, ...args], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, WRANGLER_LOG_PATH: join(staging, 'wrangler.log') },
    });
  } catch {
    // Wrangler's export output may include a signed URL for the backup.
    throw new Error(`Wrangler ${action} failed for ${binding}. Check the target and Cloudflare credentials.`);
  }
}

async function exportDatabase(binding, flags, dir, output) {
  const [result] = JSON.parse(wrangler('execute', binding, flags, ['--json', '--command', SCHEMA], dir));
  if (result?.success !== true || !Array.isArray(result.results)) throw new Error(`Could not read the ${binding} schema.`);
  const schema = result.results;
  const virtualTables = schema.filter(({ sql }) => /^CREATE VIRTUAL TABLE\b/i.test(sql));
  const raw = join(dir, 'export.sql');
  const exportArgs = ['--output', raw, '--skip-confirmation'];
  if (!virtualTables.length) {
    wrangler('export', binding, flags, exportArgs, dir);
    linkSync(raw, output);
    return;
  }

  // Export the source data and rebuild the derived FTS index after import.
  if (virtualTables.length !== 1 || virtualTables[0].name !== 'items_fts') {
    throw new Error(`Unsupported virtual tables in ${binding}.`);
  }
  const tables = schema.filter(({ type, name }) => type === 'table' && !name.startsWith('items_fts_'));
  const dataTables = tables.filter(({ name }) => name !== 'items_fts');
  const tableArgs = dataTables.flatMap(({ name }) => ['--table', name]);
  wrangler('export', binding, flags, [...exportArgs, '--no-schema', ...tableArgs], dir);

  const dump = join(dir, 'restore.sql');
  const definitions = tables.map(({ sql }) => `${sql};\n`).join('');
  const remaining = schema.filter(({ type }) => type !== 'table').map(({ sql }) => `${sql};\n`).join('');
  writeFileSync(dump, `PRAGMA defer_foreign_keys=ON;\n${definitions}`, { mode: 0o600, flag: 'wx' });
  await pipeline(createReadStream(raw), createWriteStream(dump, { flags: 'a' }));
  appendFileSync(dump, `\n${remaining}INSERT INTO items_fts(items_fts) VALUES ('rebuild');\n`);
  linkSync(dump, output);
}

async function main() {
  const { values: { local = false, env, out = 'backups' } } = parseArgs({ options: {
    local: { type: 'boolean' }, env: { type: 'string' }, out: { type: 'string' },
  } });
  if (local === (env !== undefined) || !out) throw new Error(USAGE);
  const { rawConfig } = experimental_readRawConfig({ config: CONFIG });
  const target = local ? rawConfig : Object.hasOwn(rawConfig.env ?? {}, env) ? rawConfig.env[env] : undefined;
  if (!target?.d1_databases?.some(({ binding }) => binding === 'DB')) throw new Error('Target has no configured DB binding.');

  process.umask(0o077);
  const directory = resolve(out);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const timestamp = new Date().toISOString().replaceAll(':', '-');
  const flags = local ? ['--local'] : ['--remote', '--env', env];
  for (const binding of ['DB', 'MEDIA_DB']) {
    if (!target.d1_databases.some((database) => database.binding === binding)) continue;
    const suffix = binding === 'MEDIA_DB' ? '-media' : '';
    const output = join(directory, `findme-${local ? 'local' : env}-${timestamp}${suffix}.sql`);
    const staging = mkdtempSync(join(directory, '.findme-'));
    try {
      await exportDatabase(binding, flags, staging, output);
      process.stdout.write(`Saved ${output}\n`);
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
