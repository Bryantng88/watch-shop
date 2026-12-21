/* eslint-disable @typescript-eslint/no-require-imports -- Actual user services with an isolated in-memory database port. */
const assert=require('node:assert/strict'),vm=require('node:vm'),{buildSync}=require('esbuild');
const users=[{id:'old-user',email:'sale@system.local',username:'sale',passwordHash:'unchanged-password',roles:[{id:'role-staff',name:'STAFF'}],personalStorageQuotaBytes:512n,isActive:true},{id:'taken',email:'Taken@Gmail.com',username:'other'}];
const matches=(u,w)=>!w||(!w.id||(typeof w.id==='object'?u.id!==w.id.not:u.id===w.id))&&(!w.username||u.username===w.username)&&(!w.email||(typeof w.email==='object'?u.email?.toLowerCase()===w.email.equals.toLowerCase():u.email===w.email));
const db={user:{findUnique:async({where})=>users.find(u=>matches(u,where))||null,findUniqueOrThrow:async({where})=>{const u=users.find(u=>matches(u,where));assert(u);return u;},findFirst:async({where})=>users.find(u=>matches(u,where))||null,findMany:async({where,take})=>users.filter(u=>matches(u,where)).slice(0,take||users.length),create:async({data})=>{const u={...data,id:'new-user',roles:data.roles.connect};users.push(u);return u;},update:async({where,data})=>{const u=users.find(u=>u.id===where.id);Object.assign(u,data);return u;}},vendorTechnicalAccount:{findUnique:async()=>null}};
const ports={'email-db':{prisma:db},'email-collaboration':{userCollaborationChanges:async value=>value?{personalStorageQuotaBytes:BigInt(value.quotaMb)*1048576n}:{}}};
function load(entry){const result=buildSync({entryPoints:[entry],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,alias:{'@/server/db/client':'email-db','@/domains/internal-chat/server/user-collaboration-policy':'email-collaboration'},external:Object.keys(ports)});const m={exports:{}};vm.runInNewContext(result.outputFiles[0].text,{module:m,exports:m.exports,require:name=>ports[name]||require(name)});return m.exports;}
(async()=>{
 const service=load('src/app/(admin)/admin/users/_server/user.service.ts'),repo=load('src/app/(admin)/admin/auth/_server/auth.repo.ts'),actor={id:'admin',roles:['ADMIN'],permissions:[]};
 await assert.rejects(service.createAdminUser({username:'new',email:'new@system.local',password:'fixture-only-password',roleIds:['role-staff']},actor));
 await assert.rejects(service.createAdminUser({username:'new',password:'fixture-only-password',roleIds:['role-staff']},actor));
 await service.updateUserService('old-user',{email:'sale@system.local',collaboration:{quotaMb:1}},actor);assert.equal(users[0].email,'sale@system.local','unchanged legacy email does not block quota edits');
 await assert.rejects(service.updateUserService('old-user',{email:'another@system.local'},actor));
 await assert.rejects(service.updateUserService('old-user',{email:'taken@gmail.com'},actor));
 const before={id:users[0].id,username:users[0].username,passwordHash:users[0].passwordHash,roles:users[0].roles,quota:users[0].personalStorageQuotaBytes};
 await service.updateUserService('old-user',{email:'  Sale.Real@GMAIL.com  '},actor);assert.equal(users[0].email,'sale.real@gmail.com');assert.equal(users[0].id,before.id);assert.equal(users[0].username,before.username);assert.equal(users[0].passwordHash,before.passwordHash);assert.deepEqual(users[0].roles,before.roles);assert.equal(users[0].personalStorageQuotaBytes,before.quota);
 assert.equal((await repo.findUserByLogin(' SALE.REAL@GMAIL.COM ')).id,'old-user');assert.equal((await repo.findUserByLogin('SALE')).id,'old-user');
 await service.createAdminUser({email:'  New.Fixture@Gmail.com ',password:'fixture-only-password',roleIds:['role-staff']},actor);assert.equal(users.at(-1).email,'new.fixture@gmail.com');
 users.push({id:'historical-duplicate',email:'SALE.REAL@gmail.com'});assert.equal(await repo.findUserByLogin('sale.real@gmail.com'),null,'historical case ambiguity cannot select another user');
 console.log('PASS real user email: normalized create/change, legacy quota compatibility, stable ID/password/roles/quota, duplicate rejection and case-insensitive unambiguous login');
})().catch(error=>{console.error(error);process.exitCode=1;});
