#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { experimental_readRawConfig } from 'wrangler';

const ROOT = new URL('../', import.meta.url);
const CONFIG = fileURLToPath(new URL('wrangler.jsonc', ROOT));
const USAGE = 'Usage: node scripts/restore.mjs (--local | --env <name>) --file <backup.sql> [--db DB|MEDIA_DB] [--i-understand]';
const CHECK_EMPTY = `SELECT 1 AS present FROM sqlite_schema
  WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' LIMIT 1`;

function execute(binding, flags, args) {
  return execFileSync('npx', ['wrangler', 'd1', 'execute', binding, ...flags, '--config', CONFIG, ...args], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

async function confirmNonempty(target) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error(`Target ${target} has an existing schema. Confirmation requires a TTY.`);
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const cancellation = new AbortController();
  prompt.on('close', () => cancellation.abort());
  prompt.on('SIGINT', () => prompt.close());
  try {
    const answer = await prompt.question(`Target ${target} has an existing schema. Type ${target} to proceed: `,
      { signal: cancellation.signal });
    if (answer !== target) throw new Error('Restore confirmation did not match.');
  } finally {
    prompt.close();
  }
}

async function main() {
  const { values: { local = false, env, file, db = 'DB', 'i-understand': understand } } = parseArgs({ options: {
    local: { type: 'boolean' }, env: { type: 'string' }, file: { type: 'string' },
    db: { type: 'string' }, 'i-understand': { type: 'boolean' },
  } });
  if (local === (env !== undefined) || !file || !['DB', 'MEDIA_DB'].includes(db)) throw new Error(USAGE);
  if (env === 'production' && !understand) throw new Error('Production restores require --i-understand.');

  const { rawConfig } = experimental_readRawConfig({ config: CONFIG });
  const target = local ? rawConfig : Object.hasOwn(rawConfig.env ?? {}, env) ? rawConfig.env[env] : undefined;
  if (!target?.d1_databases?.some(({ binding }) => binding === db)) throw new Error(`Target has no configured ${db} binding.`);
  const backup = resolve(file);
  const stat = statSync(backup, { throwIfNoEntry: false });
  if (!stat?.isFile() || !stat.size) throw new Error('Provide a nonempty SQL backup file.');

  const destination = `${local ? 'local' : env}/${db}`;
  const flags = local ? ['--local'] : ['--remote', '--env', env];
  let result;
  try {
    [result] = JSON.parse(execute(db, flags, ['--json', '--command', CHECK_EMPTY]));
  } catch {
    throw new Error(`Could not verify that ${destination} is empty.`);
  }
  if (result?.success !== true || !Array.isArray(result.results)) throw new Error(`Could not verify that ${destination} is empty.`);
  if (result.results.length) await confirmNonempty(destination);

  try {
    execute(db, flags, ['--file', backup, '--yes']);
  } catch {
    throw new Error(`Restore failed for ${destination}. Check the SQL file and target schema.`);
  }
  process.stdout.write(`Restored ${destination}.\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
