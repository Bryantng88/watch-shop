/* eslint-disable @typescript-eslint/no-require-imports -- Actual API adapter with synthetic auth/control-plane ports. */
const assert = require('node:assert/strict'),
  path = require('node:path'),
  Module = require('node:module'),
  esbuild = require('esbuild');
(async () => {
  const root = path.resolve(__dirname, '..');
  const bundle = await esbuild.build({
    entryPoints: [
      path.join(root, 'src/app/api/admin/system/database/route.ts'),
    ],
    platform: 'node',
    format: 'cjs',
    bundle: true,
    write: false,
    external: ['next/server'],
    plugins: [
      {
        name: 'test-ports',
        setup(b) {
          b.onResolve({ filter: /getCurrentUser$/ }, () => ({
            path: 'auth',
            namespace: 'port',
          }));
          b.onResolve({ filter: /database-recovery.service$/ }, () => ({
            path: 'agent',
            namespace: 'port',
          }));
          b.onLoad({ filter: /.*/, namespace: 'port' }, ({ path: p }) => ({
            contents:
              p === 'auth'
                ? 'export async function getCurrentUser(){return globalThis.__recoveryUser;}'
                : 'export async function databaseRecoveryRequest(method,body){globalThis.__recoveryCalls.push({method,body});return {id:"fixture-job",status:"queued"};}',
          }));
        },
      },
    ],
  });
  const m = new Module(path.join(root, 'recovery-api.fixture.cjs'), module);
  m.filename = path.join(root, 'recovery-api.fixture.cjs');
  m.paths = Module._nodeModulePaths(root);
  m._compile(bundle.outputFiles[0].text, m.filename);
  const { GET, POST } = m.exports;
  const old = process.env.APP_URL;
  process.env.APP_URL = 'https://admin.fixture.invalid';
  global.__recoveryCalls = [];
  const request = (body, origin = process.env.APP_URL) =>
    new Request(process.env.APP_URL + '/api/admin/system/database', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  try {
    global.__recoveryUser = null;
    assert.equal((await GET()).status, 401);
    global.__recoveryUser = {
      id: 'staff',
      roles: ['STAFF'],
      permissions: ['SYSTEM_JOB_VIEW'],
    };
    assert.equal((await GET()).status, 403);
    assert.equal(
      (await POST(request({ action: 'backup', provider: 'nas', epoch: 0 })))
        .status,
      403,
    );
    assert.equal(global.__recoveryCalls.length, 0);
    global.__recoveryUser = {
      id: 'verified-admin',
      roles: ['ADMIN'],
      permissions: [],
    };
    assert.equal(
      (
        await POST(
          request(
            { action: 'backup', provider: 'nas', epoch: 0 },
            'https://evil.invalid',
          ),
        )
      ).status,
      403,
    );
    assert.equal((await POST(request('x'.repeat(5000)))).status, 413);
    assert.equal(
      (await POST(request({ action: 'shell', provider: 'nas', epoch: 0 })))
        .status,
      400,
    );
    assert.equal(global.__recoveryCalls.length, 0);
    assert.equal(
      (
        await POST(
          request({
            action: 'backup',
            provider: 'nas',
            epoch: 0,
            actor: 'attacker',
            url: 'postgresql://evil',
          }),
        )
      ).status,
      202,
    );
    assert.deepEqual(global.__recoveryCalls.at(-1).body, {
      action: 'backup',
      provider: 'nas',
      epoch: 0,
      actor: 'verified-admin',
    });
    assert.equal(
      (
        await POST(
          request({
            action: 'recover',
            provider: 'supabase',
            epoch: 9,
            backupId: 'fixture',
            acknowledgeDataLoss: true,
            confirmation: 'PHUC HOI SUPABASE 9',
          }),
        )
      ).status,
      202,
    );
    assert.equal(global.__recoveryCalls.at(-1).body.acknowledgeDataLoss, true);
    console.log(
      'PASS actual recovery API: anonymous/staff denial, ADMIN-only, same-origin, bounded streamed body, named commands, server-owned actor and explicit recovery acknowledgement. Synthetic auth/agent only.',
    );
  } finally {
    if (old === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = old;
    delete global.__recoveryUser;
    delete global.__recoveryCalls;
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
