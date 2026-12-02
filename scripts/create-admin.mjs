#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pbkdf2Sync, timingSafeEqual, webcrypto } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ITERATIONS = 100_000;
const USAGE = 'Usage: node scripts/create-admin.mjs (--local | --env <name>) --username <u>';
const ROOT = new URL('../', import.meta.url);

async function hashPassword(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const params = { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS };
  const hash = await webcrypto.subtle.deriveBits(params, key, 256);
  return `pbkdf2-sha256$${ITERATIONS}$${Buffer.from(salt).toString('base64')}$${Buffer.from(hash).toString('base64')}`;
}

async function selfTest() {
  const sample = 'PBKDF2 self-test — пример';
  const [algorithm, iterations, encodedSalt, encodedHash] = (await hashPassword(sample)).split('$');
  const salt = Buffer.from(encodedSalt, 'base64');
  const hash = Buffer.from(encodedHash, 'base64');
  assert.ok(algorithm === 'pbkdf2-sha256' && iterations === '100000' && salt.length === 16 && hash.length === 32);
  assert.ok(timingSafeEqual(pbkdf2Sync(sample, salt, Number(iterations), 32, 'sha256'), hash));
  assert.ok(!timingSafeEqual(pbkdf2Sync(sample + '!', salt, Number(iterations), 32, 'sha256'), hash));
  process.stdout.write('Admin password hash self-test passed.\n');
}

async function readPassword() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Password entry requires a TTY.');
  const output = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const prompt = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  prompt.on('SIGINT', () => prompt.close());

  function ask(label) {
    process.stdout.write(label);
    return new Promise((resolve, reject) => {
      const cancel = () => reject(new Error('Password entry cancelled.'));
      prompt.once('close', cancel);
      prompt.question('', (answer) => {
        prompt.removeListener('close', cancel);
        resolve(answer);
      });
    }).finally(() => process.stdout.write('\n'));
  }

  try {
    const password = await ask('Password: ');
    if (password.length < 12 || password.length > 200) throw new Error('Use 12–200 characters.');
    if (await ask('Confirm password: ') !== password) throw new Error('Passwords do not match.');
    return password;
  } finally {
    prompt.close();
  }
}

const quote = (value) => `'${value.replaceAll("'", "''")}'`;

async function main() {
  if (process.argv.length === 3 && process.argv[2] === '--self-test') return selfTest();
  const { values: { local = false, env, username: input } } = parseArgs({ options: {
    local: { type: 'boolean' }, env: { type: 'string' }, username: { type: 'string' },
  } });
  const username = input?.trim();
  if (local === (env !== undefined) || !username || username.length < 3 || username.length > 40 ||
      /[\u0000-\u001f\u007f]/u.test(username)) throw new Error(USAGE);

  const { experimental_readRawConfig } = await import('wrangler');
  const config = new URL('wrangler.jsonc', ROOT);
  const { rawConfig } = experimental_readRawConfig({ config: fileURLToPath(config) });
  const target = local ? rawConfig : Object.hasOwn(rawConfig.env ?? {}, env) ? rawConfig.env[env] : undefined;
  if (!target?.d1_databases?.some(({ binding }) => binding === 'DB')) throw new Error('Target has no configured DB binding.');

  const hash = await hashPassword(await readPassword());
  const dir = mkdtempSync(join(tmpdir(), 'findme-admin-'));
  const file = join(dir, 'admin.sql');
  try {
    writeFileSync(file, `INSERT INTO admin_users (username, password_hash) VALUES (${quote(username)}, ${quote(hash)});\n`,
      { mode: 0o600, flag: 'wx' });
    const flags = local ? ['--local'] : ['--remote', '--env', env];
    try {
      execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', ...flags, '--config', fileURLToPath(config), '--file', file, '--yes'], {
        cwd: ROOT, stdio: 'ignore', env: { ...process.env, WRANGLER_LOG_PATH: join(dir, 'wrangler.log') },
      });
    } catch {
      throw new Error('Admin creation failed. Check the database configuration, migrations, and username availability.');
    }
    process.stdout.write(`Admin created in ${local ? 'local' : env}.\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
