const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load,fixture}=require('./device-fixture.cjs');
const ID='bba1621a-b0f4-480e-830c-7349fe3d3317';
async function setup(){
 const state=fixture();state.user.id='owner';state.db.$transaction=async fn=>fn(state.db);state.db.benPushSubscription={deleteMany:async()=>({count:0})};
 state.db.authDeviceSession.findMany=async query=>{state.query=query;return [{id:ID,label:'Chrome · Android',createdAt:new Date(),lastUsedAt:new Date(),expiresAt:new Date()}]};
 state.rows.set(ID,{id:ID,userId:'owner',scope:'STAFF',revokedAt:null});
 const api=await load('src/app/api/auth/devices/route.ts',state,{
 'next/headers':'export async function cookies(){return globalThis.__state.cookieStore}',
 '@/server/auth/getCurrentUser':'export async function getCurrentUser(){return globalThis.__state.user}',
 'next/server':'export const NextResponse={json:(body,init={})=>({body,status:init.status||200,headers:new Headers(init.headers),cookies:globalThis.__state.cookieStore})}',
 });return {api,state};
}
const request=(body,origin='https://app.example.invalid')=>new Request('https://app.example.invalid/api/auth/devices',{method:'POST',headers:{origin},body:typeof body==='string'?body:JSON.stringify(body)});
test('device list uses an explicit non-secret DTO and is scoped to the signed-in owner',async()=>{
 const {api,state}=await setup(),res=await api.GET();assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.equal(state.query.where.userId,'owner');assert.equal(state.query.where.scope,'STAFF');assert.deepEqual(Object.keys(state.query.select).sort(),['createdAt','expiresAt','id','label','lastUsedAt']);
 assert.equal(JSON.stringify(res.body).includes('secret'),false);
});
test('revoke affects only owned staff sessions, with origin and input checks',async()=>{
 const {api,state}=await setup();
 assert.equal((await api.POST(request({id:ID},'https://other.example.invalid'))).status,403);
 assert.equal((await api.POST(request({id:ID,owner:'other'}))).status,400);
 assert.equal((await api.POST(request('x'.repeat(1025)))).status,413);
 state.rows.get(ID).userId='other';assert.equal((await api.POST(request({id:ID}))).status,404);assert.equal(state.rows.get(ID).revokedAt,null);
 state.rows.get(ID).userId='owner';state.rows.get(ID).scope='VENDOR';assert.equal((await api.POST(request({id:ID}))).status,404);
 state.rows.get(ID).scope='STAFF';assert.equal((await api.POST(request({id:ID}))).status,200);assert.ok(state.rows.get(ID).revokedAt);
});
test('signed-out users cannot list or revoke devices',async()=>{const {api,state}=await setup();state.user=null;assert.equal((await api.GET()).status,401);assert.equal((await api.POST(request({id:ID}))).status,401);});
test('revoking this device clears both staff cookies and its push endpoint',async()=>{
 const {api,state}=await setup(),sessions=await load('src/server/auth/device-session.ts',state);
 const issued=await sessions.issueDeviceSession(state.user,'STAFF',undefined,state.db);state.jar.set('auth_device',issued.value);state.jar.set('ben_push_endpoint','https://push.example.invalid/fixture');
 let deleted;state.db.benPushSubscription.deleteMany=async query=>{deleted=query.where;return {count:1}};
 const response=await api.POST(request({id:issued.value.split('.')[0]}));assert.equal(response.status,200);assert.equal(response.body.current,true);
 assert.deepEqual(JSON.parse(JSON.stringify(deleted)),{userId:'owner',endpoint:'https://push.example.invalid/fixture'});
 for(const name of ['auth_device','auth_token','ben_push_endpoint'])assert.ok(state.cookies.some(([key,value,options])=>key===name&&value===''&&options.maxAge===0));
});
