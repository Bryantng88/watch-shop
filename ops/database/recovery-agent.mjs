import http from 'node:http';
import {
  operatorAuthorized,
  operatorOriginAllowed,
} from './recovery-operator-policy.mjs';
import { mkdir, readFile, open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { backup, atomicJson } from './recovery-backup.mjs';
import { authenticate, validateRequest } from './recovery-policy.mjs';
import {
  preflight,
  restoreDrill,
  switchPrimary,
  recoveryPreflight,
  recoverSupabase,
} from './recovery-transfer.mjs';

let config;
try {
  config = JSON.parse(
    await readFile(
      process.env.RECOVERY_CONFIG_FILE || '/run/secrets/recovery.json',
      'utf8',
    ),
  );
} catch {
  throw Error('RECOVERY_PRIVATE_CONFIG_INVALID');
}
if (
  !['nas', 'supabase'].includes(config.initialPrimary) ||
  typeof config.controlSecret !== 'string' ||
  config.controlSecret.length < 32
)
  throw Error('RECOVERY_CONFIGURATION_REQUIRED');
config.maintenanceDir = process.env.RECOVERY_MAINTENANCE_DIR || '/maintenance';
await mkdir(config.maintenanceDir, { recursive: true, mode: 0o755 });
config.stateDir = process.env.RECOVERY_STATE_DIR || '/state';
config.backupDir = process.env.RECOVERY_BACKUP_DIR || '/backups';
await mkdir(config.stateDir, { recursive: true, mode: 0o700 });
await mkdir(config.backupDir, { recursive: true, mode: 0o700 });
const lock = await open(join(config.stateDir, 'agent.lock'), 'wx', 0o600).catch(
  () => {
    throw Error('RECOVERY_AGENT_ALREADY_LOCKED_OPERATOR_INSPECTION_REQUIRED');
  },
);
const path = join(config.stateDir, 'state.json');
let state;
try {
  state = JSON.parse(await readFile(path, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw Error('RECOVERY_STATE_INVALID');
  try {
    await readFile(join(config.stateDir, 'initialized'));
    throw Error('RECOVERY_STATE_MISSING');
  } catch (markerError) {
    if (markerError.code !== 'ENOENT') throw markerError;
  }
  state = {
    version: 1,
    primary: config.initialPrimary,
    epoch: 0,
    pending: null,
    history: [],
  };
}
if (state.pending) {
  state.blocked = true;
  state.history.unshift({
    ...state.pending,
    status: 'interrupted',
    completedAt: new Date().toISOString(),
  });
  state.pending = null;
}
if (
  state.version !== 1 ||
  !['nas', 'supabase'].includes(state.primary) ||
  !Number.isSafeInteger(state.epoch) ||
  state.epoch < 0 ||
  !Array.isArray(state.history)
)
  throw Error('RECOVERY_STATE_INVALID');
const save = () => atomicJson(path, state);
await save();
await atomicJson(join(config.stateDir, 'initialized'), { version: 1 });
function publicState() {
  return {
    primary: state.primary,
    epoch: state.epoch,
    pending: state.pending,
    blocked: !!state.blocked,
    backup: state.backup
      ? {
          id: state.backup.id,
          provider: state.backup.provider,
          beganAt: state.backup.beganAt,
          snapshotCompletedAt: state.backup.snapshotCompletedAt,
        }
      : null,
    drill: state.drill || null,
    verifiedBackup: state.verifiedBackup || null,
    preflight: state.preflight || null,
    history: state.history.slice(0, 20),
    transfer: state.transfer
      ? {
          phase: state.transfer.phase,
          from: state.transfer.from,
          to: state.transfer.to,
          openedWrites: state.transfer.openedWrites,
        }
      : null,
  };
}
let busy = false,
  stopping = false;
async function execute(job) {
  try {
    let result;
    if (job.action === 'backup') {
      result = await backup(config, job.provider, config.backupDir);
      state.backup = result;
      state.preflight = null;
    }
    if (job.action === 'drill') {
      result = await restoreDrill(config, job.backupId, config.backupDir);
      state.drill = result;
      state.verifiedBackup = result.backup;
      state.preflight = null;
    }
    if (job.action === 'preflight') {
      result = await preflight(config, state);
      state.preflight = {
        ...result,
        provider: job.provider,
        epoch: state.epoch,
      };
    }
    if (job.action === 'preflight-recovery') {
      result = await recoveryPreflight(config, state, job.backupId);
      state.preflight = { ...result, provider: 'supabase', epoch: state.epoch };
    }
    if (job.action === 'recover')
      result = await recoverSupabase(config, state, job, save);
    if (job.action === 'switch')
      result = await switchPrimary(config, state, job, save);
    nextAutomaticAttempt = 0;
    state.history.unshift({
      ...job,
      status: 'succeeded',
      completedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (['switch', 'recover'].includes(job.action)) state.blocked = true;
    const code = /^[A-Z_]+$/.test(error.message)
      ? error.message
      : 'RECOVERY_OPERATION_FAILED';
    state.history.unshift({
      ...job,
      status: 'failed',
      code,
      completedAt: new Date().toISOString(),
    });
  } finally {
    state.history = state.history.slice(0, 100);
    state.pending = null;
    await save();
    busy = false;
    if (stopping) await closeAgent();
  }
}
const interval = Number(config.backupIntervalMinutes || 60);
if (!Number.isInteger(interval) || interval < 15 || interval > 1440)
  throw Error('INVALID_BACKUP_INTERVAL');
let nextAutomaticAttempt = 0;
const scheduler = setInterval(async () => {
  if (
    stopping ||
    busy ||
    state.pending ||
    state.blocked ||
    Date.now() < nextAutomaticAttempt
  )
    return;
  const age =
    state.backup?.provider === state.primary
      ? Date.now() - Date.parse(state.backup.beganAt)
      : Infinity;
  const action =
    age >= interval * 60000
      ? 'backup'
      : state.backup && state.drill?.backupId !== state.backup.id
        ? 'drill'
        : null;
  if (!action) return;
  const job = {
    id: randomUUID(),
    actor: 'scheduled',
    action,
    provider: state.primary,
    epoch: state.epoch,
    startedAt: new Date().toISOString(),
    ...(action === 'drill' ? { backupId: state.backup.id } : {}),
  };
  busy = true;
  state.pending = job;
  nextAutomaticAttempt = Date.now() + 15 * 60000;
  try {
    await save();
    await execute(job);
  } catch {
    state.blocked = true;
    console.error('RECOVERY_SCHEDULE_STATE_FAILED');
  }
}, 15000);
const failures = new Map();
const server = http.createServer(async (req, res) => {
  const reply = (status, body) => {
    res.writeHead(status, {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    });
    res.end(JSON.stringify(body));
  };

  const operatorPath = req.url?.startsWith('/recovery/database/');
  if (
    operatorPath &&
    config.operatorSecretHash &&
    req.method === 'GET' &&
    [
      '/recovery/database/',
      '/recovery/database/app.js',
      '/recovery/database/global.css',
    ].includes(req.url)
  ) {
    const file = req.url.endsWith('app.js')
      ? 'app.js'
      : req.url.endsWith('global.css')
        ? 'global.css'
        : null;
    if (!file) {
      res.writeHead(200, {
        'content-type': 'text/html;charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy':
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
      });
      return res.end(
        '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Phục hồi database</title><link rel="stylesheet" href="/recovery/database/global.css"></head><body style="margin:0;background:white"><div id="root"></div><script src="/recovery/database/app.js"></script></body></html>',
      );
    }
    try {
      const bytes = await readFile(join('/recovery-ui', file));
      res.writeHead(200, {
        'content-type':
          file === 'app.js'
            ? 'text/javascript;charset=utf-8'
            : 'text/css;charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      return res.end(bytes);
    } catch {
      return reply(503, { error: 'OPERATOR_UI_UNAVAILABLE' });
    }
  }
  const operator =
    operatorPath &&
    operatorAuthorized(
      req.headers['x-recovery-operator-key'],
      config.operatorSecretHash,
    );
  if (operatorPath) {
    const address = req.socket.remoteAddress || 'proxy',
      entry = failures.get(address);
    if (entry && entry.until > Date.now() && entry.count >= 10)
      return reply(429, { error: 'TOO_MANY_ATTEMPTS' });
    if (!operator) {
      if (failures.size > 1024) failures.clear();
      failures.set(address, {
        count: entry?.until > Date.now() ? entry.count + 1 : 1,
        until: Date.now() + 60000,
      });
      return reply(401, { error: 'Mã phục hồi không hợp lệ.' });
    }
    failures.delete(address);
    if (
      req.method === 'POST' &&
      !operatorOriginAllowed(req.headers.origin, config.operatorOrigin)
    )
      return reply(403, { error: 'INVALID_OPERATOR_ORIGIN' });
  } else if (
    !authenticate(req.headers['x-recovery-secret'], config.controlSecret)
  )
    return reply(401, { error: 'Unauthorized' });
  if (
    req.method === 'GET' &&
    (req.url === '/status' ||
      (operator && req.url === '/recovery/database/control'))
  )
    return reply(200, publicState());
  if (
    req.method !== 'POST' ||
    !(
      req.url === '/operations' ||
      (operator && req.url === '/recovery/database/control')
    )
  )
    return reply(404, { error: 'Not found' });

  if (stopping || busy || state.pending || state.blocked)
    return reply(409, {
      error: 'OPERATION_IN_PROGRESS_OR_REQUIRES_INSPECTION',
    });
  try {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (Buffer.byteLength(raw) > 4096)
        return reply(413, { error: 'REQUEST_TOO_LARGE' });
    }
    if (stopping || busy || state.pending || state.blocked)
      return reply(409, {
        error: 'OPERATION_IN_PROGRESS_OR_REQUIRES_INSPECTION',
      });
    const parsed = JSON.parse(raw);
    if (operator) parsed.actor = 'recovery-operator';
    const command = validateRequest(parsed, state),
      job = {
        ...command,
        id: randomUUID(),
        startedAt: new Date().toISOString(),
      };
    busy = true;
    state.pending = job;
    await save();
    reply(202, { id: job.id, status: 'queued' });
    // Queue acknowledgement is persisted BEFORE execution. A crash retains the
    // operation as interrupted; a restore is never silently replayed on restart.
    void execute(job).catch(() => {
      busy = true;
      state.blocked = true;
      console.error('RECOVERY_STATE_PERSISTENCE_FAILED');
    });
  } catch (error) {
    reply(400, {
      error: /^[A-Z_]+$/.test(error.message)
        ? error.message
        : 'INVALID_REQUEST',
    });
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(8088, '0.0.0.0');
async function closeAgent() {
  await lock.close();
  await rm(join(config.stateDir, 'agent.lock'));
  process.exit(0);
}
async function stop() {
  stopping = true;
  clearInterval(scheduler);
  server.close();
  if (!busy) await closeAgent();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
