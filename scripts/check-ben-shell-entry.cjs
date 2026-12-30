/* eslint-disable @typescript-eslint/no-require-imports -- Render the real shell with isolated navigation/child ports. */
const assert=require('node:assert/strict'),vm=require('node:vm'),esbuild=require('esbuild'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
(async()=>{
 const wrappers=['SystemHealthProvider','OperationsNavigationProvider','MobileBusinessProvider','AdminNavigationProfileProvider','AdminNavigationHistoryProvider','AdminShellHeadingProvider','AdminWorkspaceCreationPolicy'];
 const empty=['AuthSessionKeeper','UserActivityHeartbeat','MobileBusinessNavigation','MobileBusinessShellNavigation','MobileChatReturn','BenPushControls','AdminTopNavigation','InternalChatDock','BenAssistantConversation'];
 const built=await esbuild.build({entryPoints:['src/app/(admin)/admin/_client/AdminShell.tsx'],bundle:true,jsx:'automatic',platform:'node',format:'cjs',packages:'external',write:false,plugins:[{name:'shell-ports',setup(b){
  b.onResolve({filter:/^(?:@\/|\.\/|next\/)/},a=>a.kind==='entry-point'?undefined:({path:a.path,namespace:'ports'}));
  b.onLoad({filter:/.*/,namespace:'ports'},a=>({resolveDir:process.cwd(),contents:a.path==='next/navigation'?`export const usePathname=()=>'/admin/ben';export const useSearchParams=()=>new URLSearchParams();`:`import React from 'react';export default function LegacySurface(){globalThis.__legacyMounts++;return null};${wrappers.map(name=>`export const ${name}=({children})=>children;`).join('')}${empty.map(name=>`export const ${name}=()=>{globalThis.__legacyMounts++;return null};`).join('')}export const InternalChatAssistantContext=React.createContext(null);export const ADMIN_CHAT_WORKSPACE_FRAME='';export const ADMIN_WORKSPACE_FRAME='';export const ADMIN_WORKSPACE_FRAME_STYLE={};export const canViewSystemHealth=()=>false;export const adminRouteTitle=()=>'';export const mobileBusinessSection=()=>null;export const mobileBusinessReturn=()=>null;export const useInternalChat=()=>({state:{}});`}));
 }}]});
 const loaded={exports:{}},context={module:loaded,exports:loaded.exports,require,URLSearchParams,__legacyMounts:0};vm.runInNewContext(built.outputFiles[0].text,context);
 const Shell=loaded.exports.default;
 for(const permissions of [[],['TASK_VIEW']]){
  const props={user:{id:'staff',permissions,roles:[]},assistantLive:true};
  const html=renderToStaticMarkup(React.createElement(Shell,props,React.createElement('span',null,'Page child is mounted')));
  assert.match(html,/Page child is mounted/);assert.equal(context.__legacyMounts,0,'entry must not mount the old assistant');
  const redirect=Object.assign(new Error('NEXT_REDIRECT'),{destination:'/admin/personal-work'});
  function RedirectChild(){throw redirect;}
  assert.throws(()=>renderToStaticMarkup(React.createElement(Shell,props,React.createElement(RedirectChild))),error=>error===redirect,'page redirect must reach the Next boundary');
 }
 console.log('PASS actual Ben shell: page child/redirect preserved for both permission groups, zero legacy assistant mounts');
})().catch(error=>{console.error(error);process.exitCode=1});
