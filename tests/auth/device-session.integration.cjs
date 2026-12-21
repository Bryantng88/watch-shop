// Run only against the disposable PostgreSQL database created by installed-login CI.
const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');
const {load}=require('./device-fixture.cjs');
(async()=>{
 const url=new URL(process.env.DATABASE_URL||'');
 assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname==='/auth_device_test','Refusing to run outside disposable auth_device_test');
 const db=new PrismaClient(),api=await load('src/server/auth/device-session.ts',{db});
 const user=await db.user.create({data:{name:'Remembered-device integration',passwordHash:'synthetic-password-hash-only'}});
 const now=new Date(),day=86400000;
 const jar=new Map(),cookies={get:name=>jar.has(name)?{value:jar.get(name)}:undefined};
 const resolve=time=>api.resolveAuthSession(cookies,'STAFF',{db,now:new Date(time),touch:true});
 try{
  const issued=await api.issueDeviceSession(user,'STAFF','Android Chrome/100',db,now);jar.set('auth_device',issued.value);
  let identity=await resolve(+now+day);assert.equal(identity.userId,user.id);assert.equal(+identity.renewal.expiresAt,+now+31*day);
  identity=await resolve(+now+29*day);assert.equal(+identity.renewal.expiresAt,+now+59*day);
  const row=await db.authDeviceSession.findUniqueOrThrow({where:{id:identity.sessionId}});assert.ok(!JSON.stringify(row).includes(issued.value.split('.')[1]));
  await Promise.all([resolve(+now+30*day),api.revokePresentedDevice(cookies,'STAFF',db,new Date(+now+30*day))]);assert.equal(await resolve(+now+30*day+1),null);
  const next=await api.issueDeviceSession(user,'STAFF',undefined,db,now);jar.set('auth_device',next.value);
  await db.user.update({where:{id:user.id},data:{isActive:false}});assert.equal(await resolve(+now+day),null);
  await db.user.update({where:{id:user.id},data:{isActive:true,passwordHash:'replacement-synthetic-hash'}});assert.equal(await resolve(+now+day),null);
  const fresh=await db.user.findUniqueOrThrow({where:{id:user.id}}),idle=await api.issueDeviceSession(fresh,'STAFF',undefined,db,now);jar.set('auth_device',idle.value);assert.equal(await resolve(+now+30*day),null);
  console.log('PASS PostgreSQL remembered-session issuance, rolling expiry, concurrent revocation, credential/active checks and idle expiry');
 }finally{await db.user.delete({where:{id:user.id}});await db.$disconnect();}
})().catch(error=>{console.error(error);process.exitCode=1});
