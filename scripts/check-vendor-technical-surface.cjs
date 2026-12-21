/* eslint-disable @typescript-eslint/no-require-imports -- Isolated vendor authentication and middleware regression runner. */
const assert = require('node:assert/strict');
const vm = require('node:vm');
const esbuild = require('esbuild');
async function load(file, ports = {}) {
 const built = await esbuild.build({entryPoints:[file],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',packages:'external',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/.*/},a=>Object.hasOwn(ports,a.path)?{path:a.path,namespace:'fixture'}:undefined);
  b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:`module.exports=globalThis.ports[${JSON.stringify(a.path)}]`}));
 }}]});
 const loaded={exports:{}};
 vm.runInNewContext(built.outputFiles[0].text,{module:loaded,exports:loaded.exports,require,Buffer,process,ports,Response,URL,console});
 return loaded.exports;
}
class NextResponse extends Response {
 static next(){return new NextResponse(null,{status:200});}
 static json(value,init){return new NextResponse(JSON.stringify(value),init);}
 static redirect(url){return new NextResponse(null,{status:307,headers:{location:String(url)}});}
}
(async()=>{
 const original=process.env.APP_SURFACE;
 try {
  process.env.APP_SURFACE='vendor';
  const {vendorSurfaceRoute}=await load('src/server/auth/vendor-surface.ts');
  for(const path of ['/admin','/api/admin/users','/api/auth/login','/api/internal/jobs','/_next/image','/api/media/download','/products','/vendor/technical/other'])
   for(const method of ['GET','POST','HEAD','OPTIONS']) assert.equal(vendorSurfaceRoute(path,method),'DENY');
  for(const path of ['/vendor/login','/vendor/technical','/_next/static/chunk.js']) assert.equal(vendorSurfaceRoute(path,'POST'),'DENY');
  assert.equal(vendorSurfaceRoute('/api/vendor/technical/issue-1','POST'),'PROTECTED');
  assert.equal(vendorSurfaceRoute('/api/vendor/auth/login','POST'),'PUBLIC');
  assert.equal(vendorSurfaceRoute('/api/vendor/auth/session','POST'),'PUBLIC');
  let lookup=0;
  const vendor={id:'v-user',isActive:true,roles:[{name:'ADMIN',permissions:[{code:'VENDOR_TECHNICAL_ACCESS'}]}],vendorTechnicalAccount:{isActive:true,vendor:{isActive:true,businessRoles:['TECHNICAL']}}};
  const middleware=await load('src/middleware.ts',{
   'next/server':{NextResponse},
   '@/server/db/client':{prisma:{}},
   './auth-token':{verifyAuthToken:()=>({userId:'staff'}),verifyVendorAuthToken:t=>t?{userId:'v-user'}:null},
   '@/app/(admin)/admin/auth/_server/auth.repo':{findUserById:async()=>{lookup++;return vendor;}},
  });
  const req=(pathname,method='GET',signed=false)=>({nextUrl:{pathname,search:''},url:'https://vendor.fixture'+pathname,method,cookies:{get:n=>n==='vendor_auth_token'&&signed?{value:'vendor'}:n==='auth_token'?{value:'staff'}:undefined}});
  assert.equal((await middleware.middleware(req('/api/admin/users','POST',true))).status,404);
  assert.equal(lookup,0,'deny before database lookup');
  assert.equal((await middleware.middleware(req('/api/vendor/technical'))).status,401,'staff cookie never works');
  assert.equal((await middleware.middleware(req('/api/vendor/technical','GET',true))).status,200);
  assert.equal((await middleware.middleware(req('/vendor/technical','POST',true))).status,404,'no server actions');
  const oldRoles=vendor.roles;
  vendor.roles=[{name:'EXTERNAL_VENDOR_RECONCILIATION',permissions:[{code:'VENDOR_RECONCILIATION_ACCESS'}]}];
  vendor.vendorTechnicalAccount.reconciliationEnabled=true;
  assert.equal((await middleware.middleware(req('/api/vendor/reconciliation','GET',true))).status,200);
  assert.equal((await middleware.middleware(req('/api/vendor/technical','GET',true))).status,403);
  assert.equal((await middleware.middleware(req('/vendor/technical','GET',true))).headers.get('location'),'https://vendor.fixture/vendor/reconciliation');
  assert.equal((await middleware.middleware(req('/api/vendor/reconciliation','POST',true))).status,404);
  assert.equal((await middleware.middleware(req('/api/vendor/reconciliation/ORDER/o/items/oi/image','GET',true))).status,200);
  assert.equal((await middleware.middleware(req('/api/vendor/reconciliation/ORDER/o/items/oi/image','POST',true))).status,404);
  vendor.vendorTechnicalAccount.reconciliationEnabled=false;
  assert.equal((await middleware.middleware(req('/api/vendor/reconciliation','GET',true))).status,403,'roles alone never enable finance');
  vendor.roles=oldRoles;
  vendor.vendorTechnicalAccount.isActive=false;
  assert.equal((await middleware.middleware(req('/api/vendor/technical','GET',true))).status,403);
  const anonymous=await middleware.middleware(req('/vendor/technical'));
  assert.equal(new URL(anonymous.headers.get('location')).pathname,'/vendor/login');
  assert.equal((await middleware.middleware(req('/vendor/login'))).status,200);
  process.env.APP_SURFACE='';
  assert.equal((await middleware.middleware(req('/products'))).status,200,'existing storefront preserved');
  assert.equal((await middleware.middleware(req('/api/public/catalog'))).status,200);
  const cookies=[];
  let user={id:'staff',isActive:true,passwordHash:'fixture',roles:[],vendorTechnicalAccount:null};
  const auth=await load('src/app/(admin)/admin/auth/_server/auth.service.ts',{
   '@/server/db/client':{prisma:{}},
   'next/headers':{cookies:async()=>({get:()=>undefined,set:(...a)=>cookies.push(a)})},
   'bcryptjs':{compare:async()=>true},
   './auth.repo':{findUserByLogin:async()=>user,updateLastLogin:async()=>{}},
   '@/server/auth/auth-token':{authSessionMaxAge:()=>43200,createAuthToken:()=> 'staff-token',createVendorAuthToken:()=> 'vendor-token'},
  });
  await assert.rejects(auth.vendorLoginService({identifier:'staff',password:'fixture'}));
  assert.equal(cookies.length,0);
  process.env.APP_SURFACE='vendor';
  await assert.rejects(auth.loginService({identifier:'staff',password:'fixture'}));
  assert.equal(cookies.length,0);
  user={...user,id:'vendor',roles:[{permissions:[{code:'VENDOR_TECHNICAL_ACCESS'}]}],vendorTechnicalAccount:{isActive:true,vendor:{isActive:true,businessRoles:['TECHNICAL']}}};
  await auth.vendorLoginService({identifier:'vendor',password:'fixture'});
  assert.equal(cookies.at(-1)[0],'vendor_auth_token');
  assert.equal(cookies.at(-1)[1],'vendor-token');
  user.vendorTechnicalAccount.isActive=false;cookies.length=0;
  await assert.rejects(auth.vendorLoginService({identifier:'vendor',password:'fixture'}));
  assert.equal(cookies.length,0);
  const loginPage=await load('src/app/vendor/login/page.tsx',{
    'next/navigation':{redirect:path=>{throw Error('redirect:'+path)}},
    '@/server/auth/getVendorCurrentUser':{getVendorCurrentUser:async()=>null},
    '@/domains/service/ui/vendor-portal/VendorLoginForm':{default:()=>null},
  });
  assert(await loginPage.default(),'anonymous vendor login page renders');
  const publicLayout=await load('src/app/vendor/layout.tsx',{
    '@/server/auth/getVendorCurrentUser':{getVendorCurrentUser:async()=>null},
    '@/domains/shared/ui/admin-design-contract/AdminButton':{AdminButtonProvider:({children})=>children},
  });
  assert(await publicLayout.default({children:'login'}),'public layout does not redirect login');
  const protectedLayout=await load('src/app/vendor/technical/layout.tsx',{
    'next/navigation':{redirect:path=>{throw Error('redirect:'+path)}},
    '@/server/auth/getVendorCurrentUser':{getVendorCurrentUser:async()=>null},
    '@/server/db/client':{prisma:{}},
    '@/domains/service/server/vendor-portal/vendor-portal-access':{requireVendorPortalAccount:async()=>{},VendorPortalError:Error},
  });
  await assert.rejects(protectedLayout.default({children:'private'}),/redirect:\/vendor\/login/);
  class PortalError extends Error {constructor(message,status){super(message);this.status=status;}}
  const http=await load('src/domains/service/server/vendor-portal/vendor-portal-http.ts',{
    'next/server':{NextResponse},
    '@/server/auth/getVendorCurrentUser':{getVendorCurrentUser:async()=>null},
    './vendor-portal-access':{VendorPortalError:PortalError},
  });
  let logins=0;
  const loginRoute=await load('src/app/api/vendor/auth/login/route.ts',{
    'next/server':{NextResponse},
    '@/app/(admin)/admin/auth/_server/auth.service':{vendorLoginService:async()=>{logins++;return {homePath:"/vendor/technical"};}},
    '@/domains/service/server/vendor-portal/vendor-portal-http':http,
  });
  for(const origin of [undefined,'https://attacker.fixture','https://sibling.fixture']) {
    const response=await loginRoute.POST(new Request('https://vendor.fixture/api/vendor/auth/login',{method:'POST',headers:{...(origin?{origin}:{}),'content-type':'application/json'},body:'{}'}));
    assert.equal(response.status,403);
  }
  assert.equal(logins,0,'CSRF rejected before authentication');
  assert.equal((await loginRoute.POST(new Request('https://vendor.fixture/api/vendor/auth/login',{method:'POST',headers:{origin:'https://vendor.fixture','content-type':'application/json'},body:'{}'}))).status,200);
  assert.equal(logins,1);
  console.log('Vendor-only authentication, runtime isolation, session revocation, no staff fallback and no Server Action bypass passed.');
 } finally {if(original===undefined)delete process.env.APP_SURFACE;else process.env.APP_SURFACE=original;}
})().catch(e=>{console.error(e);process.exitCode=1;});

