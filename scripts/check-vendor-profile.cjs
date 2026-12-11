/* eslint-disable @typescript-eslint/no-require-imports -- Isolated command/security regression; no database connection. */
const assert = require('node:assert/strict'), path = require('node:path'), Module = require('node:module');
const esbuild = require('esbuild'), bcrypt = require('bcryptjs'), sharp = require('sharp');
async function load(file, ports = {}) {
  const built = await esbuild.build({entryPoints:[file],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',plugins:[{name:'ports',setup(b){
    b.onResolve({filter:/.*/},a=>Object.hasOwn(ports,a.path)?{path:a.path,namespace:'ports'}:undefined);
    b.onLoad({filter:/.*/,namespace:'ports'},a=>({contents:`module.exports=globalThis.__profilePorts[${JSON.stringify(a.path)}]`}));
  }}]});
  globalThis.__profilePorts=ports;
  try {const mod=new Module(path.resolve(file),module);mod.filename=path.resolve(file);mod.paths=module.paths;mod._compile(built.outputFiles[0].text,mod.filename);return mod.exports;} finally {delete globalThis.__profilePorts;}
}
(async()=>{
  let tick=0;const now=()=>new Date(Date.UTC(2026,11,11,0,0,++tick));
  let users={a:{username:'vendor-a',name:'Vendor A',email:null,avatarUrl:null,updatedAt:now(),isActive:true,passwordHash:await bcrypt.hash('old-pass',4),roles:[{permissions:[{code:'VENDOR_TECHNICAL_ACCESS'}]}]},b:{email:'used@example.test',isActive:true}};
  let vendors={v1:{name:'Vendor A',email:null,phone:null,bankName:null,bankAcc:null,updatedAt:now(),isActive:true,businessRoles:['TECHNICAL']},v2:{name:'Vendor B',phone:'0900000000'}};
  let active=true;const locks=[];
  const db={
    $queryRaw:async(strings,...values)=>{locks.push({sql:strings.join('?'),values});return[];},
    vendorTechnicalAccount:{findUnique:async({where})=>where.userId==='a'?{userId:'a',vendorId:'v1',isActive:active,user:users.a,vendor:vendors.v1}:null},
    user:{findUniqueOrThrow:async({where})=>users[where.id],update:async({where,data})=>{if(data.email==='used@example.test')throw{code:'P2002'};Object.assign(users[where.id],data,{updatedAt:now()});return users[where.id];}},
    vendor:{findUniqueOrThrow:async({where})=>vendors[where.id],update:async({where,data})=>{Object.assign(vendors[where.id],data,{updatedAt:now()});return vendors[where.id];}},
    bank:{findMany:async()=>[{bankName:'Test Bank'}],findUnique:async({where})=>where.bankName==='Test Bank'?{id:1}:null},
    $transaction:async fn=>{const before=structuredClone({users,vendors});try{return await fn(db);}catch(e){users=before.users;vendors=before.vendors;throw e;}},
  };
  const service=await load('src/domains/service/server/vendor-portal/vendor-profile.service.ts',{'@/server/db/client':{prisma:db}});
  const initial=await service.getVendorProfile('a');assert(!JSON.stringify(initial).includes('passwordHash'));assert.equal(initial.username,'vendor-a');
  const command={userVersion:initial.userVersion,vendorVersion:initial.vendorVersion,email:'vendor@example.test',phone:'0901234567',bankName:'Test Bank',bankAcc:'0012345678'};
  for(const extra of [{vendorId:'v2'},{userId:'b'},{roles:['ADMIN']},{isActive:true}])await assert.rejects(()=>service.updateVendorProfile('a',{...command,...extra}));
  await assert.rejects(()=>service.updateVendorProfile('b',command));
  await assert.rejects(()=>service.updateVendorProfile('a',{...command,bankName:'Unknown'}));
  await assert.rejects(()=>service.updateVendorProfile('a',{...command,avatar:'https://attacker.test/avatar.svg'}));
  await assert.rejects(()=>service.updateVendorProfile('a',{...command,avatar:'data:image/png;base64,eA=='}));
  await assert.rejects(()=>service.updateVendorProfile('a',{...command,email:'used@example.test'}),e=>e.status===409);
  assert.equal(vendors.v1.phone,null,'failed profile write is atomic');
  const avatar='data:image/png;base64,'+(await sharp({create:{width:30,height:20,channels:3,background:'#553399'}}).png().toBuffer()).toString('base64');
  const saved=await service.updateVendorProfile('a',{...command,avatar});assert(saved.avatarUrl.startsWith('data:image/webp;base64,'));
  const meta=await sharp(Buffer.from(saved.avatarUrl.split(',')[1],'base64')).metadata();assert.equal(meta.width,128);assert.equal(meta.height,128);
  assert.equal(users.a.email,vendors.v1.email);assert.equal(vendors.v1.bankAcc,'0012345678');assert.equal(vendors.v2.phone,'0900000000','other vendor untouched');
  await assert.rejects(()=>service.updateVendorProfile('a',command),e=>e.status===409,'stale profile never overwrites');
  await assert.rejects(()=>service.changeVendorPassword('a',{currentPassword:'wrong',password:'123456'}));
  await assert.rejects(()=>service.changeVendorPassword('a',{currentPassword:'old-pass',password:'12345'}));
  await assert.rejects(()=>service.changeVendorPassword('a',{currentPassword:'old-pass',password:'é'.repeat(40)}));
  await service.changeVendorPassword('a',{currentPassword:'old-pass',password:'123456'});
  assert(await bcrypt.compare('123456',users.a.passwordHash));assert(!await bcrypt.compare('old-pass',users.a.passwordHash));
  const adminUsers=await load('src/app/(admin)/admin/users/_server/user.service.ts',{'@/server/db/client':{prisma:db},'./user.repo':{updateUserRepo:async(_db,id,data)=>({id,...data})}});
  assert(await bcrypt.compare('abcdef',(await adminUsers.updateUserService('a',{password:'abcdef'})).passwordHash),'general admin reset uses vendor policy');
  await assert.rejects(()=>adminUsers.updateUserService('a',{password:'abcde'}));
  await assert.rejects(()=>adminUsers.updateUserService('b',{password:'abcdef'}),'staff policy stays eight characters');
  assert(await bcrypt.compare('abcdefgh',(await adminUsers.updateUserService('b',{password:'abcdefgh'})).passwordHash));
  active=false;await assert.rejects(()=>service.getVendorProfile('a'));await assert.rejects(()=>service.changeVendorPassword('a',{currentPassword:'123456',password:'abcdef'}));
  assert(locks.some(x=>x.sql.includes('"User"')&&x.values[0]==='a'));assert(locks.every(x=>!x.values.includes('v2')));
  const surface=await load('src/server/auth/vendor-surface.ts'),shared=await load('src/domains/service/shared/vendor-technical.ts');
  for(const [url,method] of [['/vendor/profile','GET'],['/api/vendor/profile','GET'],['/api/vendor/profile','PATCH'],['/api/vendor/profile/password','POST']]){
    assert.equal(surface.vendorSurfaceRoute(url,method),'PROTECTED');assert.equal(shared.externalVendorRoute(url,method),'PORTAL');
  }
  for(const [url,method] of [['/vendor/profile','POST'],['/api/vendor/profile/other','PATCH'],['/api/vendor/profile','DELETE'],['/api/vendor/profile/password','GET']]){
    assert.equal(surface.vendorSurfaceRoute(url,method),'DENY');assert.equal(shared.externalVendorRoute(url,method),'DENY');
  }
  let signedIn=true;const calls=[];
  const ports={
    '@/server/auth/getVendorCurrentUser':{getVendorCurrentUser:async()=>signedIn?{id:'a'}:null},
    '@/domains/service/server/vendor-portal/vendor-profile.service':{getVendorProfile:async id=>{calls.push({id});return initial;},updateVendorProfile:async(id,body)=>{calls.push({id,body});return initial;},changeVendorPassword:async(id,body)=>{calls.push({id,body});}},
  };
  const profileRoute=await load('src/app/api/vendor/profile/route.ts',ports),passwordRoute=await load('src/app/api/vendor/profile/password/route.ts',ports);
  const request=(url,method,body,origin='https://vendor.fixture')=>new Request('https://vendor.fixture'+url,{method,headers:{'content-type':'application/json',origin},body:typeof body==='string'?body:JSON.stringify(body)});
  assert.equal((await profileRoute.GET()).headers.get('cache-control'),'no-store');calls.length=0;
  for(const origin of ['https://attacker.fixture','https://sibling.fixture','']){
    assert.equal((await profileRoute.PATCH(request('/api/vendor/profile','PATCH',command,origin))).status,403);
    assert.equal((await passwordRoute.POST(request('/api/vendor/profile/password','POST',{},origin))).status,403);
  }
  assert.equal(calls.length,0,'CSRF rejected before command');
  signedIn=false;assert.equal((await profileRoute.GET()).status,401);assert.equal((await passwordRoute.POST(request('/api/vendor/profile/password','POST',{}))).status,401);signedIn=true;
  assert.equal((await profileRoute.PATCH(request('/api/vendor/profile','PATCH','{'))).status,400);
  assert.equal((await passwordRoute.POST(request('/api/vendor/profile/password','POST','x'.repeat(5000)))).status,413);
  assert.equal((await profileRoute.PATCH(request('/api/vendor/profile','PATCH','x'.repeat(360001)))).status,413);
  assert.equal(calls.length,0,'invalid and oversized payloads never reach command');
  assert.equal((await profileRoute.PATCH(request('/api/vendor/profile','PATCH',command))).status,200);assert.equal(calls.at(-1).id,'a','verified actor passed to profile service');
  assert.equal((await passwordRoute.POST(request('/api/vendor/profile/password','POST',{currentPassword:'old-pass',password:'123456'}))).status,200);assert.equal(calls.at(-1).id,'a');
  console.log('Vendor self-profile scope, strict fields, stale writes, atomic email/bank sync, image normalization, current-password proof, six-character passwords and route methods passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
