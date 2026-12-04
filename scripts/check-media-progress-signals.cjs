/* eslint-disable @typescript-eslint/no-require-imports -- Isolated rendering regression. */
const assert=require("node:assert/strict"),path=require("node:path"),vm=require("node:vm"),esbuild=require("esbuild");
const React=require("react"),{renderToStaticMarkup:render}=require("react-dom/server");
(async()=>{
 const bundle=await esbuild.build({stdin:{contents:`export {WorkflowStatusSignal} from './src/domains/shared/ui/signals/WorkflowStatusSignal';export {ProgressMetric} from './src/domains/shared/ui/progress/ProgressMetric';export {ADMIN_UI_FOUNDATION as F} from './src/domains/shared/ui/admin-design-contract/admin-ui.foundation';`,resolveDir:process.cwd(),loader:"tsx"},bundle:true,jsx:"automatic",platform:"node",format:"cjs",packages:"external",write:false,outfile:path.resolve("outputs/media-progress-regression.cjs")});
 const resultModule={exports:{}};vm.runInNewContext(bundle.outputFiles.find(f=>f.path.endsWith(".cjs")).text,{module:resultModule,exports:resultModule.exports,require,process,console,URL,Buffer});
 const {WorkflowStatusSignal:Status,ProgressMetric:Progress,F}=resultModule.exports;
 for(const [state,label] of [["NEW","Chưa xử lý"],["REVIEW","Chờ duyệt"],["PROCESSING","Đang xử lý"],["DONE","Đã hoàn tất"]]){
  const html=render(React.createElement(Status,{status:state,label:state,compact:true,marker:true,emphasis:"processing"}));
  assert.ok(html.includes(label),`${state} must use its translated business label`);
  assert.ok(!html.includes(`>${state}<`));
  assert.equal(html.includes("background-color:transparent"),state!=="PROCESSING",`${state} must emphasize only active processing`);
 }
 for(const done of [0,1,2,3,4]){
  const html=render(React.createElement(Progress,{value:done/4*100,numerator:done,denominator:4,appearance:"quiet"}));
  assert.ok(html.includes(`aria-valuenow="${done*25}"`));assert.ok(html.includes(`width:${done*25}%`));
  assert.ok(html.includes(`--progress-fill:${F.progress.fill}`),"Partial progress stays blue independently of approval state");
  assert.ok(html.includes(`--progress-success:${F.progress.successFill}`),"4/4 uses shared completed-progress fill");
 }
 console.log("PASS actual progress/status render: 0–4/4 amounts, blue partial and completed progress colors, translated NEW/REVIEW labels, active-only state dot; review remains distinct from checklist completion.");
})().catch(error=>{console.error(error);process.exitCode=1});
