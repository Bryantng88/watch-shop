import assert from 'node:assert/strict';
import test from 'node:test';
import { probeStorefront } from './probe-storefront-availability.mjs';
import { appendMonitorSample, acknowledgeMonitorSamples } from '../ops/notifications/storefront-monitor.mjs';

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

test('HTTP 200 streamed application errors are unhealthy and body reading stays bounded', async () => {
  const result = await probeStorefront('https://example.test', async () => new Response('Application error: a server-side exception has occurred', {status:200}));
  assert.equal(result.ok,false);
  assert.equal(result.results[0].applicationError,true);
  let cancelled=false;
  const large=await probeStorefront('https://example.test', async () => new Response(new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(300*1024));},cancel(){cancelled=true;}})));
  assert.equal(large.ok,true);
  assert.equal(cancelled,true);
});

test('worker bounds buffered observations and acknowledging an in-flight batch preserves a newer sample', () => {
  let pending = [];
  const result = {results:[{path:'/',status:504,milliseconds:8000},{path:'/products',status:200,milliseconds:100,ok:true}]};
  for (let i=0;i<10;i++) pending = appendMonitorSample(pending,result,new Date(100_000+i*60_000));
  assert.equal(pending.length,6);
  assert.ok(!('ok' in pending[0].results[1]));
  const batch = pending.slice();
  pending = appendMonitorSample(pending,result,new Date(1_000_000));
  assert.equal(acknowledgeMonitorSamples(pending,batch).length,1);
});
