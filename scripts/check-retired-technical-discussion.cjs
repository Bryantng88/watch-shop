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
    imports.set(node.moduleSpecifier.text, names);
  }
  globalThis.retiredTechnicalPorts = ports;
  const output = await build({ entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external', plugins: [{ name: 'ports', setup(b) {
    b.onResolve({ filter: /.*/ }, args => {
      if (args.importer.endsWith(entry) && imports.has(args.path) && args.path !== '@prisma/client') return { path: args.path, namespace: 'port' };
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
  const db = { taskItemActivity: { findMany: async query => { queries.push(query); return [{ id: 'history' }]; }, count: async query => { queries.push(query); return 1; } } };
  const repo = await load('src/domains/task/server/activity/task-item-activity.repo.ts', { db, call(name, args) { if (name === 'dbOrTx') return args[0]; throw Error(name); } });
  const history = await repo.listBusinessTargetActivitiesRepo(db, { targetType: 'TECHNICAL_ISSUE', targetId: 'ti', take: 10 });
  assert.equal(queries[0].where.sourceType.not, 'DISCUSSION');
  assert.equal(queries[0].include.replies, undefined, 'technical history must not fetch replies');
  assert.equal(JSON.stringify(history[0].replies), '[]');
  await repo.countBusinessTargetActivitiesRepo(db, { targetType: 'TECHNICAL_ISSUE', targetId: 'ti' });
  assert.equal(queries[1].where.sourceType.not, 'DISCUSSION', 'history count and rows use the same predicate');
  await repo.listBusinessTargetActivitiesRepo(db, { targetType: 'WATCH', targetId: 'watch' });
  assert(queries[2].include.replies, 'other domains retain replies');

  let writes = 0;
  let parentTarget = 'TECHNICAL_ISSUE';
  const service = await load('src/domains/task/server/activity/task-item-activity.service.ts', { db, call(name, args) {
    if (name === 'withDbTransaction') return args[1](db);
    if (name === 'findTaskItemActivityTaskRepo') return { id: 'task-item' };
    if (name === 'findTaskItemActivityByIdRepo') return { id: 'activity', metadataJson: { targetType: parentTarget } };
    if (name === 'createDiscussionActivityRepo' || name === 'addActivityReplyRepo') { writes++; return { id: 'new' }; }
    throw Error(name);
  } });
  await assert.rejects(() => service.createDiscussionActivity({ taskItemId: 'item', title: 'Comment', metadataJson: { targetType: 'TECHNICAL_ISSUE' } }), /ngừng sử dụng/);
  await assert.rejects(() => service.addActivityReply({ activityId: 'activity', body: 'Reply' }), /ngừng sử dụng/);
  assert.equal(writes, 0, 'retired writes never reach the repository');
  parentTarget = 'WATCH';
  await service.createDiscussionActivity({ taskItemId: 'item', title: 'Comment', metadataJson: { targetType: 'WATCH' } });
  await service.addActivityReply({ activityId: 'activity', body: 'Reply' });
  assert.equal(writes, 2, 'other domain discussion remains available');

  const caseDb = { $queryRaw: async () => [{ items: [], total: 0n, counts: {} }], taskItemActivity: { findMany() { throw Error('legacy mention query reached'); } } };
  const cases = await load('src/domains/projection/server/technical-case-list.query.ts', { db: caseDb, call(name) { if (name === 'ensureProjectionReady') return; throw Error(name); } });
  await cases.listTechnicalCases(new URLSearchParams({ attention: 'MENTIONED', comments: 'UNREAD_MENTION' }), 'viewer', caseDb);

  const previewDb = new Proxy({}, { get() { throw Error('discussion preview touched the DB'); } });
  const preview = await load('src/domains/shared/business/business-entity-preview.actions.ts', { db: previewDb, call(name) {
    if (name === 'requirePermission') return { id: 'viewer' };
    if (name === 'authHasPermission') return true;
    throw Error(name);
  } });
  assert.equal(await preview.getBusinessEntityPreviewActivityAction({ type: 'TECHNICAL_ISSUE', id: 'ti' }), undefined, 'old deferred discussion endpoint does no DB work');
  delete globalThis.retiredTechnicalPorts;
  console.log('PASS retired technical discussion: writes blocked, history excludes comments/replies, other domains retained, no case mention query or deferred discussion read');
})().catch(error => { console.error(error); process.exitCode = 1; });
