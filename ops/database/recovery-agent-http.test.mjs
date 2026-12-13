import { test } from 'node:test';
import { constants } from 'node:fs';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  writeFile,
  mkdir,
  readFile,
  rm,
  access,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
test(
  'independent recovery HTTP/auth works without any business DB, rejects cross-site commands and throttles wrong keys',
  { skip: process.platform === 'win32' },
  async () => {
    if (process.env.RECOVERY_VERIFY_DOCKER_SOCKET === '1') {
      assert.notEqual(process.getuid(), 0);
      await access('/var/run/docker.sock', constants.R_OK | constants.W_OK);
    }
    const dir = await mkdtemp(join(tmpdir(), 'watchshop-controller-http-')),
      stateDir = join(dir, 'state');
    await mkdir(stateDir);
    const key = randomBytes(32).toString('base64url'),
      control = randomBytes(32).toString('hex'),
      id = '20261213T000000Z-1234567890abcdef';
    const config = {
      initialPrimary: 'nas',
      controlSecret: control,
      encryptionKey: randomBytes(32).toString('hex'),
      keyId: 'fixture',
      operatorSecretHash: createHash('sha256').update(key).digest('hex'),
      operatorOrigin: 'https://admin.fixture.invalid',
      backupIntervalMinutes: 1440,
      profiles: {
        nas: {
          url: 'postgresql://fixture:fixture@unreachable.invalid/fixture',
        },
        supabase: {
          url: 'postgresql://fixture:fixture@unreachable.invalid/fixture',
        },
      },
    };
    await writeFile(join(dir, 'config.json'), JSON.stringify(config), {
      mode: 0o600,
    });
    await writeFile(
      join(stateDir, 'state.json'),
      JSON.stringify({
        version: 1,
        primary: 'nas',
        epoch: 11,
        pending: null,
        backup: { id, provider: 'nas', beganAt: new Date().toISOString() },
        drill: { backupId: id, verifiedAt: new Date().toISOString() },
        history: [],
      }),
    );
    const child = spawn(process.execPath, ['ops/database/recovery-agent.mjs'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        RECOVERY_CONFIG_FILE: join(dir, 'config.json'),
        RECOVERY_STATE_DIR: stateDir,
        RECOVERY_MAINTENANCE_DIR: join(dir, 'maintenance'),
        RECOVERY_BACKUP_DIR: join(dir, 'backups'),
      },
      stdio: 'ignore',
    });
    try {
      const origin = 'http://127.0.0.1:8088';
      let started = false;
      for (let n = 0; n < 50; n++) {
        try {
          if ((await fetch(origin + '/status')).status === 401) {
            started = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 100));
      }
      assert(started);
      const login = await fetch(origin + '/recovery/database/');
      assert.equal(login.status, 200);
      assert((await login.text()).includes('Phục hồi database'));
      assert(
        login.headers
          .get('content-security-policy')
          .includes("frame-ancestors 'none'"),
      );
      assert.equal(
        (await fetch(origin + '/recovery/database/control')).status,
        401,
      );
      const status = await fetch(origin + '/recovery/database/control', {
        headers: { 'x-recovery-operator-key': key },
      });
      assert.equal(status.status, 200);
      assert.equal((await status.json()).primary, 'nas');
      assert.equal(
        (
          await fetch(origin + '/status', {
            headers: { 'x-recovery-secret': control },
          })
        ).status,
        200,
      );
      const post = await fetch(origin + '/recovery/database/control', {
        method: 'POST',
        headers: {
          'x-recovery-operator-key': key,
          origin: 'https://evil.invalid',
        },
        body: JSON.stringify({ action: 'backup', provider: 'nas', epoch: 11 }),
      });
      assert.equal(post.status, 403);
      assert.equal(
        JSON.parse(await readFile(join(stateDir, 'state.json'), 'utf8'))
          .pending,
        null,
      );
      for (let n = 0; n < 10; n++)
        await fetch(origin + '/recovery/database/control', {
          headers: { 'x-recovery-operator-key': 'wrong' },
        });
      assert.equal(
        (
          await fetch(origin + '/recovery/database/control', {
            headers: { 'x-recovery-operator-key': 'wrong' },
          })
        ).status,
        429,
      );
    } finally {
      child.kill('SIGTERM');
      await new Promise((resolve) => {
        child.once('exit', resolve);
        setTimeout(() => {
          child.kill('SIGKILL');
          resolve();
        }, 5000).unref();
      });
      await rm(dir, { recursive: true, force: true });
    }
  },
);
