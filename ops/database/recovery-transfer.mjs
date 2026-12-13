import {
  managedNasIdentityMatches,
  resolveNasFence,
} from './recovery-fence.mjs';
import {
  grantRuntimePrivileges,
  verifyRuntimeAccess,
} from './recovery-commission.mjs';
import {
  readFile,
  writeFile,
  rm,
  access,
  mkdir,
  rmdir,
  open,
  rename,
} from 'node:fs/promises';
import { join, isAbsolute } from 'node:path';
import {
  backup,
  downloadBackup,
  restoreDrill,
  pg,
  connectionEnv,
  verifyRestoredTables,
} from './recovery-backup.mjs';
import { updateProfileFile } from './recovery-environment.mjs';
import {
  docker,
  inventory,
  replaceClient,
  waitClient,
  environment,
  databaseIdentity,
  containerCommand,
  verifyNamespace,
} from './recovery-docker.mjs';
const fresh = (at, maxAge) =>
  Number.isFinite(Date.parse(at)) &&
  Date.now() >= Date.parse(at) &&
  Date.now() - Date.parse(at) <= maxAge;
const quote = (s) => '"' + String(s).replaceAll('"', '""') + '"';
const literal = (s) => "'" + String(s).replaceAll("'", "''") + "'";
async function sql(url, text) {
  return (
    await pg('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-At'], url, {
      input: text,
    })
  ).trim();
}
async function noRunningJobs(url) {
  for (const table of [
    'PersonalCodexRun',
    'OrderCodexProposal',
    'SalesCodexIntake',
    'CustomerAssistantConversation',
  ]) {
    if (
      (await sql(
        url,
        `SELECT COALESCE(to_regclass('public.${quote(table)}')::text,'');`,
      )) &&
      Number(
        await sql(
          url,
          `SELECT count(*) FROM public.${quote(table)} WHERE status::text='RUNNING';`,
        ),
      ) > 0
    )
      throw Error('RUNNING_EXTERNAL_JOBS_MUST_DRAIN');
  }
}
async function roleReady(profile, active) {
  if (
    !/^[a-z][a-z0-9_]{2,62}$/.test(profile.runtimeRole || '') ||
    !profile.runtimeUrl
  )
    throw Error('DEDICATED_RUNTIME_ROLE_REQUIRED');
  const found = await sql(
    profile.url,
    `SELECT count(*) FROM pg_roles WHERE rolname=${literal(profile.runtimeRole)} AND NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication AND NOT rolbypassrls;`,
  );
  if (found !== '1') throw Error('RUNTIME_ROLE_TOO_PRIVILEGED_OR_MISSING');
  const user = active
    ? await sql(profile.runtimeUrl, 'SELECT current_user;')
    : connectionEnv(profile.runtimeUrl).PGUSER.split('.')[0];
  if (user !== profile.runtimeRole) throw Error('RUNTIME_ROLE_MISMATCH');
}
async function ingressReady(config) {
  if (
    !Array.isArray(config.ingress) ||
    !config.ingress.length ||
    !isAbsolute(config.hostMaintenanceDir || '')
  )
    throw Error('MAINTENANCE_INGRESS_REQUIRED');
  for (const name of config.ingress) {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw Error('INVALID_INGRESS');
    const c = await docker('GET', `/containers/${name}/json`);
    if (
      !c.State.Running ||
      !c.Mounts.some(
        (m) =>
          m.Source === config.hostMaintenanceDir &&
          m.Destination === '/watchshop-recovery' &&
          !m.RW,
      )
    )
      throw Error('INGRESS_MAINTENANCE_MOUNT_MISSING');
    // nginx -T evidence is required in commissioning; mount alone does not prove routing coverage.
  }
  if (!fresh(config.ingressVerifiedAt, 7 * 86400000))
    throw Error('INGRESS_DRILL_REQUIRED');
}
function backgroundClients(config) {
  if (
    !Array.isArray(config.backgroundClients) ||
    new Set(config.backgroundClients).size !==
      config.backgroundClients.length ||
    config.backgroundClients.some((name) => !config.clients?.includes(name))
  )
    throw Error('BACKGROUND_PRODUCER_INVENTORY_REQUIRED');
  return new Set(config.backgroundClients);
}
async function verifyTargetRecoveryPoint(
  config,
  state,
  provider,
  save,
  adapters,
) {
  const snapshot = await backup(config, provider, config.backupDir, adapters);
  const drill = await restoreDrill(
    config,
    snapshot.id,
    config.backupDir,
    adapters,
  );
  state.backup = snapshot;
  state.drill = drill;
  state.verifiedBackup = drill.backup;
  state.transfer.targetRecoveryBackupId = snapshot.id;
  await save();
}
async function startBackground(replacements, config) {
  const names = backgroundClients(config);
  for (const item of replacements)
    if (names.has(item.name)) {
      await docker('POST', `/containers/${item.newId}/start`);
      await waitClient(item.newId);
      const c = await docker('GET', `/containers/${item.newId}/json`);
      if (c.HostConfig.NetworkMode?.startsWith('container:'))
        await verifyNamespace(item.newId);
    }
}
export async function preflight(config, state) {
  const checks = [];
  for (const [name, fn] of [
    [
      'profiles',
      async () => {
        if (
          state.primary === 'nas' &&
          config.initialPrimary !== 'nas' &&
          state.epoch === 0
        )
          throw Error('INVALID_INITIAL_PRIMARY');
        for (const p of Object.values(config.profiles)) {
          connectionEnv(p.url);
          connectionEnv(p.runtimeUrl);
        }
        if (
          config.profiles.nas.runtimeRole ===
          config.profiles.supabase.runtimeRole
        )
          throw Error('RUNTIME_ROLES_MUST_DIFFER');
        if (
          databaseIdentity(config.profiles.nas.url) ===
          databaseIdentity(config.profiles.supabase.url)
        )
          throw Error('PROFILES_MUST_DIFFER');
      },
    ],
    [
      'postgresVersion',
      async () => {
        for (const p of Object.values(config.profiles)) {
          const version = Number(await sql(p.url, 'SHOW server_version_num;'));
          if (!Number.isInteger(version) || Math.floor(version / 10000) !== 17)
            throw Error('POSTGRES_17_REQUIRED');
        }
      },
    ],
    [
      'nasDurability',
      async () => {
        for (const name of [
          'fsync',
          'full_page_writes',
          'synchronous_commit',
          'data_checksums',
        ])
          if (
            (await sql(config.profiles.nas.url, 'SHOW ' + name + ';')) !== 'on'
          )
            throw Error('NAS_DURABILITY_SETTINGS_REQUIRED');
      },
    ],
    [
      'runtimeRoles',
      async () => {
        await roleReady(config.profiles.nas, state.primary === 'nas');
        await roleReady(config.profiles.supabase, state.primary === 'supabase');
      },
    ],
    [
      'databaseWriters',
      async () => {
        for (const p of Object.values(config.profiles)) {
          const cron = await sql(
            p.url,
            "SELECT COALESCE(to_regclass('cron.job')::text,'');",
          );
          if (
            cron &&
            Number(
              await sql(p.url, 'SELECT count(*) FROM cron.job WHERE active;'),
            ) > 0
          )
            throw Error('DATABASE_SCHEDULED_WRITERS_EXIST');
          if (
            Number(
              await sql(
                p.url,
                'SELECT count(*) FROM pg_subscription WHERE subenabled;',
              ),
            ) > 0
          )
            throw Error('DATABASE_REPLICATION_WRITERS_EXIST');
        }
      },
    ],
    [
      'activeExternalJobs',
      () => noRunningJobs(config.profiles[state.primary].url),
    ],
    ['writers', () => inventory(config, state.primary)],
    ['backgroundProducers', () => backgroundClients(config)],
    [
      'nasIdentity',
      async () => {
        const daemon = await docker('GET', '/info');
        const c = await docker(
          'GET',
          `/containers/${config.nasDatabaseContainer}/json`,
        );
        if (
          !managedNasIdentityMatches(config, daemon, c) ||
          !config.nasClusterSystemId ||
          (await sql(
            config.profiles.nas.url,
            'SELECT system_identifier::text FROM pg_control_system();',
          )) !== config.nasClusterSystemId
        )
          throw Error('COMMISSIONED_NAS_IDENTITY_REQUIRED');
      },
    ],
    ['maintenanceIngress', () => ingressReady(config)],
    [
      'independentOperator',
      async () => {
        if (
          !/^[a-f0-9]{64}$/.test(config.operatorSecretHash || '') ||
          !config.operatorOrigin?.startsWith('https://') ||
          !fresh(config.operatorIngressVerifiedAt, 7 * 86400000)
        )
          throw Error('INDEPENDENT_OPERATOR_PORTAL_REQUIRED');
      },
    ],
    [
      'externalKeyCustody',
      async () => {
        if (!config.externalKeyEscrowVerifiedAt || !config.keyId)
          throw Error('EXTERNAL_KEY_CUSTODY_REQUIRED');
      },
    ],
    [
      'restoreDrill',
      async () => {
        if (
          !state.drill ||
          state.backup?.provider !== state.primary ||
          state.drill.backupId !== state.backup?.id ||
          !fresh(state.drill.verifiedAt, 86400000)
        )
          throw Error('CURRENT_RESTORE_DRILL_REQUIRED');
      },
    ],
    [
      'releaseAcceptance',
      async () => {
        if (
          !fresh(config.acceptanceVerifiedAt, 86400000) ||
          !config.releaseCommit?.match(/^[a-f0-9]{40}$/)
        )
          throw Error('DOMAIN_ACCEPTANCE_REQUIRED');
      },
    ],
    [
      'persistentConfiguration',
      async () => {
        if (!config.envFiles?.length)
          throw Error('PERSISTENT_ENV_INVENTORY_REQUIRED');
        for (const file of config.envFiles) {
          if (!['runtime', 'ops'].includes(file.kind) || !isAbsolute(file.path))
            throw Error('ENV_PATH_AND_KIND_REQUIRED');
          await access(file.path);
        }
      },
    ],
  ]) {
    try {
      await fn();
      checks.push({ name, ok: true });
    } catch (error) {
      checks.push({
        name,
        ok: false,
        code: /^[A-Z_]+$/.test(error.message) ? error.message : 'CHECK_FAILED',
      });
    }
  }
  return {
    ready: checks.every((c) => c.ok),
    checks,
    at: new Date().toISOString(),
  };
}
async function fingerprint(url) {
  const tables = (
    await sql(
      url,
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename;",
    )
  )
    .split(/\r?\n/)
    .filter(Boolean)
    .sort();
  const result = [];
  for (const table of tables) {
    const t = quote(table);
    const hash = await sql(
      url,
      `SELECT json_build_array(count(*), md5(COALESCE(string_agg(md5(to_jsonb(t)::text),'' ORDER BY md5(to_jsonb(t)::text)),''))) FROM public.${t} t;`,
    );
    result.push([table, hash]);
  }
  const sequences = await sql(
    url,
    'SELECT schemaname,sequencename,last_value FROM pg_sequences WHERE schemaname=\'public\' ORDER BY sequencename COLLATE "C";',
  );
  return JSON.stringify({ tables: result, sequences });
}
export async function switchPrimary(config, state, job, save, adapters = {}) {
  await mkdir(join(config.stateDir, 'data-plane.lock'), { mode: 0o700 });
  const root = config.backupDir,
    source = config.profiles[state.primary],
    target = { ...config.profiles[job.provider], provider: job.provider },
    clients = await inventory(config, state.primary);
  const check = await preflight(config, state);
  if (!check.ready) throw Error('PREFLIGHT_FAILED');
  state.transfer = {
    jobId: job.id,
    from: state.primary,
    to: job.provider,
    phase: 'maintenance',
    clients: clients.map((c) => ({ name: c.Name.slice(1), id: c.Id })),
    replacements: [],
    openedWrites: false,
  };
  await save();
  // Stop *all* producers behind verified maintenance ingress. Never automatically
  // restart these clients after a failed restore: doing so could create two writers.
  await writeFile(
    join(config.maintenanceDir, 'maintenance'),
    'Database transfer in progress',
    { mode: 0o644, flag: 'wx' },
  );
  for (const c of [...clients].reverse())
    await docker('POST', `/containers/${c.Id}/stop?t=60`);
  await noRunningJobs(source.url);
  await sql(
    source.url,
    `ALTER ROLE ${quote(source.runtimeRole)} NOLOGIN; SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename=${literal(source.runtimeRole)} AND pid<>pg_backend_pid();`,
  );
  if (
    (await sql(
      source.url,
      `SELECT count(*) FROM pg_stat_activity WHERE usename=${literal(source.runtimeRole)};`,
    )) !== '0'
  )
    throw Error('SOURCE_FENCE_FAILED');
  state.transfer.phase = 'source-fenced';
  await save();
  // Preserve the target before changing it. Then capture and verify the final source.
  state.transfer.targetBackup = await backup(
    config,
    job.provider,
    root,
    adapters,
  );
  await save();
  const final = await backup(config, state.primary, root, adapters);
  state.backup = final;
  state.transfer.finalBackupId = final.id;
  state.transfer.phase = 'backed-up';
  await save();
  const sourceFingerprint = await fingerprint(source.url),
    artifact = await downloadBackup(config, final.id, root, adapters);
  try {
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
        connectionEnv(target.url).PGDATABASE,
        artifact.dump,
      ],
      target.url,
    );
  } finally {
    await rm(artifact.dir, { recursive: true, force: true });
  }
  if ((await fingerprint(target.url)) !== sourceFingerprint)
    throw Error('RESTORED_DATA_MISMATCH');
  await grantRuntimePrivileges(
    target,
    Object.values(config.profiles).map((p) => p.runtimeRole),
  );
  await sql(target.url, `ALTER ROLE ${quote(target.runtimeRole)} LOGIN;`);
  await verifyRuntimeAccess(target);
  await roleReady(target, true);
  await verifyTargetRecoveryPoint(config, state, job.provider, save, adapters);
  state.transfer.phase = 'restored-verified';
  await save();
  // Update canonical host config as well as live pools. Keep private old files for
  // operator recovery. Future release must never copy the retired DATABASE_URL.
  for (const mapping of config.envFiles) {
    const file = mapping.path;
    let text = await readFile(file, 'utf8');
    if (!/^DATABASE_URL=/m.test(text) || !/^DIRECT_URL=/m.test(text))
      throw Error('ENV_MAPPING_MISSING');
    await writeFile(file + '.db-' + job.id + '.before', text, {
      mode: 0o600,
      flag: 'wx',
    });
    text = updateProfileFile(text, target, mapping.kind);
    await atomicText(file, text);
  }
  const namespaceMap = {};
  for (const c of clients) {
    const deferred = backgroundClients(config).has(c.Name.slice(1));
    const replacement = await replaceClient(c, target, job.id, namespaceMap, {
      start: !deferred,
    });
    namespaceMap[c.Id] =
      namespaceMap[c.Id.slice(0, 12)] =
      namespaceMap[c.Name.slice(1)] =
        replacement.newId;
    state.transfer.replacements.push(replacement);
    await save();
    if (!deferred) {
      await waitClient(replacement.newId);
      if (c.HostConfig.NetworkMode?.startsWith('container:'))
        await verifyNamespace(replacement.newId);
    }
  }
  // Reinspect every recreated client; no URL credentials are serialized to status.
  for (const replacement of state.transfer.replacements) {
    const current = await docker(
        'GET',
        `/containers/${replacement.newId}/json`,
      ),
      env = environment(current);
    if (
      env.DATABASE_URL !== undefined &&
      env.DATABASE_URL !== target.runtimeUrl
    )
      throw Error('CLIENT_PROFILE_MISMATCH');
  }
  for (const name of config.ingress) {
    await containerCommand(name, ['nginx', '-t']);
    await containerCommand(name, ['nginx', '-s', 'reload']);
  }
  state.primary = job.provider;
  state.epoch++;
  state.preflight = null;
  state.transfer.phase = 'ready-to-open';
  await save();
  await startBackground(state.transfer.replacements, config);
  // Epoch commit comes before reopening ingress. A crash leaves maintenance on and
  // requires explicit operator inspection, not automatic retries of a restore.
  await rm(join(config.maintenanceDir, 'maintenance'));
  state.transfer.openedWrites = true;
  state.transfer.phase = 'complete';
  await save();
  await rmdir(join(config.stateDir, 'data-plane.lock'));
  return {
    primary: state.primary,
    epoch: state.epoch,
    finalBackupId: final.id,
  };
}
async function atomicText(path, value) {
  const temp = path + '.pending',
    file = await open(temp, 'wx', 0o600);
  try {
    await file.writeFile(value);
    await file.sync();
  } finally {
    await file.close();
  }
  await rename(temp, path);
  const { dirname } = await import('node:path');
  const directory = await open(dirname(path), 'r');
  try {
    await directory.sync();
  } finally {
    await directory.close();
  }
}
export { restoreDrill };

export async function recoveryPreflight(
  config,
  state,
  backupId,
  adapters = {},
) {
  const checks = [];
  for (const [name, fn] of [
    [
      'recoveryPoint',
      async () => {
        if (
          state.primary !== 'nas' ||
          !backupId ||
          backupId !== state.drill?.backupId ||
          !fresh(state.drill.verifiedAt, 86400000)
        )
          throw Error('VERIFIED_NAS_RECOVERY_POINT_REQUIRED');
        const a = await downloadBackup(
          config,
          backupId,
          config.backupDir,
          adapters,
        );
        try {
          if (a.manifest.provider !== 'nas') throw Error('NAS_BACKUP_REQUIRED');
        } finally {
          await rm(a.dir, { recursive: true, force: true });
        }
      },
    ],
    ['targetRuntimeRole', () => roleReady(config.profiles.supabase, false)],
    ['backgroundProducers', () => backgroundClients(config)],
    ['writers', () => inventory(config, state.primary, { allowStopped: true })],
    ['maintenanceIngress', () => ingressReady(config)],
    ['externalFence', () => resolveNasFence(config, state)],
    [
      'persistentConfiguration',
      async () => {
        if (!config.envFiles?.length)
          throw Error('PERSISTENT_ENV_INVENTORY_REQUIRED');
        for (const m of config.envFiles) {
          if (!['runtime', 'ops'].includes(m.kind) || !isAbsolute(m.path))
            throw Error('INVALID_ENV_MAPPING');
          await access(m.path);
        }
      },
    ],
  ]) {
    try {
      await fn();
      checks.push({ name, ok: true });
    } catch (error) {
      checks.push({
        name,
        ok: false,
        code: /^[A-Z_]+$/.test(error.message) ? error.message : 'CHECK_FAILED',
      });
    }
  }
  return {
    ready: checks.every((c) => c.ok),
    checks,
    at: new Date().toISOString(),
    mode: 'recovery',
    backupId,
  };
}
export async function recoverSupabase(config, state, job, save, adapters = {}) {
  const gate = await recoveryPreflight(config, state, job.backupId, adapters);
  if (!gate.ready) throw Error('RECOVERY_PREFLIGHT_FAILED');
  await mkdir(join(config.stateDir, 'data-plane.lock'), { mode: 0o700 });
  const target = { ...config.profiles.supabase, provider: 'supabase' },
    clients = await inventory(config, state.primary, { allowStopped: true });
  state.transfer = {
    jobId: job.id,
    from: 'nas',
    to: 'supabase',
    phase: 'disaster-maintenance',
    backupId: job.backupId,
    replacements: [],
    openedWrites: false,
  };
  await save();
  await writeFile(
    join(config.maintenanceDir, 'maintenance'),
    'Disaster recovery in progress',
    { mode: 0o644, flag: 'wx' },
  );
  for (const c of [...clients].reverse())
    if (c.State.Running) await docker('POST', `/containers/${c.Id}/stop?t=60`);
  const nasFence = await resolveNasFence(config, state);
  if (nasFence) {
    const c = nasFence;
    await docker('POST', `/containers/${c.Id}/update`, {
      RestartPolicy: { Name: 'no' },
    });
    if (c.State.Running) await docker('POST', `/containers/${c.Id}/stop?t=60`);
    for (const name of Object.keys(c.NetworkSettings.Networks))
      await docker('POST', `/networks/${encodeURIComponent(name)}/disconnect`, {
        Container: c.Id,
        Force: true,
      });
    const fenced = await docker('GET', `/containers/${c.Id}/json`);
    if (
      fenced.State.Running ||
      Object.keys(fenced.NetworkSettings.Networks).length
    )
      throw Error('NAS_FENCE_FAILED');
  }
  state.transfer.phase = 'disaster-source-fenced';
  await save();
  state.transfer.targetBackup = await backup(
    config,
    'supabase',
    config.backupDir,
    adapters,
  );
  await save();
  const artifact = await downloadBackup(
    config,
    job.backupId,
    config.backupDir,
    adapters,
  );
  try {
    if (artifact.manifest.provider !== 'nas')
      throw Error('NAS_BACKUP_REQUIRED');
    state.transfer.recoveryPointStartedAt = artifact.manifest.beganAt;
    await save();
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
        connectionEnv(target.url).PGDATABASE,
        artifact.dump,
      ],
      target.url,
    );
    await verifyRestoredTables(target.url, artifact.manifest.tables);
    const migrations = Number(
      await sql(
        target.url,
        'SELECT count(*) FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;',
      ),
    );
    if (!Number.isInteger(migrations) || migrations < 1)
      throw Error('RESTORE_MIGRATION_HISTORY_MISSING');
  } finally {
    await rm(artifact.dir, { recursive: true, force: true });
  }
  await grantRuntimePrivileges(
    target,
    Object.values(config.profiles).map((p) => p.runtimeRole),
  );
  await sql(target.url, `ALTER ROLE ${quote(target.runtimeRole)} LOGIN;`);
  await verifyRuntimeAccess(target);
  await roleReady(target, true);
  await verifyTargetRecoveryPoint(config, state, job.provider, save, adapters);
  for (const m of config.envFiles) {
    let text = await readFile(m.path, 'utf8');
    if (!/^DATABASE_URL=/m.test(text) || !/^DIRECT_URL=/m.test(text))
      throw Error('ENV_MAPPING_MISSING');
    await writeFile(m.path + '.db-' + job.id + '.before', text, {
      mode: 0o600,
      flag: 'wx',
    });
    text = updateProfileFile(text, target, m.kind);
    await atomicText(m.path, text);
  }
  const namespaceMap = {};
  for (const c of clients) {
    const deferred = backgroundClients(config).has(c.Name.slice(1));
    const replacement = await replaceClient(c, target, job.id, namespaceMap, {
      start: !deferred,
    });
    namespaceMap[c.Id] =
      namespaceMap[c.Id.slice(0, 12)] =
      namespaceMap[c.Name.slice(1)] =
        replacement.newId;
    state.transfer.replacements.push(replacement);
    await save();
    if (!deferred) {
      await waitClient(replacement.newId);
      if (c.HostConfig.NetworkMode?.startsWith('container:'))
        await verifyNamespace(replacement.newId);
    }
  }
  for (const name of config.ingress) {
    await containerCommand(name, ['nginx', '-t']);
    await containerCommand(name, ['nginx', '-s', 'reload']);
  }
  state.primary = 'supabase';
  state.epoch++;
  state.preflight = null;
  state.transfer.phase = 'disaster-ready-to-open';
  await save();
  await startBackground(state.transfer.replacements, config);
  await rm(join(config.maintenanceDir, 'maintenance'));
  state.transfer.openedWrites = true;
  state.transfer.phase = 'complete-with-recovery-point';
  await save();
  await rmdir(join(config.stateDir, 'data-plane.lock'));
  return { primary: 'supabase', epoch: state.epoch, backupId: job.backupId };
}
