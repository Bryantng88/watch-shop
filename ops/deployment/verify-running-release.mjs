import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { docker, environment } from '../database/recovery-docker.mjs';

const digest = /^sha256:[a-f0-9]{64}$/;
const hash = (value) => createHash('sha256').update(value).digest('hex');
// Bind finalization to explicitly inspected history, including reviewed legacy
// migrations. Names alone cannot distinguish old history from drift.
export function migrationHistoryFingerprint(rows) {
  const entries = rows
    .map((r) =>
      JSON.stringify([
        r.migration_name,
        r.checksum,
        r.finished_at ? new Date(r.finished_at).toISOString() : null,
        r.rolled_back_at ? new Date(r.rolled_back_at).toISOString() : null,
      ]),
    )
    .sort();
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}
function requireGate(ok, code) {
  if (!ok) throw Error(code);
}
function running(c) {
  return (
    c.State?.Running === true &&
    !c.State.Restarting &&
    !c.State.Dead &&
    (!c.State.Health || c.State.Health.Status === 'healthy')
  );
}

// Only these fixed, read-only probes may execute in existing containers. No
// stdout/stderr is attached: database URLs and controller secrets stay private.
export async function probe(api, id, code, pause) {
  const exec = await api('POST', `/containers/${id}/exec`, {
    Cmd: ['node', '-e', code],
    AttachStdout: false,
    AttachStderr: false,
  });
  await api('POST', `/exec/${exec.Id}/start`, { Detach: true });
  for (let n = 0; n < 60; n++) {
    const result = await api('GET', `/exec/${exec.Id}/json`);
    if (!result.Running) {
      requireGate(result.ExitCode === 0, 'READ_ONLY_RUNTIME_PROBE_FAILED');
      return;
    }
    await pause(250);
  }
  throw Error('READ_ONLY_RUNTIME_PROBE_TIMEOUT');
}

export async function verifyRunningRelease({
  sha,
  image,
  primary,
  epoch,
  migrations,
  migrationHistory,
  api = docker,
  pause = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  requireGate(
    /^[a-f0-9]{40}$/.test(sha || '') && digest.test(image || ''),
    'EXACT_RELEASE_IDENTITY_REQUIRED',
  );
  requireGate(
    ['nas', 'supabase'].includes(primary) &&
      Number.isSafeInteger(epoch) &&
      epoch > 0,
    'EXACT_DATABASE_EPOCH_REQUIRED',
  );
  requireGate(
    Array.isArray(migrations) &&
      migrations.length > 0 &&
      migrations.every((m) => /^[a-zA-Z0-9_]+$/.test(m)),
    'EXPECTED_MIGRATIONS_REQUIRED',
  );
  requireGate(
    /^[a-f0-9]{64}$/.test(migrationHistory || ''),
    'REVIEWED_MIGRATION_HISTORY_REQUIRED',
  );
  const tag = `release-${sha.slice(0, 8)}`;
  const names = [
    'watch-shop-app-1',
    'watch-shop-production-ben-worker',
    'watch-shop-vendor-app',
    'watch-shop-notifications-1',
    'watch-shop-database-recovery-database-recovery-1',
    'watch-shop-vendor-proxy',
  ];
  const before = await Promise.all(
    names.map((n) => api('GET', `/containers/${n}/json`)),
  );
  const [app, ben, vendor, notifications, recovery, proxy] = before;
  requireGate(
    before.every(running) && app.State.Health?.Status === 'healthy',
    'ALL_RUNTIME_SERVICES_MUST_BE_HEALTHY',
  );
  requireGate(
    app.Image === image && app.Config.Image === `watch-shop:${tag}`,
    'RUNNING_APP_DOES_NOT_MATCH_APPROVED_IMAGE',
  );
  const built = await api('GET', `/images/watch-shop:${tag}/json`);
  requireGate(built.Id === image, 'RELEASE_IMAGE_TAG_CHANGED');
  const workerImage = await api('GET', `/images/watch-shop-ben:${tag}/json`);
  requireGate(
    ben.Image === workerImage.Id &&
      workerImage.Config.Labels?.['org.opencontainers.image.revision'] ===
        sha &&
      ben.Config.Labels?.['codex.scope'] === 'ben-production-205789f6' &&
      ben.HostConfig.NetworkMode === `container:${app.Id}`,
    'BEN_RELEASE_OR_ATTACHMENT_MISMATCH',
  );
  const recoveryImage = await api(
    'GET',
    `/images/watch-shop-database-recovery:${tag}/json`,
  );
  requireGate(
    recovery.Image === recoveryImage.Id && digest.test(recoveryImage.Id),
    'RECOVERY_RELEASE_MISMATCH',
  );
  const active = environment(app),
    v = environment(vendor),
    notify = environment(notifications);
  requireGate(
    active.DATABASE_URL &&
      active.DIRECT_URL === active.DATABASE_URL &&
      active.DATABASE_PRIMARY_PROVIDER === primary,
    'APP_DATABASE_PROFILE_MISMATCH',
  );
  for (const env of [v, notify]) {
    requireGate(
      env.DATABASE_URL === active.DATABASE_URL &&
        env.DATABASE_PRIMARY_PROVIDER === primary &&
        (!env.DIRECT_URL || env.DIRECT_URL === active.DIRECT_URL),
      'RUNTIME_DATABASE_PROFILE_MISMATCH',
    );
  }
  requireGate(
    vendor.Image === image && notifications.Image === image,
    'RUNTIME_IMAGE_MISMATCH',
  );
  requireGate(
    v.APP_SURFACE === 'vendor' &&
      v.APP_URL === 'https://vendor.vinticwatches.vn' &&
      !Object.keys(vendor.HostConfig.PortBindings || {}).length &&
      !['host', 'none'].includes(vendor.HostConfig.NetworkMode) &&
      !v.DATABASE_RECOVERY_CONTROL_SECRET &&
      !v.DATABASE_RECOVERY_CONTROL_URL &&
      !v.DATABASE_RECOVERY_OPERATOR_URL,
    'VENDOR_PRIVATE_SURFACE_REQUIRED',
  );
  const health =
    "fetch('http://127.0.0.1:3000/api/health',{signal:AbortSignal.timeout(5000)}).then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))";
  await probe(api, ben.Id, health, pause);
  await probe(
    api,
    vendor.Id,
    "Promise.all(['/api/health','/admin/dashboard','/api/internal/work-push/run'].map(p=>fetch('http://127.0.0.1:3000'+p,{redirect:'manual',signal:AbortSignal.timeout(5000)}).then(r=>r.status))).then(s=>process.exit(s[0]===200&&s[1]===404&&s[2]===404?0:1)).catch(()=>process.exit(1))",
    pause,
  );
  await probe(
    api,
    notifications.Id,
    "fetch('http://app:3000/api/health',{signal:AbortSignal.timeout(5000)}).then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))",
    pause,
  );
  // Query only migration history; never invoke migrate/backfill/projection jobs.
  await probe(
    api,
    app.Id,
    `const {PrismaClient}=require('@prisma/client');const {createHash}=require('node:crypto');const p=new PrismaClient();(async()=>{const rows=await p.$queryRawUnsafe('SELECT migration_name, checksum, finished_at, rolled_back_at FROM public._prisma_migrations');const expected=${JSON.stringify(migrations)};const done=rows.filter(r=>r.finished_at&&!r.rolled_back_at);if(rows.some(r=>!r.finished_at&&!r.rolled_back_at)||expected.some(n=>!done.some(r=>r.migration_name===n)))throw Error('MIGRATIONS_NOT_COMPLETE');const actual=(${migrationHistoryFingerprint.toString()})(rows);if(actual!==${JSON.stringify(migrationHistory)})throw Error('MIGRATION_HISTORY_CHANGED');})().then(()=>p.$disconnect()).catch(async()=>{await p.$disconnect();process.exit(1)});`,
    pause,
  );
  await probe(
    api,
    recovery.Id,
    `const fs=require('node:fs/promises');const crypto=require('node:crypto');(async()=>{const c=JSON.parse(await fs.readFile('/run/secrets/recovery.json','utf8'));const r=await fetch('http://127.0.0.1:8088/status',{headers:{'x-recovery-secret':c.controlSecret},signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error();const s=await r.json();const age=Date.now()-Date.parse(s.drill?.verifiedAt);if(s.primary!==${JSON.stringify(primary)}||s.epoch!==${epoch}||s.blocked||s.pending||(s.transfer&&(s.transfer.phase!=='complete'||!s.transfer.openedWrites))||!s.backup?.id||s.backup.provider!==s.primary||s.drill?.backupId!==s.backup.id||!Number.isFinite(age)||age<0||age>86400000||crypto.createHash('sha256').update(c.profiles[s.primary].runtimeUrl).digest('hex')!==${JSON.stringify(hash(active.DATABASE_URL))})throw Error();})().catch(()=>process.exit(1));`,
    pause,
  );
  // Check nginx configuration without reloading or changing ingress.
  const ingress = await api('POST', `/containers/${proxy.Id}/exec`, {
    Cmd: ['nginx', '-t'],
    AttachStdout: false,
    AttachStderr: false,
  });
  await api('POST', `/exec/${ingress.Id}/start`, { Detach: true });
  let ingressOk = false;
  for (let n = 0; n < 60; n++) {
    const r = await api('GET', `/exec/${ingress.Id}/json`);
    if (!r.Running) {
      ingressOk = r.ExitCode === 0;
      break;
    }
    await pause(250);
  }
  requireGate(ingressOk, 'VENDOR_INGRESS_PROBE_FAILED');
  await pause(4000);
  const after = await Promise.all(
    names.map((n) => api('GET', `/containers/${n}/json`)),
  );
  requireGate(
    after.every(
      (c, i) =>
        running(c) &&
        c.Id === before[i].Id &&
        c.Image === before[i].Image &&
        c.State.StartedAt === before[i].State.StartedAt &&
        c.RestartCount === before[i].RestartCount,
    ),
    'RUNTIME_CHANGED_DURING_VERIFICATION',
  );
  return {
    version: 1,
    sha,
    image,
    primary,
    epoch,
    migrationHistory,
    services: after.map((c, i) => ({
      name: names[i],
      id: c.Id,
      image: c.Image,
    })),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { readFile } = await import('node:fs/promises');
  try {
    const result = await verifyRunningRelease({
      sha: process.env.EXPECTED_RELEASE_SHA,
      image: process.env.EXPECTED_APP_IMAGE,
      primary: process.env.EXPECTED_PRIMARY,
      epoch: Number(process.env.EXPECTED_EPOCH),
      migrationHistory: process.env.EXPECTED_MIGRATION_HISTORY,
      migrations: (await readFile('/expected-migrations', 'utf8'))
        .trim()
        .split('\n'),
    });
    console.log(JSON.stringify(result));
  } catch (error) {
    const code = /^[A-Z_]+$/.test(error?.message || '')
      ? error.message
      : 'VERIFICATION_FAILED';
    console.error(
      `[finalize] ${code}; services and release pointer are unchanged`,
    );
    process.exitCode = 1;
  }
}
