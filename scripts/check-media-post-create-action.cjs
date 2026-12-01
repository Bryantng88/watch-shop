/* eslint-disable @typescript-eslint/no-require-imports -- Isolated real action boundary with fixture ports. */
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');
(async () => {
  const root = path.resolve(__dirname, '..');
  const result = await esbuild.build({entryPoints:[path.join(root,'src/domains/media-post/actions/media-post.actions.ts')],bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'ports',setup(build){
    build.onResolve({filter:/^@\/domains\/media-post\/server$|^@\/server\/auth\/requirePermission$|^next\/cache$|^@prisma\/client$/}, args=>({path:args.path,namespace:'ports'}));
    build.onLoad({filter:/.*/,namespace:'ports'}, ({path:p})=>({contents:p.endsWith('/server')?`export async function createMediaPostWithGallerySelections(input){globalThis.fixture.input=input;if(globalThis.fixture.fail)throw Object.assign(new Error('private-storage-secret'),{code:'P2028'});return {post:{id:'p1',refNo:'POST-1'},media:{copied:[],errors:[]}}}export async function createMediaPost(){return {id:'p2',refNo:'POST-2'}};export const listMediaPostThemeWatchCandidates=()=>[],removeMediaFromPost=()=>{},reorderMediaPostAssets=()=>{},saveMediaPostWorkProgress=()=>{},selectMediaForPost=()=>{},updateMediaPostContent=()=>{};`:p.includes('requirePermission')?`export async function requirePermission(permission){globalThis.fixture.permission=permission;if(globalThis.fixture.denied)throw Error('DENIED');return {userId:'u1'}}`:p==='next/cache'?`export function revalidatePath(){globalThis.fixture.invalidated=true}`:`export const MediaRole={};`,loader:'js'}));
  }}]});
  const mod={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(require,mod,mod.exports);
  const logs=[];const original=console.error;console.error=(...args)=>logs.push(args);
  try {
    globalThis.fixture={fail:true};
    const input={watchSelections:[{watchId:'w1',sourceGalleryKey:'gallery/a.jpg'}]};
    const failed=await mod.exports.createMediaPostAction(input);
    assert.equal(failed.ok,false);assert.match(failed.error,/mã lỗi [a-f0-9]{8}/);assert.ok(!JSON.stringify(failed).includes('private-storage-secret'));assert.equal(globalThis.fixture.invalidated,undefined);assert.equal(logs[0][1].code,'P2028');
    globalThis.fixture={};const success=await mod.exports.createMediaPostAction(input);assert.equal(success.ok,true);assert.equal(success.postId,'p1');assert.equal(globalThis.fixture.input.createdByUserId,'u1');assert.equal(globalThis.fixture.invalidated,true);
    globalThis.fixture={denied:true};await assert.rejects(mod.exports.createMediaPostAction(input),/DENIED/);
    console.log('PASS real media-create action: safe failure result and reference, server error code, successful retry, actor, invalidation and permission guard. No DB/storage writes.');
  } finally {console.error=original;delete globalThis.fixture;}
})().catch(error=>{console.error(error);process.exitCode=1;});
