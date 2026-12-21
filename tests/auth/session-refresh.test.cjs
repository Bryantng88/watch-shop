const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load,fixture}=require('./device-fixture.cjs');
async function setup(){
 const state=fixture(),api=await load('src/server/auth/session-refresh.ts',state,{
 'next/headers':'export async function cookies(){return globalThis.__state.cookieStore}',
 '@/app/(admin)/admin/auth/_server/auth.repo':'export async function findUserById(){return globalThis.__state.user}',
 'next/server':'export const NextResponse={json:(body,init={})=>({body,status:init.status||200,headers:new Headers(init.headers),cookies:globalThis.__state.cookieStore})}',
 });return {state,api};
}
const req=()=>new Request('https://app.example.invalid/api/auth/session',{method:'POST',headers:{origin:'https://app.example.invalid'}});
test('refresh rejects missing/disabled legacy sessions and never enrolls legacy sessions',async()=>{
 const {state,api}=await setup();let response=await api.refreshDeviceSession(req(),'STAFF');assert.equal(response.status,401);assert.equal(response.headers.get('x-watchshop-session'),'1');
 const tokens=await load('src/server/auth/auth-token.ts',state);state.jar.set('auth_token',tokens.createAuthToken(state.user.id));
 response=await api.refreshDeviceSession(req(),'STAFF');assert.equal(response.status,200);assert.equal(response.body.remembered,false);assert.equal(state.rows.size,0);assert.equal(state.cookies.length,0);
 state.user.isActive=false;assert.equal((await api.refreshDeviceSession(req(),'STAFF')).status,401);
});
test('remembered refresh renews cookie but revoked sessions return an explicit app 401',async()=>{
 const {state,api}=await setup(),sessions=await load('src/server/auth/device-session.ts',state),issued=await sessions.issueDeviceSession(state.user,'STAFF',undefined,state.db,new Date(Date.now()-86400000));state.jar.set('auth_device',issued.value);
 const response=await api.refreshDeviceSession(req(),'STAFF');assert.equal(response.status,200);assert.equal(response.body.remembered,true);assert.equal(state.cookies.at(-1)[0],'auth_device');
 await sessions.revokePresentedDevice(state.cookieStore,'STAFF',state.db);assert.equal((await api.refreshDeviceSession(req(),'STAFF')).status,401);
});
