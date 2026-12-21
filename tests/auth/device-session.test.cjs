const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load,fixture}=require('./device-fixture.cjs');
const DAY=86400000;
async function setup(scope='STAFF'){
 const state=fixture(),api=await load('src/server/auth/device-session.ts',state);
 const now=new Date('2026-12-20T00:00:00Z'),issued=await api.issueDeviceSession(state.user,scope,'Mozilla Android Chrome/100',state.db,now);
 state.jar.set(api.sessionCookie(scope),issued.value);
 return {state,api,now,issued,resolve:(time,touch=false,otherScope=scope)=>api.resolveAuthSession(state.cookieStore,otherScope,{db:state.db,now:new Date(time),touch})};
}
test('daily usage renews across the old 12-hour and 30-day limits; idle expiry cannot revive',async()=>{
 const {state,api,now,issued,resolve}=await setup();
 assert.equal((await resolve(+now+DAY)).kind,'device');
 for(let day=1;day<=60;day++){const identity=await resolve(+now+day*DAY,true);assert.equal(identity.userId,state.user.id);assert.equal(+identity.renewal.expiresAt,+now+(day+30)*DAY);}
 assert.equal(await resolve(+now+90*DAY,true),null);
 const writes=[];api.writeDeviceCookie({set:(...args)=>writes.push(args)},issued,+now);assert.equal(writes[0][2].maxAge,30*86400);
 assert.equal([...state.rows.values()][0].label,'Chrome · Android');
});
test('logout immediately revokes even with a legacy cookie; concurrent renewal cannot revive',async()=>{
 const {state,api,now,resolve}=await setup();
 state.jar.set('auth_token','present-but-irrelevant');
 await Promise.all([resolve(+now+DAY,true),api.revokePresentedDevice(state.cookieStore,'STAFF',state.db,new Date(+now+DAY))]);
 assert.equal(await resolve(+now+DAY+1,true),null);assert.ok([...state.rows.values()][0].revokedAt);
});
test('credential changes, disabled user and realm changes invalidate remembered sessions',async()=>{
 for(const mutate of [s=>s.user.passwordHash='new-fixture-password-hash',s=>s.user.isActive=false,s=>s.user.vendorTechnicalAccount={id:'external'}]){const {state,now,resolve}=await setup();mutate(state);assert.equal(await resolve(+now+DAY,true),null);}
 const {state,now,resolve}=await setup();const row=[...state.rows.values()][0];row.scope='VENDOR';assert.equal(await resolve(+now+DAY),null);
});
test('concurrent foreground renewals are idempotent and preserve expiry',async()=>{
 const {state,now,resolve}=await setup();const results=await Promise.all(Array.from({length:8},()=>resolve(+now+DAY,true)));assert.ok(results.every(r=>r?.kind==='device'));assert.equal(+[...state.rows.values()][0].expiresAt,+now+31*DAY);
});
test('a missing device cookie uses legacy policy, without upgrading it',async()=>{
 const state=fixture(),api=await load('src/server/auth/device-session.ts',state),tokens=await load('src/server/auth/auth-token.ts',state),now=Date.now();
 state.jar.set('auth_token',tokens.createAuthToken(state.user.id,now));
 const identity=await api.resolveAuthSession(state.cookieStore,'STAFF',{db:state.db,now:new Date(now),touch:true});assert.equal(identity.kind,'legacy');assert.equal(identity.renewal,undefined);assert.equal(state.rows.size,0);
 assert.equal(await api.resolveAuthSession(state.cookieStore,'STAFF',{db:state.db,now:new Date(now+12*3600000)}),null);
 state.jar.set('auth_device','');assert.equal(await api.resolveAuthSession(state.cookieStore,'STAFF',{db:state.db,now:new Date(now)}),null);
});
test('session mutations require same-origin requests',async()=>{
 const {api}=await setup();assert.doesNotThrow(()=>api.assertSessionOrigin(new Request('https://app.example.invalid/api/auth/session',{headers:{origin:'https://app.example.invalid'}})));
 for(const headers of [{},{origin:'https://other.example.invalid'},{origin:'https://app.example.invalid','sec-fetch-site':'cross-site'}])assert.throws(()=>api.assertSessionOrigin(new Request('https://app.example.invalid/api/auth/session',{headers})));
});
test('vendor devices require live portal capability and cannot act as staff devices',async()=>{
 const {state,now,issued,resolve,api}=await setup('VENDOR');state.user.vendorTechnicalAccount={isActive:true,vendor:{isActive:true,role:'SERVICE',businessRoles:['TECHNICAL']}};state.user.roles=[{name:'EXTERNAL_VENDOR_TECHNICIAN',permissions:[{code:'VENDOR_TECHNICAL_ACCESS'}]}];
 assert.equal((await resolve(+now+DAY,true))?.kind,'device');state.jar.set('auth_device',issued.value);assert.equal(await resolve(+now+DAY,false,'STAFF'),null);
 await api.revokePresentedDevice(state.cookieStore,'STAFF',state.db);assert.equal([...state.rows.values()][0].revokedAt,null);
 state.user.vendorTechnicalAccount.isActive=false;assert.equal(await resolve(+now+DAY),null);
});

test('same-origin proxy requests use the preserved Host without trusting forwarded headers',async()=>{
 const {api}=await setup();
 assert.doesNotThrow(()=>api.assertSessionOrigin(new Request('http://127.0.0.1:3000/api/auth/session',{headers:{origin:'https://mobile.example.invalid',host:'mobile.example.invalid','sec-fetch-site':'same-origin'}})));
 assert.throws(()=>api.assertSessionOrigin(new Request('http://127.0.0.1:3000/api/auth/session',{headers:{origin:'https://other.example.invalid',host:'mobile.example.invalid','x-forwarded-host':'other.example.invalid'}})));
});
