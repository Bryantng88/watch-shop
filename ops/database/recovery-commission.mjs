import { readFile } from 'node:fs/promises';
import { connectionEnv, pg } from './recovery-backup.mjs';
const file = process.argv[2],
  apply = process.argv[3] === '--apply';
if (!file)
  throw Error('Usage: recovery-commission.mjs PRIVATE_CONFIG [--apply]');
const config = JSON.parse(await readFile(file, 'utf8'));
const q = (s) => '"' + s.replaceAll('"', '""') + '"',
  lit = (s) => "'" + s.replaceAll("'", "''") + "'";
for (const provider of ['nas', 'supabase']) {
  const p = config.profiles[provider],
    runtime = connectionEnv(p.runtimeUrl);
  if (
    !/^[a-z][a-z0-9_]{2,62}$/.test(p.runtimeRole || '') ||
    runtime.PGUSER.split('.')[0] !== p.runtimeRole ||
    runtime.PGPASSWORD.length < 32
  )
    throw Error('DEDICATED_RUNTIME_ROLE_AND_STRONG_PASSWORD_REQUIRED');
  // Never alter/rotate an existing role's password implicitly. Initial creation is
  // explicit and subsequent credential rotation is a separate reviewed operation.
  const text = `SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD %L', ${lit(p.runtimeRole)}, ${lit(runtime.PGPASSWORD)}) WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname=${lit(p.runtimeRole)});\n\\gexec\nGRANT CONNECT ON DATABASE ${q(connectionEnv(p.url).PGDATABASE)} TO ${q(p.runtimeRole)};\nGRANT USAGE ON SCHEMA public TO ${q(p.runtimeRole)};\nGRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ${q(p.runtimeRole)};\nGRANT USAGE,SELECT,UPDATE ON ALL SEQUENCES IN SCHEMA public TO ${q(p.runtimeRole)};\nALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO ${q(p.runtimeRole)};\nALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE,SELECT,UPDATE ON SEQUENCES TO ${q(p.runtimeRole)};`;
  if (apply)
    await pg('psql', ['-X', '-v', 'ON_ERROR_STOP=1'], p.url, { input: text });
  console.log(JSON.stringify({ provider, validated: true, applied: apply }));
}
