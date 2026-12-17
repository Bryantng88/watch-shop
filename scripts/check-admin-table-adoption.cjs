/* eslint-disable @typescript-eslint/no-require-imports -- Guard migrated UI against private table layout regressions. */
const fs = require('node:fs');
const ts = require('typescript');
const adoption = require('../docs/design/admin-shared-surface-adoption.json');
const errors = [];
for (const [kind, files] of Object.entries(adoption)) {
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let shared = false;
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(tree);
        if (kind === 'tables' && /^(table|thead|tbody|tr|td|th|colgroup)$/.test(tag)) {
          errors.push(`${file}: private native ${tag} in a migrated table; compose shared table/frame/cells instead.`);
        }
        if (kind === 'tables' ? /^Admin(DataTable|TableFrame|TableRow)$/.test(tag) : /^AdminForm(Section|Fields|Actions)$/.test(tag)) shared = true;
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
    if (!shared) errors.push(`${file}: migrated ${kind} no longer composes the shared surface.`);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`PASS shared adoption: ${adoption.tables.length} table adapters and ${adoption.forms.length} form consumers; no private native tables in the migrated cohort.`);
