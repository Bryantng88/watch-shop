import { createHash } from 'node:crypto';
import { authenticate } from './recovery-policy.mjs';
export function operatorAuthorized(key, expectedHash) {
  if (
    typeof key !== 'string' ||
    key.length < 32 ||
    key.length > 256 ||
    typeof expectedHash !== 'string' ||
    !/^[a-f0-9]{64}$/.test(expectedHash)
  )
    return false;
  return authenticate(
    createHash('sha256').update(key).digest('hex'),
    expectedHash,
  );
}
export function operatorOriginAllowed(origin, configured) {
  try {
    const expected = new URL(configured);
    return (
      expected.protocol === 'https:' &&
      expected.origin === configured &&
      origin === configured
    );
  } catch {
    return false;
  }
}
