const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load,fixture}=require('./device-fixture.cjs');
async function setup(){
 const state=fixture();state.user.roles=[{name:'ADMIN',permissions:[]}];
 const session=await load('src/server/auth/device-session.ts',state);
 const issued=await session.issueDeviceSession(state.user,'STAFF',undefined,state.db,new Date(Date.now()-86400000));state.jar.set('auth_device',issued.value);
 const api=await load('src/middleware.ts',state,{
 '@/app/(admin)/admin/auth/_server/auth.repo':'export async function findUserById(){return globalThis.__state.user}',
 'next/server':'export class NextResponse {constructor(body,init={}){this.status=init.status||200;this.headers=new Headers(init.headers);this.cookies=globalThis.__state.cookieStore;}static next(){return new NextResponse()}static redirect(url){const res=new NextResponse(null,{status:307});res.url=String(url);return res;}static json(body,init){return new NextResponse(body,init)}}',
 });
 const req={cookies:state.cookieStore,method:'GET',url:'https://app.example.invalid/admin/messages',nextUrl:new URL('https://app.example.invalid/admin/messages')};
 return {state,api,req};
}
test('opening a protected page renews remembered auth before rendering and writes the rolling cookie',async()=>{
 const {api,state,req}=await setup(),res=await api.middleware(req);assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');assert.equal(state.cookies.at(-1)[0],'auth_device');assert.ok(state.cookies.at(-1)[2].maxAge>29*86400);
});
test('a revoked device cannot access pages or protected APIs',async()=>{
 const {api,state,req}=await setup();[...state.rows.values()][0].revokedAt=new Date();
 const res=await api.middleware(req);assert.equal(res.status,307);assert.ok(res.url.startsWith('https://app.example.invalid/login'));
 req.nextUrl=new URL('https://app.example.invalid/api/admin/profile');req.url=req.nextUrl.href;assert.equal((await api.middleware(req)).status,401);assert.equal(state.cookies.length,0);
});
