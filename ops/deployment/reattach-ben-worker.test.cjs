const assert = require('node:assert/strict');
const test = require('node:test');
const {reattach,preflight} = require('./reattach-ben-worker.cjs');
function fixture(failProbe=false, aligned=false) {
 const calls=[];
 const rows={
 app:{Id:'app-new',State:{Running:true,Health:{Status:'healthy'}}},
 old:{Id:'old',Image:'sha256:worker',Config:{Hostname:'old-host',Env:['SECRET=synthetic'],Labels:{'codex.scope':'ben-production-205789f6'}},HostConfig:{NetworkMode:aligned?'container:app-new':'container:app-old',Binds:['/source:/target:ro'],ReadonlyRootfs:true},State:{Running:true},RestartCount:0},
 candidate:{Id:'new',State:{Running:true},RestartCount:0},
 };
 const api=async(method,path,body)=>{
 calls.push({method,path,body});
 if(path==='/containers/watch-shop-app-1/json')return rows.app;
 if(path==='/containers/watch-shop-production-ben-worker/json')return rows.old;
 if(path.startsWith('/containers/create'))return {Id:'new'};
 if(path==='/containers/new/json')return rows.candidate;
 if(path==='/containers/old/json')return rows.old;
 if(path.endsWith('/exec'))return {Id:'probe'};
 if(path==='/exec/probe/json')return {Running:false,ExitCode:failProbe?1:0};
 return null;
 };
 return {api,calls,rows};
}
test('recreates a stale namespace with the same image and runtime restrictions',async()=>{
 const f=fixture();await reattach(f.api,async()=>{});
 const c=f.calls.find(x=>x.path.startsWith('/containers/create')).body;
 assert.equal(c.Image,f.rows.old.Image);assert.deepEqual(c.Env,f.rows.old.Config.Env);
 assert.equal(c.HostConfig.NetworkMode,'container:app-new');
 assert.deepEqual(c.HostConfig.Binds,f.rows.old.HostConfig.Binds);
 assert.equal(c.HostConfig.ReadonlyRootfs,true);assert.equal(c.Hostname,undefined);
 assert.ok(f.calls.some(x=>x.method==='DELETE'&&x.path==='/containers/old'));
});
test('repeating on an aligned running worker verifies connectivity without replacing it',async()=>{
 const f=fixture(false,true);await reattach(f.api,async()=>{});
 assert.ok(!f.calls.some(x=>x.path.startsWith('/containers/create')));
 assert.ok(f.calls.some(x=>x.path==='/exec/probe/json'));
});
test('failed connectivity restores original worker name and running state for app rollback',async()=>{
 const f=fixture(true);await assert.rejects(reattach(f.api,async()=>{}));
 assert.ok(f.calls.some(x=>x.path==='/containers/new?force=true'));
 assert.ok(f.calls.some(x=>x.path==='/containers/old/rename?name=watch-shop-production-ben-worker'));
 assert.ok(f.calls.some(x=>x.path==='/containers/old/start'));
 assert.ok(!f.calls.some(x=>x.path==='/containers/old'&&x.method==='DELETE'));
});
test('updates an aligned worker image while preserving env and runtime restrictions', async()=>{
 const f=fixture(false,true),image='sha256:'+'a'.repeat(64);await reattach(f.api,async()=>{},image);
 const c=f.calls.find(x=>x.path.startsWith('/containers/create')).body;
 assert.equal(c.Image,image);assert.deepEqual(c.Env,f.rows.old.Config.Env);
 assert.deepEqual(c.HostConfig,{...f.rows.old.HostConfig,NetworkMode:'container:app-new'});
});
test('failed image update restores previous worker and rejects mutable image references',async()=>{
 const f=fixture(true,true);await assert.rejects(reattach(f.api,async()=>{},'sha256:'+'a'.repeat(64)));
 assert.ok(f.calls.some(x=>x.path==='/containers/old/start'));
 assert.ok(!f.calls.some(x=>x.path==='/containers/old'&&x.method==='DELETE'));
 const invalid=fixture();await assert.rejects(reattach(invalid.api,async()=>{},'worker:latest'));assert.equal(invalid.calls.length,0);
});


test('creation preflight preserves config and removes candidate without starting/stopping services', async()=>{
 const f=fixture(),image='sha256:'+'a'.repeat(64);await preflight(f.api,image);
 const c=f.calls.find(x=>x.path.startsWith('/containers/create')).body;
 assert.equal(c.Image,image);assert.deepEqual(c.Env,f.rows.old.Config.Env);
 assert.deepEqual(c.HostConfig,{...f.rows.old.HostConfig,NetworkMode:'container:app-new'});
 assert.ok(f.calls.some(x=>x.method==='DELETE'&&x.path==='/containers/new'));
 assert.ok(!f.calls.some(x=>/\/(start|stop|rename|exec)/.test(x.path)));
});

test('preflight propagates image depth failure without changing existing services', async()=>{
 const f=fixture(),calls=[];
 const api=async(...args)=>{calls.push(args);if(args[1].startsWith('/containers/create'))throw Error('Docker image exceeds storage layer limit');return f.api(...args)};
 await assert.rejects(preflight(api,'sha256:'+'a'.repeat(64)),/storage layer limit/);
 assert.equal(calls.filter(x=>x[0]!=='GET').length,1);
 const invalid=fixture();await assert.rejects(preflight(invalid.api,'worker:latest'));assert.equal(invalid.calls.length,0);
});

test('preflight fails closed when candidate cleanup fails',async()=>{
 const f=fixture();const api=async(...args)=>{if(args[0]==='DELETE')throw Error('cleanup failed');return f.api(...args)};
 await assert.rejects(preflight(api,'sha256:'+'a'.repeat(64)),/cleanup failed/);
 assert.ok(!f.calls.some(x=>/\/(start|stop|rename)/.test(x.path)));
});
