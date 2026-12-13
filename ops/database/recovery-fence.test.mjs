import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  managedNasIdentityMatches,
  resolveNasFence,
} from './recovery-fence.mjs';
const config = {
  nasDatabaseContainer: 'database',
  nasDockerDaemonId: 'original-host',
  nasDatabaseContainerId: 'original-container',
};
const c = {
  Id: 'original-container',
  Config: {
    Labels: {
      'com.docker.compose.project': 'watch-shop-database-recovery',
      'com.docker.compose.service': 'database',
    },
  },
  HostConfig: { PortBindings: {} },
};
test('same container name on a replacement host cannot fence the original NAS', async () => {
  assert(managedNasIdentityMatches(config, { ID: 'original-host' }, c));
  assert(!managedNasIdentityMatches(config, { ID: 'new-host' }, c));
  assert(
    !managedNasIdentityMatches(
      config,
      { ID: 'original-host' },
      { ...c, Id: 'new-container' },
    ),
  );
  assert(
    !managedNasIdentityMatches(
      { ...config, nasDatabaseContainerId: null },
      { ID: 'original-host' },
      c,
    ),
  );
  await assert.rejects(
    resolveNasFence(config, { epoch: 1 }, async (m, p) =>
      p === '/info' ? { ID: 'new-host' } : c,
    ),
    /INDEPENDENT_NAS_FENCE_PROOF_REQUIRED/,
  );
});
