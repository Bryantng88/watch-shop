/* eslint-disable @typescript-eslint/no-require-imports -- Standalone regression runner, also used in CI. */
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const fs = require('node:fs');
const ts = require('typescript');
const esbuild = require('esbuild');
const { Prisma, PrismaClient } = require('@prisma/client');

async function load(file, ports = {}) {
  const result = await esbuild.build({ entryPoints: [path.resolve(file)], bundle: true, platform: 'node', format: 'cjs', write: false, packages: 'external', plugins: [{ name: 'ports', setup(build) {
    build.onResolve({ filter: /.*/ }, args => Object.hasOwn(ports, args.path) ? { path: args.path, namespace: 'ports' } : undefined);
    build.onLoad({ filter: /.*/, namespace: 'ports' }, args => ({ contents: `module.exports = globalThis.__mediaTestPorts[${JSON.stringify(args.path)}]`, loader: 'js' }));
  } }] });
  globalThis.__mediaTestPorts = ports;
  const mod = new Module(path.resolve(file), module); mod.filename = path.resolve(file); mod.paths = module.paths;
  mod._compile(result.outputFiles[0].text, mod.filename);
  delete globalThis.__mediaTestPorts;
  return mod.exports;
}

async function main() {
  const policy = await load('src/domains/notification/server/media-inbox-policy.ts');
  const editor = id => ({ id, roles: [], permissions: ['MEDIA_VIEW', 'PRODUCT_UPDATE'] });
  const viewer = { id: 'viewer', roles: [], permissions: ['MEDIA_VIEW'] };
  assert.deepEqual(policy.mediaInboxRecipients([editor('actor'), editor('owner'), viewer], ['owner'], 'actor', 'PRODUCT_UPDATE').map(x => x.id), ['owner']);
  assert.deepEqual(policy.mediaInboxRecipients([editor('actor'), editor('other'), viewer], [], 'actor', 'PRODUCT_UPDATE').map(x => x.id), ['other']);
  assert.deepEqual(policy.mediaInboxRecipients([editor('actor')], ['actor'], 'actor', 'PRODUCT_UPDATE').map(x => x.id), ['actor']);
  assert.deepEqual(policy.mediaInboxRecipients([editor('editor'), { id: 'reviewer', roles: [], permissions: ['MEDIA_VIEW', 'PRODUCT_APPROVE'] }], ['editor'], null, 'PRODUCT_APPROVE').map(x => x.id), ['reviewer']);
  assert.equal(policy.MEDIA_ACTIONABLE_EVENTS['watch.content.approved'], undefined);

  let activities = 0;
  let progressWrites = 0;
  let state = 'REVIEW';
  const progressDb = { $queryRaw: async () => [], taskExecution: { findUnique: async () => ({ id: 'binding', targetType: 'WATCH', targetId: 'watch', taskItem: { id: 'item', note: 'workTypeKey: media-processing' }, metadataJson: { mediaWorkProgress: { parts: { profile: false, content: false, image: false, cover: false }, note: null, updatedAt: '2026-12-07T00:00:00Z' } } }) } };
  const progressService = await load('src/domains/watch/server/media-work/watch-media-work.service.ts', {
    '@/server/db/client': { prisma: progressDb, withDbTransaction: async (db, work) => work(db) },
    '@/domains/task/server/business-binding-workflow.service': { getQueueItemWorkflowState: () => ({ currentState: state }) },
    '@/domains/task/server/activity': { createSystemActivity: async () => { activities++; } },
    '@/domains/watch/server/events': {}, '@/domains/watch/server/review': {}, '@/domains/task/server/business-binding.service': {},
    '@/domains/task/server/business-binding.repo': { updateBusinessBindingMetadata: async () => { progressWrites++; } },
  });
  const unchanged = await progressService.saveWatchMediaWorkDraftFromQueueItem({ bindingId: 'binding', parts: { image: false } }, progressDb);
  assert.equal(unchanged.unchanged, true); assert.equal(activities, 0); assert.equal(progressWrites, 0);
  await progressService.saveWatchMediaWorkDraftFromQueueItem({ bindingId: 'binding', parts: {}, note: 'New note' }, progressDb);
  assert.equal(activities, 1); assert.equal(progressWrites, 1);
  state = 'DONE';
  await assert.rejects(() => progressService.saveWatchMediaWorkDraftFromQueueItem({ bindingId: 'binding', parts: {} }, progressDb), /mở lại/);

  const batch = await load('src/domains/watch/shared/media-intake-batch.ts');
  const requestId = '12345678-1234-1234-1234-123456789012';
  assert.equal(batch.mediaIntakeBatchId('actor', requestId), `actor_${requestId}`);
  assert.throws(() => batch.mediaIntakeBatchId('actor', 'arbitrary'));

  let polls = 0;
  const settled = [];
  const polling = await load('src/domains/projection/client/projection-delivery.client.ts', {
    './projection-delivery.actions': { getProjectionDeliveryStatusesAction: async input => {
      polls++;
      return input.projectionDeliveryKeys.map(idempotencyKey => ({ idempotencyKey, status: 'SUCCEEDED' }));
    } },
  });
  for (const count of [1, 10, 20]) {
    polls = 0;
    await polling.waitForBulkProjectionDeliveries(Array.from({ length: count }, (_, i) => ({ projectionDeliveryKey: `key-${i}` })), { onSettled: row => settled.push(row) });
    assert.equal(polls, 1, `${count} watches should share one status request`);
  }
  assert.equal(settled.length, 31);
  await assert.rejects(() => polling.waitForBulkProjectionDeliveries([{ projectionDeliveryKey: 'key' }], { cancelled: () => true }), /CANCELLED/);
  await assert.rejects(() => polling.waitForBulkProjectionDeliveries([{}]), /thiếu/);

  const sqls = [];
  const repo = await load('src/domains/event/delivery/business-event-consumer-delivery.repo.ts', { '@/server/db/client': { dbOrTx: db => db } });
  await repo.enqueueBusinessEventConsumerDeliveries({ $executeRaw: async sql => { sqls.push(sql); } }, { operationKey: 'op', eventKey: 'watch.media.photoshoot.requested', targetType: 'WATCH', targetId: 'w', effect: 'ASSERT', consumerKeys: ['coordination', 'workflow', 'timeline', 'notification', 'notification'] });
  assert.equal(sqls.length, 1);
  for (const key of ['coordination', 'workflow', 'timeline', 'notification']) assert(sqls[0].values.includes(`op:${key}`));
  await repo.claimBusinessEventConsumerDeliveries({ $queryRaw: async sql => { sqls.push(sql); return []; } });
  assert.match(sqls[1].text, /workflow\."status" NOT IN/);
  assert.match(sqls[1].text, /FOR UPDATE SKIP LOCKED/);

  // A blocked external channel cannot delay publishing the already-correct read model.
  let unblockNotification;
  const blocked = new Promise(resolve => { unblockNotification = resolve; });
  const order = [];
  const worker = await load('src/domains/event/delivery/business-event-consumer-delivery.service.ts', {
    '@/server/db/client': { prisma: {} },
    '@/domains/event/catalog/business-event-catalog': { getBusinessEventContract: () => ({ knownConsumers: ['coordination', 'workflow', 'notification'] }) },
    '@/domains/event/dispatcher/business-event-consumers.registry': { listBusinessEventConsumers: () => [{ key: 'workflow' }, { key: 'notification' }] },
    '@/domains/event/dispatcher/business-event-dispatcher': { dispatchBusinessEvent: async ({ consumers }) => { const key = consumers[0].key; if (key === 'notification') await blocked; return { [key]: { ok: true } }; } },
    '@/domains/projection/server/projection-delivery.repo': { markProjectionDeliveryReady: async () => order.push('ready') },
    '@/domains/projection/server/projection-delivery.service': { processProjectionDelivery: async () => { order.push('projection'); return {}; } },
    './business-event-consumer-delivery.repo': {
      businessEventConsumerDeliveryContext: row => row,
      claimBusinessEventConsumerDeliveries: async () => ['workflow', 'notification'].map(consumerKey => ({ consumerKey, operationKey: 'op', eventKey: 'watch.media.photoshoot.requested', idempotencyKey: consumerKey })),
      getBusinessEventConsumerDeliverySummary: async () => [{ consumerKey: 'coordination', status: 'SUCCEEDED' }, { consumerKey: 'workflow', status: 'SUCCEEDED' }],
      markBusinessEventConsumerDeliverySucceeded: async () => {}, markBusinessEventConsumerDeliveryFailed: async () => {},
    },
  });
  const running = worker.processBusinessEventConsumerDeliveries();
  await new Promise(resolve => setImmediate(resolve));
  assert(order.includes('projection'), 'projection must complete while notification is still blocked');
  unblockNotification(); await running;

  let queued;
  let calls = 0;
  let committed = 0;
  const application = await load('src/domains/watch/server/media-work/watch-media-batch.service.ts', {
    '@/server/db/client': { prisma: { watch: { findMany: async () => [{ id: 'gallery', productId: 'p1', product: { productImage: [{}] } }, { id: 'photo', productId: 'p2', product: { productImage: [] } }] }, $transaction: async run => { const result = await run({}); committed++; return result; } } },
    '@/domains/coordination/server': { ensureOperationSpace: async () => {} },
    '@/domains/event/server/business-event-transaction': { runBusinessEventTransaction: async (work, options) => { const result = await work({}, { track: () => {} }); committed++; options.deferConsumers(() => { throw Error('must not drain inside commit'); }); return result; } },
    '@/domains/event/delivery/business-event-consumer-delivery.service': { processMediaBusinessEventBatch: async keys => { assert.equal(committed, 1); assert.deepEqual(keys, ['gallery-key', 'photo-key']); calls += keys.length; } },
    '@/domains/media/pipeline': { routeWatchesToMedia: async () => ({ items: [{ status: 'REQUESTED', projectionDeliveryKey: 'photo-key' }] }) },
    './watch-media-work.service': { markWatchMediaAssetAttachedFromWatch: async () => ({ skipped: false, event: { projectionDeliveryKey: 'gallery-key' } }) },
  });
  const result = await application.intakeWatchMediaBatch({ actorUserId: 'actor', requestId, watchIds: ['gallery', 'photo', 'missing'], deferConsumers: work => { queued = work; } });
  assert.deepEqual(result.items.map(row => [row.stage, row.status]), [['media-processing', 'ACCEPTED'], ['photography', 'ACCEPTED'], ['photography', 'SKIPPED']]);
  assert.equal(calls, 0); await queued(); assert.equal(calls, 2);
  await assert.rejects(() => application.intakeWatchMediaBatch({ actorUserId: 'actor', requestId, watchIds: ['1','2','3','4','5'], deferConsumers: () => {} }), /1 đến 4/);

  // Exercise the actual list controller, including partial failures and cancel during commit.
  const listSource = fs.readFileSync('src/domains/watch/client/WatchListClient.tsx', 'utf8');
  const tree = ts.createSourceFile('list.tsx', listSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let controller;
  const visit = node => { if (ts.isFunctionDeclaration(node) && node.name?.text === 'sendSelectedToMediaSpace') controller = node.getText(tree); ts.forEachChild(node, visit); };
  visit(tree); assert(controller);
  const compiled = ts.transpileModule(controller, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const mode of ['success', 'partial', 'cancel']) {
    const requests = [], notices = [], snapshots = [], busy = [];
    let cleared = false, cancel, afterCancel = false;
    const ports = {
      selectedRows: Array.from({ length: 20 }, (_, index) => ({ id: `watch-${index}`, productId: `product-${index}`, title: `Watch ${index}`, hasImages: true })),
      photoshootSubmitting: false, mediaReviewSubmitting: false,
      setMediaReviewSubmitting: value => busy.push(value), crypto: { randomUUID: () => requestId },
      progress: { show: options => { cancel = options.onCancel; }, update: options => { assert(!afterCancel, 'cancelled progress must not reopen'); snapshots.push(structuredClone(options)); }, hide: () => {} },
      intakeWatchMediaBatchAction: async input => {
        requests.push(input);
        if (mode === 'cancel') { cancel(); afterCancel = true; }
        return { items: input.watchIds.map((watchId, index) => ({ watchId, status: mode === 'partial' && index === 0 ? 'FAILED' : 'ACCEPTED', reason: 'test failure', projectionDeliveryKey: watchId, stage: index % 2 ? 'photography' : 'media-processing' })) };
      },
      waitForBulkProjectionDeliveries: async (items, options) => {
        if (options.cancelled()) throw Error('cancelled');
        assert(snapshots.at(-1).steps.some(step => step.detail === 'Đã lưu · đang chuyển vào Workspace...'));
        for (let index = 0; index < items.length; index++) options.onSettled({ item: items[index], status: mode === 'partial' && index === 0 ? 'FAILED' : 'SUCCEEDED', error: new Error('test delivery failure') });
        if (mode === 'partial') throw Error('partial');
      },
      notify: Object.fromEntries(['info','success','error'].map(kind => [kind, options => notices.push({ kind, ...options })])),
      clearSelection: () => { cleared = true; }, params: new URLSearchParams(), loadList: async () => {}, window: { setTimeout: () => 0 },
    };
    await Function(...Object.keys(ports), `${compiled};return sendSelectedToMediaSpace();`)(...Object.values(ports));
    assert.deepEqual(busy, [true, false]);
    assert(requests.every(request => request.watchIds.length <= 4 && request.requestId === requestId));
    if (mode === 'cancel') { assert.equal(requests.length, 1); assert.equal(cleared, false); assert.equal(notices[0].kind, 'info'); }
    else if (mode === 'partial') { assert.equal(requests.length, 5); assert.equal(cleared, false); assert.equal(notices[0].kind, 'error'); assert.match(notices[0].message, /10 hoàn tất, 0 bỏ qua, 10 cần kiểm tra/); }
    else { assert.equal(requests.length, 5); assert.equal(cleared, true); assert.equal(notices[0].kind, 'success'); assert.equal(snapshots.at(-1).percent, 100); }
  }

  const notification = await load('src/domains/notification/server/media-inbox.service.ts');
  const writes = [];
  const inboxDb = {
    watch: { findUnique: async () => ({ productId: 'product', product: { title: 'Watch' } }) },
    taskExecution: { findMany: async () => [{ taskItem: { assignedToUserId: 'owner', task: null } }] },
    user: { findMany: async () => [editor('owner'), editor('actor'), viewer].map(user => ({ id: user.id, roles: [{ name: 'USER', permissions: user.permissions.map(code => ({ code })) }] })) },
    $executeRaw: async sql => { writes.push(sql); return 1; },
  };
  const event = id => ({ id: `event-${id}`, eventKey: 'watch.media.photoshoot.requested', targetType: 'WATCH', targetId: `watch-${id}`, actorUserId: 'actor', metadataJson: { batchId: `actor_${requestId}`, eventInstanceId: `instance-${id}` } });
  await Promise.all(Array.from({ length: 20 }, (_, index) => notification.queueMediaInbox(inboxDb, event(index))));
  const dedupeKeys = writes.map(sql => sql.values.find(value => typeof value === 'string' && value.startsWith('media:batch:')));
  assert.equal(new Set(dedupeKeys).size, 1);
  assert(writes.every(sql => !/"isRead"\s*=/.test(sql.text)), 'merging members must preserve read state');
  assert(writes.every(sql => sql.values.includes('owner') && !sql.values.includes('viewer')));
  await notification.queueMediaInbox(inboxDb, { ...event(0), eventKey: 'watch.content.approved' }); assert.equal(writes.length, 20);

  if (process.argv.includes('--database')) {
    const url = new URL(process.env.DATABASE_URL);
    assert(['localhost', '127.0.0.1'].includes(url.hostname) && url.pathname === '/media_delivery_test', 'SQL integration must use the isolated CI/local test database');
    const db = new PrismaClient();
    try {
      await db.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS "Notification" ("id" text PRIMARY KEY, "dedupeKey" text UNIQUE, "type" text, "title" text, "message" text, "priority" text, "isRead" boolean, "userId" text, "metadata" jsonb, "createdAt" timestamptz, "updatedAt" timestamptz)');
      await db.$executeRawUnsafe('TRUNCATE "Notification"');
      const realDb = { ...inboxDb, $executeRaw: sql => db.$executeRaw(sql) };
      await Promise.all(Array.from({ length: 20 }, (_, index) => notification.queueMediaInbox(realDb, event(index))));
      let rows = await db.$queryRaw(Prisma.sql`SELECT * FROM "Notification"`);
      assert.equal(rows.length, 1); assert.equal(rows[0].metadata.watchIds.length, 20);
      const timestamp = rows[0].updatedAt.toISOString();
      await db.$executeRaw(Prisma.sql`UPDATE "Notification" SET "isRead" = true`);
      await notification.queueMediaInbox(realDb, event(0));
      await notification.queueMediaInbox(realDb, event(20));
      rows = await db.$queryRaw(Prisma.sql`SELECT * FROM "Notification"`);
      assert.equal(rows.length, 1); assert.equal(rows[0].metadata.watchIds.length, 21); assert.equal(rows[0].isRead, true); assert.equal(rows[0].updatedAt.toISOString(), timestamp);
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BusinessEventConsumerDelivery" (
        "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text, "idempotencyKey" text UNIQUE, "operationKey" text,
        "businessEventLogId" text, "consumerKey" text, "eventKey" text, "targetType" text, "targetId" text,
        "actorUserId" text, "effect" text, "revokeEventKey" text, "targetAliasIds" jsonb, "eventInstanceId" text,
        "payloadJson" jsonb, "status" text, "attempts" integer DEFAULT 0, "nextAttemptAt" timestamptz,
        "lockedAt" timestamptz, "lastError" text, "completedAt" timestamptz, "resultJson" jsonb, "createdAt" timestamptz, "updatedAt" timestamptz
      )`);
      await db.$executeRawUnsafe('TRUNCATE "BusinessEventConsumerDelivery"');
      const enqueue = { operationKey: 'test-op', businessEventLogId: 'event', eventKey: 'watch.media.photoshoot.requested', targetType: 'WATCH', targetId: 'watch', effect: 'ASSERT', consumerKeys: ['coordination', 'workflow', 'timeline', 'notification'] };
      await repo.enqueueBusinessEventConsumerDeliveries(db, enqueue);
      await repo.enqueueBusinessEventConsumerDeliveries(db, enqueue);
      const count = await db.$queryRaw(Prisma.sql`SELECT COUNT(*)::int AS count FROM "BusinessEventConsumerDelivery"`);
      assert.equal(count[0].count, 4);
      const first = await repo.claimBusinessEventConsumerDeliveries(db, { operationKey: 'test-op' });
      assert.deepEqual(first.map(row => row.consumerKey), ['coordination']);
      await repo.markBusinessEventConsumerDeliverySucceeded(db, 'test-op:coordination');
      const notificationBeforeWorkflow = await repo.claimBusinessEventConsumerDeliveries(db, { operationKey: 'test-op', consumerKeys: ['notification'] });
      assert.equal(notificationBeforeWorkflow.length, 0);
      const workflow = await repo.claimBusinessEventConsumerDeliveries(db, { operationKey: 'test-op', consumerKeys: ['workflow'] });
      assert.deepEqual(workflow.map(row => row.consumerKey), ['workflow']);
      await repo.markBusinessEventConsumerDeliverySucceeded(db, 'test-op:workflow');
      const claims = await Promise.all([1,2].map(() => repo.claimBusinessEventConsumerDeliveries(db, { operationKey: 'test-op', consumerKeys: ['notification'] })));
      assert.equal(claims.flat().length, 1, 'concurrent workers must not claim the same notification twice');
      await assert.rejects(() => db.$transaction(async tx => {
        await repo.enqueueBusinessEventConsumerDeliveries(tx, { ...enqueue, operationKey: 'rolled-back' });
        throw Error('expected rollback');
      }), /expected rollback/);
      const rolledBack = await repo.getBusinessEventConsumerDeliverySummary(db, 'rolled-back');
      assert.equal(rolledBack.length, 0);
      console.log('PostgreSQL concurrent merge/retry/read-state integration passed.');
    } finally { await db.$disconnect(); }
  }
  console.log('Media recipient, batch, polling, durable enqueue and projection-before-notification checks passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
