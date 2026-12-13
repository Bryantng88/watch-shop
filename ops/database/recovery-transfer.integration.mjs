import { grantRuntimePrivileges } from './recovery-commission.mjs';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { docker } from './recovery-docker.mjs';
import { backup, restoreDrill, pg } from './recovery-backup.mjs';
import {
  preflight,
  switchPrimary,
  recoveryPreflight,
  recoverSupabase,
} from './recovery-transfer.mjs';
const raw = process.env.RECOVERY_TRANSFER_FIXTURE_URL,
  hostRoot = process.env.RECOVERY_TRANSFER_HOST_DIR;
const source = new URL(raw || '');
assert(source.hostname === 'watch-shop-staging-db');
assert(source.pathname === '/watchshop_transfer_source_recovery_fixture');
assert(
  hostRoot?.startsWith('/share/CACHEDEV1_DATA/homes/user/.staging-deploy/') ||
    (process.env.GITHUB_ACTIONS === 'true' &&
      hostRoot?.startsWith('/tmp/watchshop-recovery-fixture-')),
);
const target = new URL(source),
  drill = new URL(source);
target.pathname = '/watchshop_transfer_target_recovery_fixture';
drill.pathname = '/watchshop_transfer_recovery_drill';
const token = randomBytes(5).toString('hex'),
  prefix = 'watch-shop-pr214-transfer-' + token,
  clientName = prefix + '-client',
  proxyName = prefix + '-proxy',
  workerName = prefix + '-worker';
const root = '/fixture',
  stateDir = join(root, 'state'),
  maintenanceDir = join(root, 'maintenance'),
  backupDir = join(root, 'backup');
for (const dir of [stateDir, maintenanceDir, backupDir])
  await mkdir(dir, {
    recursive: true,
    mode: dir === maintenanceDir ? 0o755 : 0o700,
  });
const pass = randomBytes(32).toString('hex');
target.hostname = prefix + '-database';
target.username = 'postgres';
target.password = pass;
const sourceRole = 'fixture_source_' + token,
  targetRole = 'fixture_target_' + token;
let nas;

const runtime = (url, role) => {
  const u = new URL(url);
  u.username = role;
  u.password = pass;
  return u.toString();
};
const sourceRuntime = runtime(source, sourceRole),
  targetRuntime = runtime(target, targetRole);
const sql = (url, input) =>
  pg('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-At'], url.toString(), { input });
const objects = new Map(),
  client = {
    async send(command) {
      const { Key, Body } = command.input;
      if (Body) {
        const chunks = [];
        for await (const chunk of Body) chunks.push(Buffer.from(chunk));
        objects.set(Key, Buffer.concat(chunks));
        return {};
      }
      const value = objects.get(Key);
      assert(value);
      return {
        Body: Object.assign(Readable.from([value]), {
          transformToString: async () => value.toString(),
        }),
      };
    },
  },
  adapters = { client };
const config = {
  operatorSecretHash: 'a'.repeat(64),
  operatorOrigin: 'https://admin.fixture.invalid',
  operatorIngressVerifiedAt: new Date().toISOString(),
  initialPrimary: 'supabase',
  stateDir,
  maintenanceDir,
  backupDir,
  hostMaintenanceDir: hostRoot + '/maintenance',
  profiles: {
    supabase: {
      url: source.toString(),
      runtimeUrl: sourceRuntime,
      runtimeRole: sourceRole,
    },
    nas: {
      url: target.toString(),
      runtimeUrl: targetRuntime,
      runtimeRole: targetRole,
    },
  },
  drillUrl: drill.toString(),
  encryptionKey: randomBytes(32).toString('hex'),
  keyId: 'fixture-key',
  externalKeyEscrowVerifiedAt: new Date().toISOString(),
  offsite: { bucket: 'fixture-only' },
  clients: [workerName, clientName],
  backgroundClients: [workerName],
  ingress: [proxyName],
  ingressVerifiedAt: new Date().toISOString(),
  acceptanceVerifiedAt: new Date().toISOString(),
  releaseCommit: 'a'.repeat(40),
  envFiles: [
    { path: root + '/runtime.env', kind: 'runtime' },
    { path: root + '/ops.env', kind: 'ops' },
  ],
};
const state = { primary: 'supabase', epoch: 0 };
config.nasDatabaseContainer = prefix + '-database';
let proxyIp;
try {
  nas = await docker('POST', `/containers/create?name=${prefix}-database`, {
    Image: process.env.RECOVERY_FIXTURE_POSTGRES_IMAGE,
    Env: [
      `POSTGRES_PASSWORD=${pass}`,
      'POSTGRES_DB=watchshop_transfer_target_recovery_fixture',
      'POSTGRES_INITDB_ARGS=--data-checksums',
    ],
    Labels: {
      'watchshop.recovery.fixture': token,
      'com.docker.compose.project': 'watch-shop-database-recovery',
      'com.docker.compose.service': 'database',
    },
    HostConfig: { NetworkMode: 'watch-shop-staging', Memory: 402653184 },
  });
  await docker('POST', `/containers/${nas.Id}/start`);
  let connected = false;
  for (let n = 0; n < 30; n++) {
    try {
      await sql(target, 'SELECT 1;');
      connected = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  assert(connected, 'Fixture PostgreSQL startup');
  config.nasDockerDaemonId = (await docker('GET', '/info')).ID;
  config.nasDatabaseContainerId = nas.Id;
  config.nasClusterSystemId = (
    await sql(
      target,
      'SELECT system_identifier::text FROM pg_control_system();',
    )
  ).trim();
  await sql(
    target,
    `CREATE ROLE ${targetRole} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '${pass}';`,
  );
  await sql(
    source,
    `CREATE ROLE ${sourceRole} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '${pass}'; CREATE TABLE "_prisma_migrations"(migration_name text,finished_at timestamptz,rolled_back_at timestamptz); INSERT INTO "_prisma_migrations" VALUES ('fixture',now(),NULL); CREATE TABLE "PersonalCodexRun"(status text); CREATE TABLE fixture(id serial primary key,body text); INSERT INTO fixture(body) VALUES ('Đồng hồ'),('Before transfer'); GRANT USAGE ON SCHEMA public TO ${sourceRole}; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ${sourceRole}; GRANT USAGE,SELECT,UPDATE ON ALL SEQUENCES IN SCHEMA public TO ${sourceRole};`,
  );
  await sql(
    source,
    `CREATE TABLE public."Bank"(id int primary key); INSERT INTO public."Bank" VALUES (1); ALTER TABLE public."Bank" ENABLE ROW LEVEL SECURITY; CREATE TABLE public."ProductImage"(id int primary key); INSERT INTO public."ProductImage" VALUES (1); ALTER TABLE public."ProductImage" ENABLE ROW LEVEL SECURITY;`,
  );
  await grantRuntimePrivileges(config.profiles.supabase, [
    sourceRole,
    targetRole,
  ]);
  await writeFile(
    root + '/runtime.env',
    `DATABASE_URL=${sourceRuntime}\nDIRECT_URL=${sourceRuntime}\nAUTH_SECRET=fixture-secret-preserve\n`,
    { mode: 0o600 },
  );
  await writeFile(
    root + '/ops.env',
    `DATABASE_URL=${source}\nDIRECT_URL=${source}\n`,
    { mode: 0o600 },
  );
  const base = await docker('POST', `/containers/create?name=${clientName}`, {
    Image: process.env.RECOVERY_FIXTURE_APP_IMAGE,
    Entrypoint: [
      'node',
      '-e',
      "process.on('SIGTERM',()=>process.exit(0));require('http').createServer((q,r)=>r.end('fixture')).listen(3000,'0.0.0.0')",
    ],
    Cmd: [],
    Env: [
      `DATABASE_URL=${sourceRuntime}`,
      `DIRECT_URL=${sourceRuntime}`,
      'AUTH_SECRET=fixture-secret-preserve',
    ],
    Labels: { 'watchshop.recovery.fixture': token },
    Healthcheck: {
      Test: [
        'CMD',
        'node',
        '-e',
        "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))",
      ],
      Interval: 1000000000,
      Timeout: 1000000000,
      StartPeriod: 1000000000,
      Retries: 5,
    },
    HostConfig: {
      NetworkMode: 'watch-shop-staging',
      Memory: 134217728,
      RestartPolicy: { Name: 'unless-stopped' },
    },
  });
  await docker('POST', `/containers/${base.Id}/start`);

  await mkdir(root + '/worker-volume', { mode: 0o700 });
  await writeFile(root + '/worker-volume/token', 'fixture-token-preserved', {
    mode: 0o600,
  });
  const worker = await docker('POST', `/containers/create?name=${workerName}`, {
    Image: process.env.RECOVERY_FIXTURE_APP_IMAGE,
    Entrypoint: [
      'node',
      '-e',
      "process.on('SIGTERM',()=>process.exit(0));setInterval(()=>{},1000)",
    ],
    Cmd: [],
    Env: ['TOKEN=fixture-token-preserved'],
    Labels: { 'watchshop.recovery.fixture': token },
    Healthcheck: { Test: ['NONE'] },
    HostConfig: {
      NetworkMode: 'container:' + base.Id,
      Binds: [`${hostRoot}/worker-volume:/worker-state:rw`],
      Memory: 134217728,
      RestartPolicy: { Name: 'unless-stopped' },
    },
  });
  await docker('POST', `/containers/${worker.Id}/start`);
  await writeFile(
    root + '/proxy.conf',
    `server { listen 80; set $database_gate 0; if (-f /watchshop-recovery/maintenance) { set $database_gate 1; } if ($uri ~ ^/recovery/database/) { set $database_gate 0; } if ($database_gate = 1) { return 503; } location /recovery/database/ { return 200 'independent-recovery-fixture'; } location / { proxy_pass http://${clientName}:3000; } }\n`,
    { mode: 0o644 },
  );
  const proxy = await docker('POST', `/containers/create?name=${proxyName}`, {
    Image: process.env.RECOVERY_FIXTURE_PROXY_IMAGE,
    Labels: { 'watchshop.recovery.fixture': token },
    HostConfig: {
      NetworkMode: 'watch-shop-staging',
      Binds: [
        `${hostRoot}/maintenance:/watchshop-recovery:ro`,
        `${hostRoot}/proxy.conf:/etc/nginx/conf.d/default.conf:ro`,
      ],
      Memory: 67108864,
    },
  });
  await docker('POST', `/containers/${proxy.Id}/start`);
  const pi = await docker('GET', `/containers/${proxy.Id}/json`);
  proxyIp = pi.NetworkSettings.Networks['watch-shop-staging'].IPAddress;
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await fetch(`http://${proxyIp}/`)).status, 200);
  const before = await backup(config, 'supabase', backupDir, adapters);
  state.backup = before;
  state.drill = await restoreDrill(config, before.id, backupDir, adapters);
  await sql(
    source,
    `INSERT INTO public."PersonalCodexRun"(status) VALUES ('RUNNING');`,
  );
  console.log('fixture: clients and ingress started; checking gates');
  const busyGate = await preflight(config, state);
  assert.equal(busyGate.ready, false);
  assert(
    busyGate.checks.some((c) => c.code === 'RUNNING_EXTERNAL_JOBS_MUST_DRAIN'),
  );
  await sql(source, 'DELETE FROM public."PersonalCodexRun";');
  const gate = await preflight(config, state);
  assert(gate.ready, JSON.stringify(gate.checks));
  console.log('fixture: preflight passed; starting planned transfer');
  let fenced = false;
  await switchPrimary(
    config,
    state,
    { id: randomBytes(16).toString('hex'), provider: 'nas' },
    async () => {
      console.log('fixture transfer phase: ' + state.transfer?.phase);
      if (state.transfer?.phase === 'ready-to-open') {
        const c = await docker('GET', `/containers/${workerName}/json`);
        assert.equal(
          c.State.Running,
          false,
          'Background producers must stay stopped until primary epoch is committed',
        );
      }
      if (state.transfer?.phase === 'source-fenced') {
        fenced = true;
        assert.equal((await fetch(`http://${proxyIp}/`)).status, 503);
        assert.equal(
          (await fetch(`http://${proxyIp}/recovery/database/`)).status,
          200,
        );
      }
    },
    adapters,
  );
  assert(fenced);
  assert.equal(state.primary, 'nas');
  assert.equal(state.epoch, 1);
  assert.equal(state.verifiedBackup.provider, 'nas');
  assert.equal(state.drill.backupId, state.verifiedBackup.id);
  assert.equal((await fetch(`http://${proxyIp}/`)).status, 200);
  const active = await docker('GET', `/containers/${clientName}/json`);
  assert(active.Config.Env.includes('DATABASE_URL=' + targetRuntime));
  assert(active.Config.Env.includes('AUTH_SECRET=fixture-secret-preserve'));
  const newWorker = await docker('GET', `/containers/${workerName}/json`);
  assert.equal(newWorker.HostConfig.NetworkMode, 'container:' + active.Id);
  assert.deepEqual(newWorker.HostConfig.Binds, [
    `${hostRoot}/worker-volume:/worker-state:rw`,
  ]);
  assert.equal(
    await readFile(root + '/worker-volume/token', 'utf8'),
    'fixture-token-preserved',
  );
  const old = await docker('GET', `/containers/${base.Id}/json`);
  assert.equal(old.State.Running, false);
  assert.equal(old.HostConfig.RestartPolicy.Name, 'no');
  await assert.rejects(sql(sourceRuntime, 'SELECT 1;'));
  assert.equal(
    (await sql(targetRuntime, 'SELECT count(*) FROM fixture;')).trim(),
    '2',
  );
  assert(
    (await readFile(root + '/runtime.env', 'utf8')).includes(
      'DIRECT_URL=' + targetRuntime,
    ),
  );
  assert(
    (await readFile(root + '/ops.env', 'utf8')).includes(
      'DIRECT_URL=' + target.toString(),
    ),
  );
  await sql(
    targetRuntime,
    "INSERT INTO fixture(body) VALUES ('New data after promotion');",
  );
  // Simulate interruption after fencing the new primary during a reverse transfer.
  const recoveryPoint = await backup(config, 'nas', backupDir, adapters);
  state.backup = recoveryPoint;
  state.drill = await restoreDrill(
    config,
    recoveryPoint.id,
    backupDir,
    adapters,
  );
  await sql(
    targetRuntime,
    "INSERT INTO fixture(body) VALUES ('Unbacked data loss accepted by operator');",
  );
  await assert.rejects(
    switchPrimary(
      config,
      state,
      { id: randomBytes(16).toString('hex'), provider: 'supabase' },
      async () => {
        if (state.transfer?.phase === 'source-fenced')
          throw Error('SIMULATED_POWER_LOSS');
      },
      adapters,
    ),
    /SIMULATED_POWER_LOSS/,
  );
  assert.equal(state.primary, 'nas');
  assert.equal((await fetch(`http://${proxyIp}/`)).status, 503);
  assert.equal(
    (await fetch(`http://${proxyIp}/recovery/database/`)).status,
    200,
  );
  await access(join(stateDir, 'data-plane.lock'));
  await assert.rejects(sql(targetRuntime, 'SELECT 1;'));
  assert.equal(
    (await sql(target, 'SELECT count(*) FROM fixture;')).trim(),
    '4',
  );
  assert.equal(
    (await sql(source, 'SELECT count(*) FROM fixture;')).trim(),
    '2',
  );

  // Operator inspects the failed fixture phase before clearing ONLY fixture flags.
  await rm(join(stateDir, 'data-plane.lock'), { recursive: true });
  await rm(join(maintenanceDir, 'maintenance'));
  const disasterGate = await recoveryPreflight(
    config,
    state,
    recoveryPoint.id,
    adapters,
  );
  assert(disasterGate.ready, JSON.stringify(disasterGate.checks));
  await recoverSupabase(
    config,
    state,
    {
      id: randomBytes(16).toString('hex'),
      provider: 'supabase',
      backupId: recoveryPoint.id,
    },
    async () => {},
    adapters,
  );
  assert.equal(state.primary, 'supabase');
  assert.equal(state.epoch, 2);
  assert.equal(
    (await sql(sourceRuntime, 'SELECT count(*) FROM fixture;')).trim(),
    '3',
  );
  const dead = await docker('GET', `/containers/${nas.Id}/json`);
  assert.equal(dead.State.Running, false);
  assert.equal(Object.keys(dead.NetworkSettings.Networks).length, 0);
  assert.equal(dead.HostConfig.RestartPolicy.Name, 'no');
  assert.equal((await fetch(`http://${proxyIp}/`)).status, 200);
  console.log(
    JSON.stringify({
      plannedTransfer: true,
      privateIngressMaintenance: true,
      fullRowAndSequenceComparison: true,
      reviewedBankAndProductImageRlsAccessPreserved: true,
      allPoolsRecreated: true,
      canonicalCredentialsUpdated: true,
      sourceRoleFenced: true,
      retiredRestartDisabled: true,
      namespaceWorkerReattached: true,
      backgroundStartedOnlyAfterEpochCommit: true,
      nasVerifiedRecoveryPointBeforeTraffic: true,
      workerStatePreserved: true,
      runningJobDrainEnforced: true,
      interruptedReverseTransferStayedClosed: true,
      newDataPreservedUntilExplicitRecovery: true,
      disasterRestoredSelectedBackup: true,
      oldNasStoppedAndNetworkFenced: true,
      explicitSnapshotDataLossDemonstrated: true,
      objectStorage: 'in-memory test adapter; no real Supabase credentials',
    }),
  );
} finally {
  const containers = await docker('GET', '/containers/json?all=1');
  containers.sort(
    (a, b) =>
      Number(b.Names.some((n) => n.includes('-worker'))) -
      Number(a.Names.some((n) => n.includes('-worker'))),
  );
  for (const c of containers) {
    const info = await docker('GET', `/containers/${c.Id}/json`);
    if (info.Config.Labels?.['watchshop.recovery.fixture'] === token)
      await docker('DELETE', `/containers/${c.Id}?force=true&v=true`);
  }
  try {
    await sql(source, `DROP OWNED BY ${sourceRole}; DROP ROLE ${sourceRole};`);
  } catch {}
}
