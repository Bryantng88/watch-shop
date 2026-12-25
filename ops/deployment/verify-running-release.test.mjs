import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {
  verifyRunningRelease,
  probe,
  migrationHistoryFingerprint,
} from './verify-running-release.mjs';

const sha = 'a'.repeat(40),
  image = `sha256:${'1'.repeat(64)}`;
const completed = {
  migration_name: '20260101_init',
  checksum: '1'.repeat(64),
  finished_at: '2026-01-01T00:00:00.000Z',
  rolled_back_at: null,
};
function fixture() {
  const env = [
    'DATABASE_URL=postgresql://runtime:fixture@db/app',
    'DIRECT_URL=postgresql://runtime:fixture@db/app',
    'DATABASE_PRIMARY_PROVIDER=nas',
  ];
  const names = [
    'watch-shop-app-1',
    'watch-shop-production-ben-worker',
    'watch-shop-vendor-app',
    'watch-shop-notifications-1',
    'watch-shop-database-recovery-database-recovery-1',
    'watch-shop-vendor-proxy',
  ];
  const containers = Object.fromEntries(
    names.map((n, i) => [
      n,
      {
        Id: `container${i}`,
        Image: image,
        RestartCount: 0,
        State: {
          Running: true,
          StartedAt: 'fixture',
          Health: { Status: 'healthy' },
        },
        Config: {
          Image: 'watch-shop:release-aaaaaaaa',
          Env: [...env],
          Labels: {},
        },
        HostConfig: { NetworkMode: 'private', PortBindings: {} },
      },
    ]),
  );
  containers[names[1]].Config.Labels['codex.scope'] = 'ben-production-205789f6';
  containers[names[1]].HostConfig.NetworkMode = 'container:container0';
  containers[names[2]].Config.Env.push(
    'APP_SURFACE=vendor',
    'APP_URL=https://vendor.vinticwatches.vn',
  );
  const calls = [],
    codes = [];
  const state = { failExec: false, changeAfter: false };
  let gets = 0;
  const api = async (method, path, body) => {
    calls.push([method, path, body]);
    if (method === 'GET' && path.startsWith('/containers/')) {
      const name = path.split('/')[2];
      const c = structuredClone(containers[name]);
      if (state.changeAfter && ++gets > names.length) c.RestartCount++;
      return c;
    }
    if (method === 'GET' && path.startsWith('/images/')) {
      return {
        Id: image,
        Config: { Labels: { 'org.opencontainers.image.revision': sha } },
      };
    }
    if (method === 'POST' && path.endsWith('/exec')) {
      codes.push(body.Cmd);
      assert.equal(body.AttachStdout, false);
      assert.equal(body.AttachStderr, false);
      return { Id: 'exec' };
    }
    if (method === 'POST' && path === '/exec/exec/start') return {};
    if (method === 'GET' && path === '/exec/exec/json')
      return { Running: false, ExitCode: state.failExec ? 1 : 0 };
    assert.fail(`Forbidden Docker operation: ${method} ${path}`);
  };
  return { containers, names, calls, codes, state, api };
}
const options = {
  sha,
  image,
  primary: 'nas',
  epoch: 1,
  migrations: ['20260101_init'],
  migrationHistory: migrationHistoryFingerprint([completed]),
  pause: async () => {},
};
test('verifies all services with inspection and fixed read-only probes only', async () => {
  const f = fixture();
  const result = await verifyRunningRelease({ ...options, api: f.api });
  assert.equal(result.services.length, 6);
  assert.equal(result.sha, sha);
  assert.equal(JSON.stringify(result).includes('postgresql'), false);
  assert.ok(f.codes.some((c) => c[2]?.includes('SELECT migration_name')));
  assert.ok(
    f.codes.some((c) => c[2]?.includes('s.drill?.backupId!==s.backup.id')),
  );
  assert.ok(f.codes.some((c) => c[0] === 'nginx' && c[1] === '-t'));
});
for (const [name, mutate, error] of [
  [
    'app image changed',
    (f) => {
      f.containers[f.names[0]].Image = `sha256:${'2'.repeat(64)}`;
    },
    /APP_DOES_NOT_MATCH/,
  ],
  [
    'app unhealthy',
    (f) => {
      f.containers[f.names[0]].State.Health.Status = 'unhealthy';
    },
    /MUST_BE_HEALTHY/,
  ],
  [
    'Ben old namespace',
    (f) => {
      f.containers[f.names[1]].HostConfig.NetworkMode = 'container:old';
    },
    /BEN_RELEASE/,
  ],
  [
    'vendor public port',
    (f) => {
      f.containers[f.names[2]].HostConfig.PortBindings = { '3000/tcp': [{}] };
    },
    /PRIVATE_SURFACE/,
  ],
  [
    'vendor wrong DB',
    (f) => {
      f.containers[f.names[2]].Config.Env[0] =
        'DATABASE_URL=postgresql://elsewhere/db';
    },
    /DATABASE_PROFILE/,
  ],
  [
    'vendor control secret',
    (f) => {
      f.containers[f.names[2]].Config.Env.push(
        'DATABASE_RECOVERY_CONTROL_SECRET=fixture',
      );
    },
    /PRIVATE_SURFACE/,
  ],
  [
    'notifications stopped',
    (f) => {
      f.containers[f.names[3]].State.Running = false;
    },
    /MUST_BE_HEALTHY/,
  ],
  [
    'controller restarting',
    (f) => {
      f.containers[f.names[4]].State.Restarting = true;
    },
    /MUST_BE_HEALTHY/,
  ],
  [
    'probe failure',
    (f) => {
      f.state.failExec = true;
    },
    /PROBE_FAILED/,
  ],
  [
    'service restarted during inspection',
    (f) => {
      f.state.changeAfter = true;
    },
    /CHANGED_DURING/,
  ],
]) {
  test(`rejects ${name} without service mutations`, async () => {
    const f = fixture();
    mutate(f);
    await assert.rejects(
      verifyRunningRelease({ ...options, api: f.api }),
      error,
    );
  });
}
test('rejects missing exact identity before contacting Docker', async () => {
  await assert.rejects(
    verifyRunningRelease({
      ...options,
      image: 'watch-shop:latest',
      api: () => assert.fail(),
    }),
    /EXACT_RELEASE/,
  );
});
test('read-only exec timeout is bounded', async () => {
  let polls = 0;
  await assert.rejects(
    probe(
      async (m, p) =>
        p.endsWith('/json') ? (polls++, { Running: true }) : { Id: 'exec' },
      'fixture',
      'process.exit(0)',
      async () => {},
    ),
    /TIMEOUT/,
  );
  assert.equal(polls, 60);
});

async function emittedCode(fragment, overrides = {}) {
  const f = fixture();
  await verifyRunningRelease({ ...options, ...overrides, api: f.api });
  return f.codes.find((c) => c[2]?.includes(fragment))[2];
}
const failedExit = {
  exit: (n) => {
    throw Error(`EXIT_${n}`);
  },
};
test('actual controller probe rejects blocked, pending, stale, wrong-primary and unverified states', async () => {
  const code = await emittedCode('recovery.json');
  const state = {
    primary: 'nas',
    epoch: 1,
    blocked: false,
    pending: null,
    transfer: { phase: 'complete', openedWrites: true },
    backup: { id: 'backup1', provider: 'nas' },
    drill: { backupId: 'backup1', verifiedAt: new Date().toISOString() },
  };
  const run = (patch) =>
    vm.runInNewContext(code, {
      require: (name) =>
        name === 'node:crypto'
          ? crypto
          : {
              readFile: async () =>
                JSON.stringify({
                  controlSecret: 'fixture-only',
                  profiles: {
                    nas: { runtimeUrl: 'postgresql://runtime:fixture@db/app' },
                  },
                }),
            },
      fetch: async () => ({
        ok: true,
        json: async () => ({ ...state, ...patch }),
      }),
      AbortSignal,
      process: failedExit,
    });
  await run({});
  for (const patch of [
    { primary: 'supabase' },
    { epoch: 2 },
    { blocked: true },
    { pending: { action: 'backup' } },
    { transfer: { phase: 'interrupted', openedWrites: false } },
    { backup: null },
    { backup: { id: 'backup1', provider: 'supabase' } },
    { drill: { backupId: 'other', verifiedAt: new Date().toISOString() } },
    { drill: { backupId: 'backup1', verifiedAt: '2020-01-01' } },
    { drill: { backupId: 'backup1', verifiedAt: 'invalid' } },
  ])
    await assert.rejects(run(patch), /EXIT_1/);
});
test('actual migration probe requires completed target history and exact reviewed fingerprint', async () => {
  const code = await emittedCode('SELECT migration_name');
  let disconnects = 0;
  const run = (rows) =>
    vm.runInNewContext(code, {
      require: (name) =>
        name === 'node:crypto'
          ? crypto
          : {
              PrismaClient: class {
                async $queryRawUnsafe(sql) {
                  assert.match(sql, /^SELECT /);
                  return rows;
                }
                async $disconnect() {
                  disconnects++;
                }
              },
            },
      process: failedExit,
    });
  await run([completed]);
  await assert.rejects(run([]), /EXIT_1/);
  await assert.rejects(run([{ ...completed, finished_at: null }]), /EXIT_1/);
  await assert.rejects(
    run([completed, { ...completed, migration_name: 'future_migration' }]),
    /EXIT_1/,
  );
  await assert.rejects(
    run([{ ...completed, checksum: '2'.repeat(64) }]),
    /EXIT_1/,
  );
  await assert.rejects(
    run([{ ...completed, finished_at: '2026-01-02' }]),
    /EXIT_1/,
  );
  assert.equal(disconnects, 6);
});

test('explicitly reviewed legacy history is accepted but later history drift still fails', async () => {
  const legacy = { ...completed, migration_name: '20250101_legacy' };
  const code = await emittedCode('SELECT migration_name', {
    migrationHistory: migrationHistoryFingerprint([completed, legacy]),
  });
  const run = (rows) =>
    vm.runInNewContext(code, {
      require: (name) =>
        name === 'node:crypto'
          ? crypto
          : {
              PrismaClient: class {
                async $queryRawUnsafe() {
                  return rows;
                }
                async $disconnect() {}
              },
            },
      process: failedExit,
    });
  await run([legacy, completed]);
  await assert.rejects(run([legacy]), /EXIT_1/);
  await assert.rejects(run([completed]), /EXIT_1/);
  await assert.rejects(
    run([legacy, completed, { ...completed, migration_name: 'unreviewed' }]),
    /EXIT_1/,
  );
});

test('migration fingerprint is order-independent and binds checksums and completion times', () => {
  const other = { ...completed, migration_name: 'another' };
  assert.equal(
    migrationHistoryFingerprint([completed, other]),
    migrationHistoryFingerprint([other, completed]),
  );
  assert.notEqual(
    migrationHistoryFingerprint([completed]),
    migrationHistoryFingerprint([{ ...completed, checksum: 'changed' }]),
  );
  assert.notEqual(
    migrationHistoryFingerprint([completed]),
    migrationHistoryFingerprint([{ ...completed, finished_at: '2026-01-02' }]),
  );
});

test('missing reviewed migration fingerprint fails before Docker access', async () => {
  await assert.rejects(
    verifyRunningRelease({
      ...options,
      migrationHistory: '',
      api: () => assert.fail(),
    }),
    /REVIEWED_MIGRATION_HISTORY_REQUIRED/,
  );
});
