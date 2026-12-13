import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reattachVendor } from './reattach-vendor-runtime.mjs';
const image = 'sha256:' + 'a'.repeat(64);
function fixture({ badProbe = false, surface = 'vendor' } = {}) {
  const calls = [];
  const app = {
    Id: 'b'.repeat(64),
    Image: image,
    State: { Running: true, Health: { Status: 'healthy' } },
    Config: {
      Env: [
        'DATABASE_URL=postgresql://runtime:new@database/watch_shop_production',
        'DATABASE_PRIMARY_PROVIDER=nas',
      ],
    },
  };
  const old = {
    Id: 'c'.repeat(64),
    Name: '/watch-shop-vendor-app',
    Image: 'old',
    State: { Running: true },
    Config: {
      Env: [
        'APP_SURFACE=' + surface,
        'APP_URL=https://vendor.vinticwatches.vn',
        'AUTH_SECRET=preserved',
        'DATABASE_URL=postgresql://old:old@cloud/postgres',
        'DIRECT_URL=postgresql://owner:old@cloud/postgres',
        'DATABASE_RECOVERY_CONTROL_SECRET=must-not-copy',
      ],
      Labels: { scope: 'preserved' },
    },
    HostConfig: {
      NetworkMode: 'watch-shop_default',
      PortBindings: {},
      RestartPolicy: { Name: 'unless-stopped' },
      Binds: ['private-vendor-state:/state:rw'],
      SecurityOpt: ['no-new-privileges:true'],
    },
    NetworkSettings: {
      Networks: { 'watch-shop_default': { Aliases: ['vendor-app'] } },
    },
  };
  const api = async (method, path, body) => {
    calls.push({ method, path, body });
    if (path === '/containers/watch-shop-app-1/json') return app;
    if (path === '/containers/watch-shop-vendor-app/json') return old;
    if (path.startsWith('/containers/create')) return { Id: 'candidate' };
    if (path.endsWith('/exec')) return { Id: 'probe' };
    if (path === '/exec/probe/json')
      return { Running: false, ExitCode: badProbe ? 1 : 0 };
    return null;
  };
  return {
    calls,
    api,
    wait: async () => {},
    command: async (name, args) => calls.push({ command: name, args }),
  };
}
test('vendor rollout uses release digest, preserves private identity/binds, copies active runtime profile and refreshes aliases only after probe', async () => {
  const f = fixture();
  const result = await reattachVendor({ ...f, image });
  assert(result.retainedPrevious);
  const create = f.calls.find((c) => c.path?.startsWith('/containers/create'));
  assert.equal(create.body.Image, image);
  assert(create.body.Env.includes('AUTH_SECRET=preserved'));
  assert(create.body.Env.includes('APP_SURFACE=vendor'));
  assert(
    create.body.Env.includes(
      'DIRECT_URL=postgresql://runtime:new@database/watch_shop_production',
    ),
  );
  assert(!create.body.Env.some((v) => v.startsWith('DATABASE_RECOVERY_')));
  assert.deepEqual(create.body.HostConfig.Binds, [
    'private-vendor-state:/state:rw',
  ]);
  assert.deepEqual(create.body.HostConfig.SecurityOpt, [
    'no-new-privileges:true',
  ]);
  assert(
    !create.body.NetworkingConfig.EndpointsConfig[
      'watch-shop_default'
    ].Aliases.includes('vendor-app'),
  );
  const probe = f.calls.findIndex((c) => c.path === '/exec/probe/json'),
    stop = f.calls.findIndex((c) => c.path?.endsWith('/stop?t=30'));
  assert(probe < stop);
  const connect = f.calls.find((c) => c.path?.endsWith('/connect'));
  assert.deepEqual(connect.body.EndpointConfig.Aliases, ['vendor-app']);
  assert(f.calls.some((c) => c.command === 'watch-shop-vendor-proxy'));
  assert(
    !f.calls.some(
      (c) => c.path?.includes('watch-shop-app-1') && c.method !== 'GET',
    ),
  );
});
test('failed vendor surface probe never stops original runtime and removes only candidate', async () => {
  const f = fixture({ badProbe: true });
  await assert.rejects(
    reattachVendor({ ...f, image }),
    /VENDOR_SURFACE_PROBE_FAILED/,
  );
  assert(!f.calls.some((c) => c.path?.endsWith('/stop?t=30')));
  assert(
    f.calls.some(
      (c) =>
        c.method === 'DELETE' && c.path === '/containers/candidate?force=true',
    ),
  );
});
test('staff surface or unpinned image fails before creating any runtime', async () => {
  const f = fixture({ surface: 'admin' });
  await assert.rejects(reattachVendor({ ...f, image }), /VENDOR_ISOLATION/);
  assert(!f.calls.some((c) => c.path?.startsWith('/containers/create')));
  await assert.rejects(
    reattachVendor({ ...fixture(), image: 'tag:latest' }),
    /IMMUTABLE/,
  );
});

test('proxy failure after promotion restores retained runtime and its route', async () => {
  const f = fixture();
  let failed = false;
  const command = async (name, args) => {
    f.calls.push({ command: name, args });
    if (!failed) {
      failed = true;
      throw Error('PROXY_CHECK_FAILED');
    }
  };
  await assert.rejects(
    reattachVendor({ ...f, image, command }),
    /PROXY_CHECK_FAILED/,
  );
  assert(
    f.calls.some(
      (c) =>
        c.method === 'DELETE' && c.path === '/containers/candidate?force=true',
    ),
  );
  assert(
    f.calls.some(
      (c) =>
        c.path ===
        `/containers/${'c'.repeat(64)}/rename?name=watch-shop-vendor-app`,
    ),
  );
  assert(f.calls.some((c) => c.path === `/containers/${'c'.repeat(64)}/start`));
  assert(
    f.calls.some(
      (c) =>
        c.command === 'watch-shop-vendor-proxy' && c.args.includes('reload'),
    ),
  );
});
