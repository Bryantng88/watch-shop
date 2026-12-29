/* eslint-disable @typescript-eslint/no-require-imports -- Isolated browser regression. */
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
(async () => {
 const entry = `import React from 'react';import {createRoot} from 'react-dom/client';
 import {ProgressMetric} from './src/domains/shared/ui/progress/ProgressMetric';
 import {ADMIN_OPERATION_LIST as s,ADMIN_OPERATION_LIST_STYLE as style} from './src/domains/shared/ui/admin-design-contract/AdminOperationList';
 createRoot(document.getElementById('root')).render(<div className={s.mediaScroll} style={style}><table className={s.mediaTable+' '+s.withProgress}><thead><tr><th>Nội dung</th><th className={s.progressColumn}>Tiến độ</th><th className={s.statusColumn}>Trạng thái</th></tr></thead><tbody>{[0,1,2,3,4].map(done=><tr key={done}><td>Watch {done}</td><td><ProgressMetric appearance="task" value={done*25} numerator={done} denominator={4}/></td><td>Chờ duyệt</td></tr>)}</tbody></table></div>);`;
 const {chromium} = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
 const browser = await chromium.launch({headless:true});
 try {
  const page = await browser.newPage();
  for(const appearance of ['task','operation']) {
  const b = await require('./lib/admin-fixture-esbuild.cjs').build({stdin:{contents:entry.replace('appearance="task"',`appearance="${appearance}"`),resolveDir:root,loader:'tsx'},bundle:true,format:'iife',write:false,jsx:'automatic'});
  for (const width of [390,960,1262,1440]) {
   await page.setViewportSize({width,height:800});
   await page.setContent('<style>body{margin:0;font-family:Arial}*{box-sizing:border-box}</style><div id="root"></div>');
   await page.addScriptTag({content:b.outputFiles.find(f=>f.path.endsWith('.js')).text});
   await page.getByRole('progressbar').first().waitFor();
   const metrics = await page.getByRole('progressbar').evaluateAll(elements=>elements.map(e=>{
    const track=e.firstElementChild.getBoundingClientRect(), text=e.lastElementChild.getBoundingClientRect(), cell=e.closest('td').getBoundingClientRect();
    return {height:e.getBoundingClientRect().height,trackX:track.x,textX:text.x,textRight:text.right,cellRight:cell.right,percent:getComputedStyle(e.lastElementChild.lastElementChild).display,value:e.getAttribute('aria-valuenow')};
   }));
   assert.deepEqual(metrics.map(m=>m.value),['0','25','50','75','100']);
   for (const m of metrics) {
    assert.equal(m.height,appearance==='operation'&&width>760?18:16,`single-line ${appearance} progress at ${width}px`);
    assert.equal(m.trackX,metrics[0].trackX,'tracks align across all completion values');
    assert.equal(m.textX,metrics[0].textX,'count labels align across all completion values');
    assert(m.textRight<=m.cellRight-8,'progress stays inside its table cell');
    assert.equal(m.percent==='none',appearance==='task'&&width<=760,'mobile percentage policy is preserved per appearance');
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'table scroll stays inside its existing container');
  }
  }
  console.log('PASS actual shared progress + Operations table: 0/4–4/4 stay on one aligned line inside their column at 390/960/1262/1440px; mobile compact percentage and contained scrolling preserved.');
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
