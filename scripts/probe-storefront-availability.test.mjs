import assert from 'node:assert/strict';
import test from 'node:test';
import { probeStorefront } from './probe-storefront-availability.mjs';

test('availability probes are sequential and bounded to two public paths', async () => {
  const paths = [];
  let active = 0;
  const result = await probeStorefront('https://example.test', async (url, options) => {
    assert.equal(++active, 1);
    assert.ok(options.signal instanceof AbortSignal);
    paths.push(url.pathname);
    await new Promise(resolve => setTimeout(resolve, 1));
    active--;
    return new Response('ok', { status: 200 });
  });
  assert.equal(result.ok, true);
  assert.deepEqual(paths, ['/', '/products']);
});

test('HTTP failure or network timeout produces a non-healthy result without logging response content', async () => {
  const result = await probeStorefront('https://example.test', async (url) => {
    if (url.pathname === '/') return new Response('private error detail', { status: 504 });
    throw Error('network timeout with secret details');
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.results.map(row => row.status), [504, 0]);
  assert.doesNotMatch(JSON.stringify(result), /private|secret/);
});

test('probe refuses credential-bearing or non-HTTP destinations', async () => {
  await assert.rejects(probeStorefront('https://user:password@example.test'));
  await assert.rejects(probeStorefront('file:///etc/passwd'));
});
