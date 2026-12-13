import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import {
  backup,
  downloadBackup,
  restoreDrill,
  pg,
} from './recovery-backup.mjs';
const url = process.env.RECOVERY_FIXTURE_DATABASE_URL;
test(
  'real PostgreSQL backup, encrypted offsite roundtrip, independent restore and damaged remote rejection',
  { skip: !url },
  async () => {
    const u = new URL(url);
    assert(u.pathname.endsWith('_recovery_fixture'));
    assert(
      ['127.0.0.1', 'localhost', 'watch-shop-staging-db'].includes(u.hostname),
    );
    const drill = new URL(url);
    drill.pathname = '/watchshop_recovery_drill';
    const config = {
      profiles: {
        nas: { url },
        supabase: { url: url.replace('_recovery_fixture', '_recovery_unused') },
      },
      drillUrl: drill.toString(),
      encryptionKey: randomBytes(32).toString('hex'),
      keyId: 'test-only',
      offsite: { bucket: 'test-only' },
    };
    const objects = new Map();
    const client = {
      async send(command) {
        const { Key, Body } = command.input;
        if (Body) {
          const chunks = [];
          for await (const chunk of Body) chunks.push(Buffer.from(chunk));
          objects.set(Key, Buffer.concat(chunks));
          return {};
        }
        const value = objects.get(Key);
        if (!value) throw Error('MISSING_REMOTE_OBJECT');
        return {
          Body: Object.assign(Readable.from([value]), {
            transformToString: async () => value.toString(),
          }),
        };
      },
    };
    const dir = await mkdtemp(join(tmpdir(), 'watchshop-real-restore-'));
    try {
      await pg('psql', ['-X', '-v', 'ON_ERROR_STOP=1'], url, {
        input:
          'CREATE TABLE "_prisma_migrations" (migration_name text, finished_at timestamptz, rolled_back_at timestamptz); INSERT INTO "_prisma_migrations" VALUES (\'fixture\',now(),NULL); CREATE TABLE "fixture" (id serial primary key, payload jsonb NOT NULL); INSERT INTO "fixture"(payload) VALUES (\'{"vi":"Đồng hồ","nested":[1,2]}\'),(\'{"vi":"Kiểm tra"}\');',
      });
      const m = await backup(config, 'nas', dir, { client });
      assert.equal(objects.size, 2);
      assert(!objects.get(m.objectKey).includes(Buffer.from('Đồng hồ')));
      const result = await restoreDrill(config, m.id, dir, { client });
      assert.equal(result.migrations, 1);
      const rows = await pg(
        'psql',
        ['-X', '-At', '-c', 'SELECT count(*) FROM fixture'],
        drill.toString(),
      );
      assert.equal(rows.trim(), '2');
      const next = await pg(
        'psql',
        [
          '-X',
          '-At',
          '-c',
          "INSERT INTO fixture(payload) VALUES ('{}') RETURNING id",
        ],
        drill.toString(),
      );
      assert(next.startsWith('3\n'));
      const damaged = Buffer.from(objects.get(m.objectKey));
      damaged[10] ^= 1;
      objects.set(m.objectKey, damaged);
      await assert.rejects(
        downloadBackup(config, m.id, dir, { client }),
        /CHECKSUM/,
      );
      const tampered = JSON.parse(
        objects.get(`watchshop/${m.id}/manifest.json`).toString(),
      );
      tampered.snapshotCompletedAt = '2099-01-01';
      objects.set(
        `watchshop/${m.id}/manifest.json`,
        Buffer.from(JSON.stringify(tampered)),
      );
      await assert.rejects(
        downloadBackup(config, m.id, dir, { client }),
        /MANIFEST_AUTHENTICATION/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
);
