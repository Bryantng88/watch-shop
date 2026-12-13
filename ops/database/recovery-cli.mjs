import { readFile } from 'node:fs/promises';
const [file, action = 'status', provider, epoch, backupId, confirmation] =
  process.argv.slice(2);
if (!file) throw Error('PRIVATE_CONFIG_FILE_REQUIRED');
const config = JSON.parse(await readFile(file, 'utf8'));
const body =
  action === 'status'
    ? undefined
    : {
        action,
        provider,
        epoch: Number(epoch),
        actor: 'infrastructure-operator',
        ...(backupId && backupId !== '-' ? { backupId } : {}),
        ...(confirmation
          ? { confirmation, acknowledgeDataLoss: action === 'recover' }
          : {}),
      };
const r = await fetch(
  'http://127.0.0.1:8088/' + (action === 'status' ? 'status' : 'operations'),
  {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-recovery-secret': config.controlSecret,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10000),
  },
);
console.log(await r.text());
if (!r.ok) process.exitCode = 1;
