/* eslint-disable @typescript-eslint/no-require-imports -- Exercise actual server modules with observable DB ports. */
const { build } = require('esbuild');
const ts = require('typescript');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const vm = require('node:vm');
async function load(entry, ports) {
  const source = await fs.readFile(entry, 'utf8');
  const ast = ts.createSourceFile(entry, source, ts.ScriptTarget.Latest, true);
  const imports = new Map();
  for (const node of ast.statements) {
    if (!ts.isImportDeclaration(node) || node.importClause?.isTypeOnly) continue;
    const names = [];
    const clause = node.importClause;
    if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const spec of clause.namedBindings.elements) if (!spec.isTypeOnly) names.push(spec.propertyName?.text || spec.name.text);
    }
    imports.set(node.moduleSpecifier.text, [...new Set([...(imports.get(node.moduleSpecifier.text) || []), ...names])]);
  }
  globalThis.retiredTechnicalPorts = ports;
  const output = await build({ entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic', packages: 'external', plugins: [{ name: 'ports', setup(b) {
    b.onResolve({ filter: /.*/ }, args => {
      if (args.importer.replaceAll('\\', '/').endsWith(entry.replaceAll('\\', '/')) && imports.has(args.path) && args.path !== '@prisma/client' && args.path !== '@/constants/permissions') return { path: args.path, namespace: 'port' };
    });
    b.onLoad({ filter: /.*/, namespace: 'port' }, args => ({ loader: 'js', contents: imports.get(args.path).map(name => name === 'prisma'
      ? 'export const prisma = globalThis.retiredTechnicalPorts.db;'
      : `export const ${name} = (...args) => globalThis.retiredTechnicalPorts.call(${JSON.stringify(name)}, args);`).join('\n') }));
  } }] });
  const loaded = { exports: {} };
  vm.runInNewContext(output.outputFiles[0].text, { module: loaded, exports: loaded.exports, require, globalThis, console, URLSearchParams, Date });
  return loaded.exports;
}
(async () => {
  const queries = [];
  const db = { taskItemActivity: { findMany: async query => { queries.push(query); return []; }, count: async query => { queries.push(query); return 0; } } };
  const repo = await load('src/domains/task/server/activity/task-item-activity.repo.ts', { db, call(name, args) { if (name === 'dbOrTx') return args[0]; throw Error(name); } });
  for (const targetType of ['TECHNICAL_ISSUE', 'WATCH', 'ORDER', 'PAYMENT', 'SHIPMENT', 'SERVICE_REQUEST', 'ACQUISITION']) {
    await repo.listBusinessTargetActivitiesRepo(db, { targetType, targetId: 'entity' });
    assert.equal(queries.at(-1).where.sourceType.not, 'DISCUSSION');
    assert.equal(queries.at(-1).include.replies, undefined, 'no business history may load replies');
    await repo.countBusinessTargetActivitiesRepo(db, { targetType, targetId: 'entity' });
    assert.equal(queries.at(-1).where.sourceType.not, 'DISCUSSION');
  }
  await repo.listTaskItemActivitiesRepo(db, 'work');
  assert.equal(queries.at(-1).where.sourceType.not, 'DISCUSSION');
  assert.equal(repo.createDiscussionActivityRepo, undefined);
  assert.equal(repo.addActivityReplyRepo, undefined);

  const noPorts = { db: new Proxy({}, { get() { throw Error('retired feature touched DB'); } }), call(name) { throw Error('unexpected port ' + name); } };
  const service = await load('src/domains/task/server/activity/task-item-activity.service.ts', noPorts);
  assert.equal(service.createDiscussionActivity, undefined);
  assert.equal(service.addActivityReply, undefined);
  for (const target of ['WATCH', 'TECHNICAL_ISSUE', 'ORDER']) {
    assert.equal((await service.getBusinessTargetActivityViewModels(target, 'id', 8, 'DISCUSSION')).length, 0);
    assert.equal((await service.getBusinessTargetActivityPage({ targetType: target, targetId: 'id', mode: 'DISCUSSION' })).pagination.total, 0);
  }
  const actions = await load('src/domains/task/actions/task.actions.ts', noPorts);
  await assert.rejects(() => actions.addTaskItemDiscussionAction({ targetType: 'WATCH' }), /ngừng sử dụng/);
  await assert.rejects(() => actions.addTaskItemActivityReplyAction({ activityId: 'id', body: 'reply' }), /ngừng sử dụng/);
  assert.equal((await actions.markTaskItemMentionsReadAction({ taskItemId: 'id' })).updated, 0);
  const personal = await load('src/domains/personal-work/actions/personal-work.actions.ts', noPorts);
  await assert.rejects(() => personal.postWorkCommentAction({ taskItemId: 'id', body: 'comment' }), /ngừng sử dụng/);
  await assert.rejects(() => personal.listWorkCommentsAction('id'), /ngừng sử dụng/);
  const preview = await load('src/domains/shared/business/business-entity-preview.actions.ts', noPorts);
  assert.equal(await preview.getBusinessEntityPreviewActivityAction({ type: 'WATCH', id: 'id' }), undefined);

  let bound = true;
  let historyAllowed = false;
  const servicePreview = await load('src/domains/shared/business/business-entity-preview.actions.ts', { db: { serviceRequest: { async findUnique(query) {
    assert.equal(query.include.TaskExecution.take, 1);
    assert.equal(query.include.TaskExecution.select.taskItemId, true);
    return { id: 'service', TaskExecution: bound ? [{ taskItemId: 'work' }] : [], technicalIssue: [], createdAt: new Date(), updatedAt: new Date() };
  } } }, call(name) {
    if (name === 'requirePermission') return { permissions: historyAllowed ? ['ACTIVITY_READ'] : [] };
    if (name === 'resolveProductDisplayImage') return null;
    throw Error(name);
  } });
  assert.equal((await servicePreview.getBusinessEntityPreviewAction({ type: 'SERVICE', id: 'service' })).href, '/admin/coordination/operation');
  assert.equal((await servicePreview.getBusinessEntityPreviewAction({ type: 'SERVICE', id: 'service' })).historyEnabled, false);
  historyAllowed = true;
  assert.equal((await servicePreview.getBusinessEntityPreviewAction({ type: 'SERVICE', id: 'service' })).historyEnabled, true);
  bound = false;
  assert.equal((await servicePreview.getBusinessEntityPreviewAction({ type: 'SERVICE', id: 'service' })).href, '/admin/services/service');

  const capabilities = await load('src/domains/blueprint/shared/workspace-capabilities.ts', noPorts);
  assert.equal(capabilities.normalizeWorkspaceCapabilities({ discussion: true }).discussion, false, 'old snapshots cannot enable discussion');
  for (const [path, key] of [
    ['src/domains/projection/server/media-operation-board.projection.ts', 'mediaOperationBoardProjectionBuilder'],
    ['src/domains/projection/server/technical-issue-board.projection.ts', 'technicalIssueBoardProjectionBuilder'],
  ]) {
    const projection = await load(path, noPorts);
    assert(!projection[key].sourceEvents.includes('task.item.activity.commented'));
  }
  const timeline = await load('src/domains/shared/timeline/server/timeline.repo.ts', { call(name, args) { if (name === 'dbOrTx') return args[0]; throw Error(name); } });
  await timeline.listTimelineEntryRecords({ timelineEntry: { findMany(query) { assert.equal(query.where.sourceType.not, 'USER_COMMENT'); return []; } } }, { containerType: 'TASK_ITEM', containerId: 'id' });
  assert.equal(timeline.createUserCommentRecord, undefined);
  const cases = await load('src/domains/projection/server/technical-case-list.query.ts', { call(name, args) {
    if (name === 'ensureProjectionReady') return;
    if (name === 'technicalCaseOwners') {
      assert(Array.isArray(args[1]));
      assert.equal(args[1].length, 0, 'the empty case fixture has no owner identities to load');
      return new Map();
    }
    throw Error(name);
  } });
  await cases.listTechnicalCases(new URLSearchParams({ attention: 'MENTIONED', comments: 'UNREAD_MENTION' }), 'viewer', { $queryRaw: async () => [{ items: [], total: 0n, counts: {} }], taskItemActivity: { findMany() { throw Error('legacy mention query reached'); } } });
  const feed = await load('src/domains/task/ui/task-work/activity/ActivityFeed.tsx', { call(name) {
    if (name === 'useState') return [false, () => {}];
    if (name === 'AdminUserAvatar' || name === 'AdminButton') return null;
    throw Error(name);
  } });
  const html = require('react-dom/server').renderToStaticMarkup(feed.ActivityViewModelFeed({ items: [
    { id: 'history', sourceType: 'BUSINESS_EVENT', actorLabel: 'An', title: 'Duyệt media', body: 'Đã duyệt', occurredAt: '', actorAvatarUrl: null, feedback: null },
    { id: 'old-comment', sourceType: 'DISCUSSION', title: 'legacy comment' },
  ] }));
  assert(html.includes('Duyệt media') && html.includes('Đã duyệt'));
  assert(!/textarea|legacy comment|Comment|Bình luận/.test(html));
  delete globalThis.retiredTechnicalPorts;
  console.log('PASS retired business discussion: all domain history excludes replies/comments; writers removed, stale actions rejected without DB reads; old snapshots disabled; comment projection subscriptions removed; personal and standalone timeline comments retired');
})().catch(error => { console.error(error); process.exitCode = 1; });
