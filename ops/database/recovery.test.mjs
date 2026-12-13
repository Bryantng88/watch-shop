import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  encrypt,
  decrypt,
  checksum,
  keyFromHex,
  connectionEnv,
} from './recovery-backup.mjs';
import {
  validateRequest,
  authenticate,
  signManifest,
  verifyManifest,
} from './recovery-policy.mjs';

test('promotion requires current epoch, exact confirmation, fresh matching preflight and no pending operation', () => {
  const now = Date.now(),
    state = {
      epoch: 7,
      primary: 'supabase',
      preflight: {
        provider: 'nas',
        epoch: 7,
        at: new Date(now).toISOString(),
        ready: true,
      },
    },
    request = {
      actor: 'operator',
      action: 'switch',
      provider: 'nas',
      epoch: 7,
      confirmation: 'CHUYEN NAS 7',
    };
  assert.equal(validateRequest(request, state, now).provider, 'nas');
  for (const change of [
    { epoch: 6 },
    { confirmation: '' },
    { provider: 'supabase' },
    { provider: 'other' },
  ])
    assert.throws(() => validateRequest({ ...request, ...change }, state, now));
  for (const change of [
    { pending: 'busy' },
    { preflight: null },
    { preflight: { ...state.preflight, epoch: 6 } },
    { preflight: { ...state.preflight, ready: false } },
  ])
    assert.throws(() => validateRequest(request, { ...state, ...change }, now));
  assert.throws(() => validateRequest(request, state, now + 600001));
  assert.throws(() => validateRequest(request, state, now - 1));
});
test('browser input cannot supply a URL or executable through the accepted command DTO', () => {
  const result = validateRequest(
    {
      actor: 'admin',
      action: 'backup',
      provider: 'nas',
      epoch: 0,
      url: 'postgres://evil',
      command: 'rm -rf /',
    },
    { epoch: 0, primary: 'nas' },
  );
  assert.deepEqual(Object.keys(result), [
    'action',
    'provider',
    'epoch',
    'actor',
  ]);
  assert.throws(() =>
    validateRequest(
      {
        actor: 'admin',
        action: 'drill',
        provider: 'nas',
        epoch: 0,
        backupId: '../../live',
      },
      { epoch: 0 },
    ),
  );
});
test('authentication fails closed and manifests cannot be modified', () => {
  assert.equal(authenticate('short', 'short'), false);
  const key = randomBytes(32),
    manifest = { id: 'one', at: '2026-12-13' };
  const sealed = { ...manifest, mac: signManifest(manifest, key) };
  assert.deepEqual(verifyManifest(sealed, key), manifest);
  assert.throws(() => verifyManifest({ ...sealed, at: '2027-01-01' }, key));
  assert.throws(() => verifyManifest(sealed, randomBytes(32)));
});
test('AES-GCM roundtrip, tamper and wrong key remove untrusted plaintext', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'watchshop-recovery-'));
  try {
    const original = join(dir, 'original'),
      sealed = join(dir, 'sealed'),
      restored = join(dir, 'restored'),
      bad = join(dir, 'bad');
    await writeFile(original, randomBytes(120000));
    const key = randomBytes(32),
      metadata = await encrypt(original, sealed, key);
    await decrypt(sealed, restored, key, metadata);
    assert.equal(await checksum(original), await checksum(restored));
    await assert.rejects(decrypt(sealed, bad, randomBytes(32), metadata));
    await assert.rejects(readFile(bad));
    const bytes = await readFile(sealed);
    bytes[300] ^= 1;
    await writeFile(sealed, bytes);
    await assert.rejects(decrypt(sealed, bad, key, metadata));
    await assert.rejects(readFile(bad));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test('profile parsing keeps password out of command arguments and rejects invalid protocols', () => {
  assert.equal(
    connectionEnv('postgresql://a:p%40ss@localhost:5432/drill?sslmode=disable')
      .PGPASSWORD,
    'p@ss',
  );
  assert.throws(() => connectionEnv('https://example.com/db'));
  assert.throws(() => keyFromHex('weak'));
});

test('disaster recovery requires a verified matching backup, separate fresh gate and explicit data-loss acknowledgement', () => {
  const now = Date.now(),
    state = {
      primary: 'nas',
      epoch: 9,
      preflight: {
        mode: 'recovery',
        epoch: 9,
        ready: true,
        at: new Date(now).toISOString(),
        backupId: '20261213T000000Z-1234567890abcdef',
      },
    };
  const request = {
    action: 'recover',
    provider: 'supabase',
    actor: 'operator',
    epoch: 9,
    backupId: state.preflight.backupId,
    confirmation: 'PHUC HOI SUPABASE 9',
    acknowledgeDataLoss: true,
  };
  assert.equal(validateRequest(request, state, now).backupId, request.backupId);
  for (const change of [
    { acknowledgeDataLoss: false },
    { backupId: '20261212T000000Z-1234567890abcdef' },
    { provider: 'nas' },
    { confirmation: 'yes' },
  ])
    assert.throws(() => validateRequest({ ...request, ...change }, state, now));
  assert.throws(() =>
    validateRequest(
      { ...request, action: 'switch', confirmation: 'CHUYEN SUPABASE 9' },
      { ...state, preflight: { ...state.preflight, provider: 'supabase' } },
      now,
    ),
  );
  assert.throws(() => validateRequest(request, state, now + 600001));
});

test('Ben namespace dependencies are ordered/remapped while volumes and secrets stay unchanged', async () => {
  const { orderClients, replacementBody } = await import(
    './recovery-docker.mjs'
  );
  const app = {
    Id: 'a'.repeat(64),
    Name: '/fixture-app',
    Config: {
      Env: ['DATABASE_URL=old', 'DIRECT_URL=old', 'AUTH_SECRET=unchanged'],
    },
    HostConfig: { NetworkMode: 'fixture' },
    NetworkSettings: {
      Networks: { fixture: { Aliases: ['fixture-app'], IPAMConfig: null } },
    },
  };
  const worker = {
    Id: 'b'.repeat(64),
    Name: '/fixture-worker',
    Config: {
      Env: ['TOKEN=unchanged'],
      Hostname: 'old',
      Domainname: 'old',
      ExposedPorts: { '3000/tcp': {} },
    },
    HostConfig: {
      NetworkMode: 'container:' + app.Id,
      Binds: ['/private/fixture:/state:rw'],
    },
    NetworkSettings: { Networks: {} },
  };
  assert.deepEqual(
    orderClients([worker, app]).map((c) => c.Name),
    ['/fixture-app', '/fixture-worker'],
  );
  assert.throws(() => orderClients([worker]), /NOT_IN_WRITER/);
  assert.throws(
    () => replacementBody(worker, { runtimeUrl: 'new', url: 'owner' }),
    /NOT_REMAPPED/,
  );
  const next = replacementBody(
    worker,
    { runtimeUrl: 'new', url: 'owner' },
    { [app.Id]: 'new-app-id' },
  );
  assert.equal(next.HostConfig.NetworkMode, 'container:new-app-id');
  assert.deepEqual(next.HostConfig.Binds, worker.HostConfig.Binds);
  assert.equal(next.Hostname, undefined);
  assert.equal(next.ExposedPorts, undefined);
  assert.equal(next.HostConfig.PortBindings, undefined);
  assert.equal(next.Domainname, undefined);
  assert.equal(next.NetworkingConfig, undefined);
  assert.deepEqual(next.Env, worker.Config.Env);
  const runtime = replacementBody(app, {
    runtimeUrl: 'new-runtime',
    url: 'owner',
  });
  assert(runtime.Env.includes('DIRECT_URL=new-runtime'));
  assert(!runtime.Env.includes('DIRECT_URL=owner'));
  assert(runtime.Env.includes('AUTH_SECRET=unchanged'));
});

test('archive table inventory comes from the consistent pg_dump TOC, excluding data/sequence entries', async () => {
  const { archiveTables } = await import('./recovery-backup.mjs');
  assert.deepEqual(
    archiveTables(
      '215; 1259 16501 TABLE public fixture postgres\n216; 1259 16502 TABLE public _prisma_migrations owner\n3200; 0 16501 TABLE DATA public fixture postgres\n217; 1259 16503 SEQUENCE public fixture_id_seq postgres\n',
    ),
    ['_prisma_migrations', 'fixture'],
  );
});

test('independent operator access needs its separate strong key and exact configured HTTPS origin', async () => {
  const { operatorAuthorized, operatorOriginAllowed } = await import(
    './recovery-operator-policy.mjs'
  );
  const { createHash } = await import('node:crypto');
  const key = randomBytes(32).toString('base64url'),
    hash = createHash('sha256').update(key).digest('hex');
  assert(operatorAuthorized(key, hash));
  assert.equal(operatorAuthorized('wrong', hash), false);
  assert.equal(operatorAuthorized(key, undefined), false);
  assert.equal(operatorAuthorized(key, 'not-a-hash'), false);
  assert(
    operatorOriginAllowed(
      'https://admin.example.invalid',
      'https://admin.example.invalid',
    ),
  );
  assert.equal(
    operatorOriginAllowed(
      'https://evil.invalid',
      'https://admin.example.invalid',
    ),
    false,
  );
  assert.equal(
    operatorOriginAllowed(
      'http://admin.example.invalid',
      'http://admin.example.invalid',
    ),
    false,
  );
  assert.equal(
    operatorOriginAllowed(undefined, 'https://admin.example.invalid'),
    false,
  );
});

test('profile changes update Ben identity and preserve literal dollar sequences in credentials', async () => {
  const { updateProfileEnvironment, updateProfileFile } = await import(
    './recovery-environment.mjs'
  );
  const target = {
    provider: 'nas',
    runtimeUrl:
      'postgresql://watchshop_runtime_nas:p$&value@database/watch_shop_production',
    url: 'postgresql://postgres:o$&wner@database/watch_shop_production',
  };
  const initial = [
    'DATABASE_URL=old',
    'DIRECT_URL=old',
    'BEN_PRODUCTION_DATABASE_USER=old-user',
    'AUTH_SECRET=preserved',
  ];
  const env = updateProfileEnvironment(initial, target);
  assert(env.includes('DATABASE_PRIMARY_PROVIDER=nas'));
  assert(env.includes('BEN_PRODUCTION_DATABASE_USER=watchshop_runtime_nas'));
  assert(env.includes('AUTH_SECRET=preserved'));
  const text = initial.join('\n') + '\n';
  const runtime = updateProfileFile(text, target, 'runtime'),
    ops = updateProfileFile(text, target, 'ops');
  assert(runtime.includes('DIRECT_URL=' + target.runtimeUrl));
  assert(ops.includes('DIRECT_URL=' + target.url));
  assert(!runtime.includes('DIRECT_URL=' + target.url));
  assert(runtime.includes('AUTH_SECRET=preserved'));
  assert(
    runtime.includes('BEN_PRODUCTION_DATABASE_USER=watchshop_runtime_nas'),
  );
  assert.throws(() =>
    updateProfileFile(
      text,
      { ...target, runtimeUrl: 'postgresql://u:p@db/db\nINJECTED=true' },
      'runtime',
    ),
  );
});
