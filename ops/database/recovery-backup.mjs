import { signManifest, verifyManifest } from './recovery-policy.mjs';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, stat, statfs, rename, rm, open } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';

export function connectionEnv(raw) {
  if (typeof raw !== 'string' || /[\r\n\0]/.test(raw))
    throw Error('INVALID_DATABASE_PROFILE');
  const u = new URL(raw);
  if (
    !['postgres:', 'postgresql:'].includes(u.protocol) ||
    !u.hostname ||
    !u.pathname.slice(1)
  )
    throw Error('INVALID_DATABASE_PROFILE');
  return {
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGSSLMODE: u.searchParams.get('sslmode') || 'require',
    PGCONNECT_TIMEOUT: '10',
    PGAPPNAME: 'watchshop-recovery',
    PGTZ: 'UTC',
  };
}
export function keyFromHex(raw) {
  if (!/^[a-f0-9]{64}$/i.test(raw || '')) throw Error('INVALID_ENCRYPTION_KEY');
  return Buffer.from(raw, 'hex');
}
export async function checksum(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
export async function encrypt(source, destination, key) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, iv);
  await pipeline(
    createReadStream(source),
    cipher,
    createWriteStream(destination, { mode: 0o600, flags: 'wx' }),
  );
  return {
    algorithm: 'aes-256-gcm',
    iv: iv.toString('hex'),
    tag: cipher.getAuthTag().toString('hex'),
  };
}
export async function decrypt(source, destination, key, metadata) {
  if (
    metadata.algorithm !== 'aes-256-gcm' ||
    !/^[a-f0-9]{24}$/.test(metadata.iv) ||
    !/^[a-f0-9]{32}$/.test(metadata.tag)
  )
    throw Error('INVALID_ENCRYPTION_METADATA');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(metadata.iv, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(metadata.tag, 'hex'));
  try {
    await pipeline(
      createReadStream(source),
      decipher,
      createWriteStream(destination, { mode: 0o600, flags: 'wx' }),
    );
  } catch {
    await rm(destination, { force: true });
    throw Error('BACKUP_AUTHENTICATION_FAILED');
  }
}
export async function pg(command, args, url, { input } = {}) {
  if (!['pg_dump', 'pg_restore', 'psql'].includes(command))
    throw Error('INVALID_TOOL');
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...connectionEnv(url) },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '',
      failed = false;
    const timer = setTimeout(
      () => {
        failed = true;
        child.kill('SIGTERM');
      },
      30 * 60 * 1000,
    );
    child.stdout.on('data', (b) => {
      out += b;
      if (out.length > 4 * 1024 * 1024) {
        failed = true;
        child.kill('SIGTERM');
      }
    });
    // Provider errors may contain URLs/credentials. Never persist them in job/browser logs.
    child.stderr.resume();
    child.once('error', () => {
      clearTimeout(timer);
      reject(Error('DATABASE_TOOL_UNAVAILABLE'));
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && !failed) resolve(out);
      else reject(Error('DATABASE_TOOL_FAILED_' + command.toUpperCase()));
    });
    child.stdin.end(input);
  });
}
export async function atomicJson(path, value) {
  const temp = path + '.' + randomBytes(8).toString('hex') + '.tmp',
    file = await open(temp, 'wx', 0o600);
  try {
    await file.writeFile(JSON.stringify(value));
    await file.sync();
  } finally {
    await file.close();
  }
  await rename(temp, path);
  const directory = await open((await import('node:path')).dirname(path), 'r');
  try {
    await directory.sync();
  } finally {
    await directory.close();
  }
}
export function storage(config) {
  const u = new URL(config.endpoint);
  if (
    u.protocol !== 'https:' ||
    !u.hostname.endsWith('.supabase.co') ||
    u.username ||
    u.password ||
    u.search ||
    u.hash
  )
    throw Error('OFFSITE_MUST_BE_SUPABASE_TLS');
  if (!/^[a-z0-9][a-z0-9-]{2,62}$/.test(config.bucket))
    throw Error('INVALID_BACKUP_BUCKET');
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region || 'ap-southeast-1',
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    maxAttempts: 3,
  });
}
export async function uploadVerified(client, bucket, key, file, tempDir) {
  const expected = await checksum(file),
    size = (await stat(file)).size;
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: createReadStream(file),
      ContentLength: size,
      ContentType: 'application/octet-stream',
    }),
  );
  const check = join(tempDir, 'remote-' + randomBytes(8).toString('hex'));
  try {
    const r = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    await pipeline(
      r.Body,
      createWriteStream(check, { mode: 0o600, flags: 'wx' }),
    );
    if ((await checksum(check)) !== expected)
      throw Error('OFFSITE_CHECKSUM_MISMATCH');
  } finally {
    await rm(check, { force: true });
  }
  return expected;
}
export async function backup(config, provider, root, options = {}) {
  if (!['nas', 'supabase'].includes(provider)) throw Error('INVALID_PROVIDER');
  await mkdir(root, { recursive: true, mode: 0o700 });
  const disk = await statfs(root);
  if ([0x01021994, 0x858458f6].includes(disk.type))
    throw Error('BACKUP_REQUIRES_PERSISTENT_FILESYSTEM');
  if (disk.bavail * disk.bsize < 256 * 1024 * 1024)
    throw Error('BACKUP_DISK_SPACE_LOW');
  const profile = config.profiles[provider];
  if (!profile?.url) throw Error('MISSING_DATABASE_PROFILE');
  const id =
      new Date().toISOString().replace(/[-:.]/g, '') +
      '-' +
      randomBytes(8).toString('hex'),
    dir = join(root, id);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const dump = join(dir, 'database.dump'),
    sealed = join(dir, 'database.enc');
  const beganAt = new Date().toISOString();
  try {
    await pg(
      'pg_dump',
      [
        '--format=custom',
        '--compress=6',
        '--schema=public',
        '--no-owner',
        '--no-privileges',
        '--file',
        dump,
      ],
      profile.url,
    );
    const listing = await pg('pg_restore', ['--list', dump], profile.url);
    const tables = archiveTables(listing);
    const plainSha256 = await checksum(dump),
      encryption = await encrypt(
        dump,
        sealed,
        keyFromHex(config.encryptionKey),
      );
    const client = options.client || storage(config.offsite),
      objectKey = `watchshop/${id}/database.enc`;
    const encryptedSha256 = await uploadVerified(
      client,
      config.offsite.bucket,
      objectKey,
      sealed,
      dir,
    );
    const unsigned = {
      version: 1,
      id,
      provider,
      beganAt,
      snapshotCompletedAt: new Date().toISOString(),
      plainSha256,
      encryptedSha256,
      encryption,
      objectKey,
      keyId: config.keyId,
      schema: 'public',
      tables,
      restoreVerifiedAt: null,
    };
    const manifest = {
      ...unsigned,
      mac: signManifest(unsigned, keyFromHex(config.encryptionKey)),
    };
    await atomicJson(join(dir, 'manifest.json'), manifest);
    await uploadVerified(
      client,
      config.offsite.bucket,
      `watchshop/${id}/manifest.json`,
      join(dir, 'manifest.json'),
      dir,
    );
    await atomicJson(join(root, 'latest.json'), manifest);
    return manifest;
  } finally {
    await rm(dump, { force: true });
  }
}
export async function downloadBackup(config, id, root, options = {}) {
  if (!/^[0-9TZ]+-[a-f0-9]{16}$/.test(id)) throw Error('INVALID_BACKUP_ID');
  const client = options.client || storage(config.offsite),
    dir = join(root, 'restore-' + randomBytes(12).toString('hex'));
  await mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    const remote = await client.send(
      new GetObjectCommand({
        Bucket: config.offsite.bucket,
        Key: `watchshop/${id}/manifest.json`,
      }),
    );
    const raw = await remote.Body.transformToString();
    if (raw.length > 16384) throw Error('INVALID_MANIFEST');
    const m = verifyManifest(JSON.parse(raw), keyFromHex(config.encryptionKey));
    if (
      m.version !== 1 ||
      m.id !== id ||
      m.keyId !== config.keyId ||
      m.objectKey !== `watchshop/${id}/database.enc` ||
      !Array.isArray(m.tables) ||
      m.tables.some(
        (t) => typeof t !== 'string' || !/^[A-Za-z0-9_]+$/.test(t),
      ) ||
      !/^[a-f0-9]{64}$/.test(m.encryptedSha256) ||
      !/^[a-f0-9]{64}$/.test(m.plainSha256)
    )
      throw Error('INVALID_MANIFEST');
    const r = await client.send(
      new GetObjectCommand({ Bucket: config.offsite.bucket, Key: m.objectKey }),
    );
    const sealed = join(dir, 'database.enc'),
      dump = join(dir, 'database.dump');
    await pipeline(
      r.Body,
      createWriteStream(sealed, { mode: 0o600, flags: 'wx' }),
    );
    if ((await checksum(sealed)) !== m.encryptedSha256)
      throw Error('OFFSITE_CHECKSUM_MISMATCH');
    await decrypt(sealed, dump, keyFromHex(config.encryptionKey), m.encryption);
    if ((await checksum(dump)) !== m.plainSha256)
      throw Error('PLAINTEXT_CHECKSUM_MISMATCH');
    return { manifest: m, dir, dump };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}
export async function restoreDrill(config, id, root, options = {}) {
  const url = config.drillUrl,
    env = connectionEnv(url);
  if (!env.PGDATABASE.endsWith('_recovery_drill'))
    throw Error('DRILL_REQUIRES_ISOLATED_DATABASE');
  for (const p of Object.values(config.profiles)) {
    const live = connectionEnv(p.url);
    if (
      live.PGHOST === env.PGHOST &&
      live.PGPORT === env.PGPORT &&
      live.PGDATABASE === env.PGDATABASE
    )
      throw Error('DRILL_EQUALS_LIVE_DATABASE');
  }
  const artifact = await downloadBackup(config, id, root, options);
  try {
    await pg('pg_restore', ['--list', artifact.dump], url);
    await pg(
      'pg_restore',
      [
        '--clean',
        '--if-exists',
        '--single-transaction',
        '--exit-on-error',
        '--no-owner',
        '--no-privileges',
        '--schema=public',
        '--dbname',
        env.PGDATABASE,
        artifact.dump,
      ],
      url,
    );
    await verifyRestoredTables(url, artifact.manifest.tables);
    const result = await pg(
      'psql',
      [
        '-X',
        '-v',
        'ON_ERROR_STOP=1',
        '-At',
        '-c',
        'SELECT count(*) FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
      ],
      url,
    );
    if (
      !Number.isSafeInteger(Number(result.trim())) ||
      Number(result.trim()) < 1
    )
      throw Error('RESTORE_MIGRATION_HISTORY_MISSING');
    return {
      backupId: id,
      backup: {
        id: artifact.manifest.id,
        provider: artifact.manifest.provider,
        beganAt: artifact.manifest.beganAt,
        snapshotCompletedAt: artifact.manifest.snapshotCompletedAt,
      },
      verifiedAt: new Date().toISOString(),
      scope:
        'archive decryption, transactional restore and migration history; domain acceptance is separately required',
      migrations: Number(result.trim()),
    };
  } finally {
    await rm(artifact.dir, { recursive: true, force: true });
  }
}

export async function verifyRestoredTables(url, expected) {
  const actual = (
    await pg(
      'psql',
      [
        '-X',
        '-v',
        'ON_ERROR_STOP=1',
        '-At',
        '-c',
        "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
      ],
      url,
    )
  )
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .sort();
  if (JSON.stringify(actual) !== JSON.stringify([...expected].sort()))
    throw Error('RESTORED_SCHEMA_HAS_MISSING_OR_EXTRA_TABLES');
}
export function archiveTables(listing) {
  return listing
    .split(/\r?\n/)
    .map(
      (line) =>
        line.match(
          /^\d+;\s+\d+\s+\d+\s+TABLE public ([A-Za-z0-9_]+) \S+$/,
        )?.[1],
    )
    .filter(Boolean)
    .sort();
}
