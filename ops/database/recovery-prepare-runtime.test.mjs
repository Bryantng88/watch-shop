import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  prepareRuntime,
  canonicalDatabaseUrl,
} from './recovery-prepare-runtime.mjs';
test(
  'release follows persisted NAS primary and preserves private app settings while separating owner credentials',
  { skip: process.platform === 'win32' },
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'recovery-runtime-')),
      stateDir = join(root, 'state'),
      runtimeDir = join(root, 'runtime');
    try {
      await mkdir(stateDir);
      await mkdir(runtimeDir);
      const profile = {
        url: 'postgresql://owner:owner@database:5432/watch_shop_production',
        runtimeUrl:
          'postgresql://runtime:limited@database:5432/watch_shop_production',
        runtimeRole: 'runtime',
      };
      const config = {
        initialPrimary: 'supabase',
        controlSecret: 'x'.repeat(48),
        profiles: { nas: profile },
      };
      await writeFile(
        join(stateDir, 'state.json'),
        JSON.stringify({ primary: 'nas', epoch: 4 }),
      );
      await writeFile(
        join(runtimeDir, '.env.production'),
        'DATABASE_URL=' +
          profile.url +
          '\nDIRECT_URL=' +
          profile.url +
          '\nAUTH_SECRET=preserved\nOAUTH_FLAG=preserved\n',
      );
      let verified = false;
      const result = await prepareRuntime(config, {
        stateDir,
        runtimeDir,
        verify: async (p) => {
          assert.equal(p.runtimeUrl, profile.runtimeUrl);
          verified = true;
        },
      });
      assert(verified);
      assert.deepEqual(result, { provider: 'nas', epoch: 4 });
      const runtime = await readFile(
          join(runtimeDir, '.env.production'),
          'utf8',
        ),
        ops = await readFile(join(runtimeDir, '.env.ops.production'), 'utf8');
      assert(runtime.includes('DATABASE_URL=' + profile.runtimeUrl));
      assert(runtime.includes('AUTH_SECRET=preserved'));
      assert(runtime.includes('OAUTH_FLAG=preserved'));
      assert(runtime.includes('DATABASE_RECOVERY_CONTROL_SECRET='));
      assert(ops.includes('DATABASE_URL=' + profile.url));
      assert(!ops.includes('DATABASE_RECOVERY_CONTROL_SECRET='));
      await writeFile(
        join(stateDir, 'state.json'),
        JSON.stringify({ primary: 'nas', epoch: 4, blocked: true }),
      );
      await assert.rejects(
        prepareRuntime(config, { stateDir, runtimeDir }),
        /STATE_NOT_READY/,
      );
      await rm(join(stateDir, 'state.json'));
      await writeFile(join(stateDir, 'initialized'), '{}');
      await assert.rejects(
        prepareRuntime(config, { stateDir, runtimeDir }),
        /STATE_MISSING/,
      );
      assert.equal(
        await readFile(join(runtimeDir, '.env.production'), 'utf8'),
        runtime,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },
);

test('canonical profile accepts quoted NAS dotenv values without exposing them and rejects malformed wrappers', () => {
  const value =
    'postgresql://runtime:p%24%26@database:5432/watch_shop_production?sslmode=disable';
  for (const wrapped of [value, '"' + value + '"', "'" + value + "'"])
    assert.equal(
      canonicalDatabaseUrl('DATABASE_URL=' + wrapped + '\r\n').href,
      new URL(value).href,
    );
  assert.throws(
    () => canonicalDatabaseUrl('DATABASE_URL="' + value),
    /URL_INVALID/,
  );
  assert.throws(
    () => canonicalDatabaseUrl('AUTH_SECRET=unchanged'),
    /URL_MISSING/,
  );
});
