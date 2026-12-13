import { createHmac, timingSafeEqual } from 'node:crypto';
export const ACTIONS = [
  'backup',
  'drill',
  'preflight',
  'switch',
  'preflight-recovery',
  'recover',
];
export const PROVIDERS = ['nas', 'supabase'];
export function validateRequest(value, state, now = Date.now()) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype)
    throw Error('INVALID_REQUEST');
  if (
    !ACTIONS.includes(value.action) ||
    !PROVIDERS.includes(value.provider) ||
    !Number.isSafeInteger(value.epoch) ||
    value.epoch !== state.epoch
  )
    throw Error('STALE_OR_INVALID_REQUEST');
  if (
    typeof value.actor !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(value.actor)
  )
    throw Error('INVALID_ACTOR');
  if (state.pending) throw Error('OPERATION_IN_PROGRESS');
  if (value.action === 'switch') {
    if (value.provider === state.primary) throw Error('TARGET_ALREADY_PRIMARY');
    if (
      value.confirmation !==
      `CHUYEN ${value.provider.toUpperCase()} ${state.epoch}`
    )
      throw Error('CONFIRMATION_REQUIRED');
    const gate = state.preflight;
    if (
      !gate ||
      gate.mode === 'recovery' ||
      gate.provider !== value.provider ||
      gate.epoch !== state.epoch ||
      !gate.ready ||
      !Number.isFinite(Date.parse(gate.at)) ||
      now - Date.parse(gate.at) > 10 * 60 * 1000 ||
      now < Date.parse(gate.at)
    )
      throw Error('FRESH_PREFLIGHT_REQUIRED');
  }
  if (
    ['drill', 'preflight-recovery', 'recover'].includes(value.action) &&
    !/^[0-9TZ]+-[a-f0-9]{16}$/.test(value.backupId || '')
  )
    throw Error('BACKUP_REQUIRED');
  if (value.action === 'recover') {
    const gate = state.preflight;
    if (
      state.primary !== 'nas' ||
      value.provider !== 'supabase' ||
      value.acknowledgeDataLoss !== true ||
      value.confirmation !== `PHUC HOI SUPABASE ${state.epoch}`
    )
      throw Error('EXPLICIT_RECOVERY_AND_DATA_LOSS_ACK_REQUIRED');
    if (
      !gate ||
      gate.mode !== 'recovery' ||
      gate.backupId !== value.backupId ||
      gate.epoch !== state.epoch ||
      !gate.ready ||
      !Number.isFinite(Date.parse(gate.at)) ||
      now < Date.parse(gate.at) ||
      now - Date.parse(gate.at) > 600000
    )
      throw Error('FRESH_RECOVERY_PREFLIGHT_REQUIRED');
  }
  return {
    action: value.action,
    provider: value.provider,
    epoch: value.epoch,
    actor: value.actor,
    ...(['drill', 'preflight-recovery', 'recover'].includes(value.action)
      ? { backupId: value.backupId }
      : {}),
  };
}
export function authenticate(supplied, expected) {
  if (
    typeof expected !== 'string' ||
    expected.length < 32 ||
    typeof supplied !== 'string'
  )
    return false;
  const a = Buffer.from(supplied),
    b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function signManifest(value, key) {
  return createHmac('sha256', key).update(JSON.stringify(value)).digest('hex');
}
export function verifyManifest(value, key) {
  const { mac, ...plain } = value;
  if (
    typeof mac !== 'string' ||
    !/^[a-f0-9]{64}$/.test(mac) ||
    !authenticate(mac, signManifest(plain, key))
  )
    throw Error('MANIFEST_AUTHENTICATION_FAILED');
  return plain;
}
