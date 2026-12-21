const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load,fixture}=require('./device-fixture.cjs');
async function setup(){
 const state=fixture();
 const auth=await load('src/app/(admin)/admin/auth/_server/auth.service.ts',state,{
  'next/headers':'export async function cookies(){return globalThis.__state.cookieStore}',
  'bcryptjs':'export default {compare:async()=>globalThis.__state.passwordOK}',
  './auth.repo':'export async function findUserByLogin(){return {...globalThis.__state.user,isActive:globalThis.__state.active}};export async function updateLastLogin(){globalThis.__state.lastLogin++}',
 });
 return {state,login:auth.loginService,vendorLogin:auth.vendorLoginService};
}
test('remember opts into a protected server device session; opt-out/default retain 12 hours',async()=>{
 for(const identity of [{email:'long@example.invalid'},{identifier:'fixture-user'}])for(const rememberDevice of [undefined,false,true]){
  const {state,login}=await setup();await login({...identity,password:'fixture',...(rememberDevice===undefined?{}:{rememberDevice})});
  const [name,value,options]=state.cookies.at(-1);
  assert.equal(name,rememberDevice?'auth_device':'auth_token');
  assert.equal(options.httpOnly,true);assert.equal(options.sameSite,'lax');assert.equal(options.secure,true);assert.equal(options.path,'/');
  if(rememberDevice){assert.ok(options.maxAge>=30*86400-1&&options.maxAge<=30*86400);assert.equal(state.rows.size,1);const row=[...state.rows.values()][0];assert.equal(row.scope,'STAFF');assert.equal(row.userId,state.user.id);assert.ok(!JSON.stringify(row).includes(value.split('.')[1]));}
  else{assert.equal(options.maxAge,12*3600);assert.equal(state.rows.size,0);}
  assert.equal(state.lastLogin,1);
 }
});
test('invalid preferences, credentials and inactive accounts cannot issue cookies',async()=>{
 for(const rememberDevice of ['true','false',1,null]){const {state,login}=await setup();await assert.rejects(login({email:'long@example.invalid',password:'fixture',rememberDevice}));assert.equal(state.cookies.length,0);}
 for(const flag of ['active','passwordOK']){const {state,login}=await setup();state[flag]=false;await assert.rejects(login({email:'long@example.invalid',password:'fixture',rememberDevice:true}));assert.equal(state.cookies.length,0);assert.equal(state.rows.size,0);}
});
test('vendor login cannot enroll a staff user as an external device',async()=>{
 const {state,vendorLogin}=await setup();await assert.rejects(vendorLogin({identifier:'fixture-user',password:'fixture',rememberDevice:true}));assert.equal(state.rows.size,0);
});
