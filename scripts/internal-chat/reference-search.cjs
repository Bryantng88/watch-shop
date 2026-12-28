/* eslint-disable @typescript-eslint/no-require-imports -- Real search/projection with isolated DB and authorization ports. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
let allowed = true, queries = 0;
const actor = { id: 'staff', roles: [], permissions: ['PRODUCT_VIEW'] };
const load = (file, ports = {}) => {
  const compiled = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, { module: compiled, exports: compiled.exports, require: name => { if (!(name in ports)) throw Error('Unexpected import: ' + name); return ports[name]; } }, { filename: file });
  return compiled.exports;
};
const media = load('src/domains/shared/media/server/display-image.ts');
const { searchChatReferences } = load('src/domains/internal-chat/server/chat-reference-search.ts', {
  './chat-access': { assertChatStaff: async () => { if (!allowed) throw Error('Inactive staff'); } },
  '@/domains/personal-work/server/personal-work-access': { isPersonalWorkAdmin: async () => { throw Error('Watch search must not query Work'); } },
  '@/domains/shared/media/server/display-image': media,
});
const db = { product: { findMany: async query => {
  queries++;
  assert.equal(query.take, 6);
  assert.equal(query.where.watch.isNot, null);
  assert.equal(query.where.OR[0].title.contains, 'Seiko');
  assert.equal(query.select.productImage.where.role, 'INLINE');
  assert.equal(query.select.productImage.take, 1);
  assert.equal(query.select.productImage.orderBy[0].sortOrder, 'asc');
  return [
    { id: 'inline', title: 'Seiko', sku: 'SK-1', productImage: [{ fileKey: 'inline image.jpg' }], primaryImageUrl: '/primary.jpg', storefrontImageKey: 'cover.jpg' },
    { id: 'primary', title: 'Seiko', sku: null, productImage: [], primaryImageUrl: '/primary.jpg', storefrontImageKey: 'cover.jpg' },
    { id: 'cover', title: 'Seiko', sku: null, productImage: [], storefrontImageKey: 'cover.jpg' },
    { id: 'none', title: null, sku: null, productImage: [] },
  ];
} } };
(async () => {
  const rows = await searchChatReferences(db, actor, ' Seiko ', 'WATCH');
  assert.equal(queries, 1, 'bounded single read, no per-result query');
  assert.deepEqual(Array.from(rows, r => r.imageUrl), ['/api/media/sign?key=inline%20image.jpg', '/primary.jpg', '/api/media/sign?key=cover.jpg', null]);
  assert.equal(rows[0].code, 'SK-1'); assert.equal(rows[3].title, 'Đồng hồ');
  assert.equal((await searchChatReferences(db, { ...actor, permissions: [] }, 'Seiko', 'WATCH')).length, 0);
  assert.equal(queries, 1, 'no product/thumbnail read without permission');
  allowed = false;
  await assert.rejects(searchChatReferences(db, actor, 'Seiko', 'WATCH'), /Inactive staff/);
  assert.equal(queries, 1, 'inactive staff cannot read thumbnails');
  console.log('PASS watch search: authorized bounded Inline image projection, primary/Cover/missing fallbacks, stable title/code, no per-result queries and no reads for denied/inactive staff.');
})().catch(error => { console.error(error); process.exitCode = 1; });
