import { readFile, access, open, rename } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { updateProfileFile } from './recovery-environment.mjs';
import { verifyRuntimeAccess } from './recovery-commission.mjs';
export function canonicalDatabaseUrl(text) {
  let raw = text.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim();
  if (!raw) throw Error('CANONICAL_DATABASE_URL_MISSING');
  if (raw.startsWith('"') || raw.startsWith("'")) {
    if (raw.length < 3 || raw.at(-1) !== raw[0])
      throw Error('CANONICAL_DATABASE_URL_INVALID');
    raw = raw.slice(1, -1);
  }
  try {
    return new URL(raw);
  } catch {
    throw Error('CANONICAL_DATABASE_URL_INVALID');
  }
}
export async function prepareRuntime(
  config,
  {
    runtimeDir = '/runtime',
    stateDir = '/state',
    verify = verifyRuntimeAccess,
  } = {},
) {
  let state;
  try {
    state = JSON.parse(await readFile(join(stateDir, 'state.json'), 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw Error('RECOVERY_STATE_INVALID');
    let initialized = false;
    try {
      await access(join(stateDir, 'initialized'));
      initialized = true;
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    if (initialized) throw Error('RECOVERY_STATE_MISSING');
    state = { primary: config.initialPrimary, epoch: 0 };
  }
  if (
    !['nas', 'supabase'].includes(state.primary) ||
    !Number.isSafeInteger(state.epoch) ||
    state.epoch < 0 ||
    state.pending ||
    state.blocked
  )
    throw Error('RECOVERY_STATE_NOT_READY');
  const target = { ...config.profiles[state.primary], provider: state.primary };
  const runtimePath = join(runtimeDir, '.env.production'),
    opsPath = join(runtimeDir, '.env.ops.production');
  const runtime = await readFile(runtimePath, 'utf8');
  const u = canonicalDatabaseUrl(runtime),
    expected = new URL(target.url);
  // Supabase's existing transaction/session pooler ports identify the same database.
  if (
    u.hostname !== expected.hostname ||
    u.pathname !== expected.pathname ||
    (state.primary === 'nas' && u.port !== expected.port) ||
    (state.primary === 'supabase' &&
      !['5432', '6543'].includes(u.port || '5432'))
  )
    throw Error('CANONICAL_DATABASE_PROFILE_MISMATCH');
  if (
    typeof config.controlSecret !== 'string' ||
    config.controlSecret.length < 32
  )
    throw Error('CONTROL_SECRET_REQUIRED');
  await verify(target);
  let ops;
  try {
    ops = await readFile(opsPath, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    ops = runtime;
  }
  let patched = updateProfileFile(runtime, target, 'runtime');
  const control = {
    DATABASE_RECOVERY_CONTROL_URL: 'http://database-recovery:8088',
    DATABASE_RECOVERY_CONTROL_SECRET: config.controlSecret,
    DATABASE_RECOVERY_OPERATOR_URL:
      'https://admin.vinticwatches.vn/recovery/database/',
  };
  for (const [key, value] of Object.entries(control)) {
    if (/[\r\n\0]/.test(value)) throw Error('INVALID_CONTROL_CONFIG');
    const pattern = new RegExp('^' + key + '=.*$', 'm');
    patched = pattern.test(patched)
      ? patched.replace(pattern, () => key + '=' + value)
      : patched.trimEnd() + '\n' + key + '=' + value + '\n';
  }
  const nextOps = updateProfileFile(ops, target, 'ops')
    .split(/\r?\n/)
    .filter(
      (v) =>
        !v.startsWith('DATABASE_RECOVERY_CONTROL_') &&
        !v.startsWith('DATABASE_RECOVERY_OPERATOR_URL='),
    )
    .join('\n');
  const stamp = randomBytes(8).toString('hex');
  async function durable(path, text, flags = 'wx') {
    const file = await open(path, flags, 0o600);
    try {
      await file.writeFile(text);
      await file.sync();
    } finally {
      await file.close();
    }
  }
  // Private snapshots are retained; a partial write is safe to retry for the same primary.
  await durable(
    join(stateDir, 'runtime-before-release-' + stamp + '.env'),
    runtime,
  );
  await durable(join(stateDir, 'ops-before-release-' + stamp + '.env'), ops);
  for (const [path, text] of [
    [opsPath, nextOps],
    [runtimePath, patched],
  ]) {
    const temp = path + '.' + stamp + '.tmp';
    await durable(temp, text);
    await rename(temp, path);
    const d = await open(dirname(path), 'r');
    try {
      await d.sync();
    } finally {
      await d.close();
    }
  }
  return { provider: state.primary, epoch: state.epoch };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const config = JSON.parse(
      await readFile('/private/recovery.private.json', 'utf8'),
    );
    const result = await prepareRuntime(config);
    console.log(JSON.stringify({ runtimePrepared: true, ...result }));
  } catch (e) {
    console.error(
      /^[A-Z_]+$/.test(e.message) ? e.message : 'RUNTIME_PREPARATION_FAILED',
    );
    process.exitCode = 1;
  }
}
