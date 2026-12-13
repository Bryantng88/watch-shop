import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { connectionEnv, pg } from './recovery-backup.mjs';
const q = (s) => '"' + s.replaceAll('"', '""') + '"';
const lit = (s) => "'" + s.replaceAll("'", "''") + "'";
const reviewedRlsTables = new Set(['Bank', 'ProductImage']);
export async function grantRuntimePrivileges(profile, roleNames) {
  if (
    !roleNames.length ||
    roleNames.some((n) => !/^[a-z][a-z0-9_]{2,62}$/.test(n)) ||
    !roleNames.includes(profile.runtimeRole)
  )
    throw Error('DEDICATED_RUNTIME_ROLE_REQUIRED');
  const tables = (
    await pg(
      'psql',
      [
        '-X',
        '-v',
        'ON_ERROR_STOP=1',
        '-At',
        '-c',
        "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity ORDER BY c.relname",
      ],
      profile.url,
    )
  )
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  if (tables.some((t) => !reviewedRlsTables.has(t)))
    throw Error('RLS_TABLE_REQUIRES_REVIEW');
  const predicate = `current_user::text IN (${roleNames.map(lit).join(',')})`;
  const policies = tables
    .map(
      (t) =>
        `DROP POLICY IF EXISTS watchshop_app_runtime ON public.${q(t)}; CREATE POLICY watchshop_app_runtime ON public.${q(t)} FOR ALL TO PUBLIC USING (${predicate}) WITH CHECK (${predicate});`,
    )
    .join('\n');
  await pg('psql', ['-X', '-v', 'ON_ERROR_STOP=1'], profile.url, {
    input: `BEGIN; GRANT CONNECT ON DATABASE ${q(connectionEnv(profile.url).PGDATABASE)} TO ${q(profile.runtimeRole)}; GRANT USAGE ON SCHEMA public TO ${q(profile.runtimeRole)}; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ${q(profile.runtimeRole)}; GRANT USAGE,SELECT,UPDATE ON ALL SEQUENCES IN SCHEMA public TO ${q(profile.runtimeRole)}; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO ${q(profile.runtimeRole)}; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE,SELECT,UPDATE ON SEQUENCES TO ${q(profile.runtimeRole)}; ${policies} COMMIT;`,
  });
}
export async function verifyRuntimeAccess(profile) {
  const user = (
    await pg(
      'psql',
      ['-X', '-v', 'ON_ERROR_STOP=1', '-At', '-c', 'SELECT current_user'],
      profile.runtimeUrl,
    )
  ).trim();
  if (user !== profile.runtimeRole) throw Error('RUNTIME_ROLE_MISMATCH');
  for (const table of reviewedRlsTables) {
    const exists = (
      await pg(
        'psql',
        [
          '-X',
          '-v',
          'ON_ERROR_STOP=1',
          '-At',
          '-c',
          `SELECT coalesce(to_regclass('public.${q(table)}')::text,'')`,
        ],
        profile.url,
      )
    ).trim();
    if (!exists) continue;
    const query = `SELECT count(*) FROM public.${q(table)}`;
    const owner = (
      await pg(
        'psql',
        ['-X', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query],
        profile.url,
      )
    ).trim();
    const runtime = (
      await pg(
        'psql',
        ['-X', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query],
        profile.runtimeUrl,
      )
    ).trim();
    if (owner !== runtime) throw Error('RUNTIME_RLS_ACCESS_MISMATCH');
  }
}
export async function commission(config, apply) {
  const roles = Object.values(config.profiles).map((p) => p.runtimeRole);
  for (const provider of ['nas', 'supabase']) {
    const p = config.profiles[provider],
      runtime = connectionEnv(p.runtimeUrl);
    if (
      !/^[a-z][a-z0-9_]{2,62}$/.test(p.runtimeRole || '') ||
      runtime.PGUSER.split('.')[0] !== p.runtimeRole ||
      runtime.PGPASSWORD.length < 32
    )
      throw Error('DEDICATED_RUNTIME_ROLE_AND_STRONG_PASSWORD_REQUIRED');
    if (apply) {
      await pg('psql', ['-X', '-v', 'ON_ERROR_STOP=1'], p.url, {
        input: `SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', ${lit(p.runtimeRole)}, ${lit(runtime.PGPASSWORD)}) WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname=${lit(p.runtimeRole)});\n\\gexec\n`,
      });
      await grantRuntimePrivileges(p, roles);
    }
    console.log(JSON.stringify({ provider, validated: true, applied: apply }));
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    if (!process.argv[2]) throw Error('PRIVATE_CONFIG_REQUIRED');
    const c = JSON.parse(await readFile(process.argv[2], 'utf8'));
    await commission(c, process.argv[3] === '--apply');
  } catch (e) {
    console.error(
      /^[A-Z_]+$/.test(e.message) ? e.message : 'DATABASE_COMMISSION_FAILED',
    );
    process.exitCode = 1;
  }
}
