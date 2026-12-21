/* eslint-disable @typescript-eslint/no-require-imports -- Isolated regression runner for vendor access. */
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const esbuild = require('esbuild');
const { randomUUID } = require('node:crypto');
const clientPath = process.env.VENDOR_PRISMA_CLIENT ? path.resolve(process.env.VENDOR_PRISMA_CLIENT) : '@prisma/client';
const { PrismaClient } = require(clientPath);

async function load(file, ports = {}) {
  const result = await esbuild.build({ entryPoints: [path.resolve(file)], bundle: true, platform: 'node', format: 'cjs', write: false, packages: 'external', plugins: [{ name: 'ports', setup(build) {
    build.onResolve({ filter: /.*/ }, args => Object.hasOwn(ports, args.path) ? { path: args.path, namespace: 'ports' } : args.path === '@prisma/client' && process.env.VENDOR_PRISMA_CLIENT ? { path: clientPath, external: true } : undefined);
    build.onLoad({ filter: /.*/, namespace: 'ports' }, args => ({ contents: `module.exports = globalThis.__vendorTestPorts[${JSON.stringify(args.path)}]`, loader: 'js' }));
  } }] });
  globalThis.__vendorTestPorts = ports;
  const mod = new Module(path.resolve(file), module); mod.filename = path.resolve(file); mod.paths = module.paths;
  mod._compile(result.outputFiles[0].text, mod.filename); delete globalThis.__vendorTestPorts; return mod.exports;
}

async function unit() {
  const shared = await load('src/domains/service/shared/vendor-technical.ts');
  for (const pathname of ['/admin/services', '/api/admin/technical-issues/other/complete', '/api/media/download', '/api/admin/orders', '/api/admin/users']) assert.equal(shared.externalVendorRoute(pathname, 'POST'), 'DENY');
  assert.equal(shared.externalVendorRoute('/admin/dashboard', 'GET'), 'HOME');
  assert.equal(shared.externalVendorRoute('/admin/dashboard', 'POST'), 'DENY');
  assert.equal(shared.externalVendorRoute('/vendor/technical', 'GET'), 'PORTAL');
  const command = { action: 'submit', issueVersion: new Date().toISOString(), reportVersion: 0, progressNote: 'Done', resolutionNote: 'Result', proposedCost: 150000 };
  for (const extra of [{ vendorId: 'other' }, { userId: 'other' }, { actualCost: 1 }, { createPayment: true }, { executionStatus: 'DONE' }, { action: 'complete' }]) assert.equal(shared.vendorReportCommand.safeParse({ ...command, ...extra }).success, false);
  const line={technicalDetailCatalogId:'oil',cost:0,completed:true};
  assert(shared.vendorReportCommand.safeParse({...command,items:[line]}).success);
  for(const items of [[line,line],[{...line,cost:-1}],[{...line,cost:1.5}],[{...line,technicalIssueId:'other'}],Array.from({length:21},(_,i)=>({...line,technicalDetailCatalogId:String(i)}))])assert(!shared.vendorReportCommand.safeParse({...command,items}).success);
  const businessRoles = await load('src/domains/vendor/shared/vendor-business-roles.ts');
  for (const [vendor, expected] of [[{role:'SERVICE'},true],[{role:'BOTH'},true],[{businessRoles:['TRADE','TECHNICAL']},true],[{role:'SERVICE',businessRoles:['STRAP']},false],[{businessRoles:['TRADE']},false]]) assert.equal(businessRoles.hasVendorTechnicalRole(vendor),expected);
  const contacts = await load('src/domains/contacts/shared/contact-directory.ts');
  assert.deepEqual(businessRoles.vendorBusinessRoles({ role: 'BOTH' }), ['TRADE', 'TECHNICAL']);
  assert.deepEqual(businessRoles.vendorBusinessRoles({ role: 'SERVICE', businessRoles: [] }), ['TECHNICAL']);
  assert.deepEqual(businessRoles.vendorBusinessRoles({ role: 'SERVICE', businessRoles: ['STRAP', 'TRADE'] }), ['TRADE', 'STRAP']);
  assert.equal(businessRoles.legacyVendorRole(['STRAP']), 'SUPPLIER');
  assert.equal(businessRoles.legacyVendorRole(['TRADE'], 'PRIVATE_SELLER'), 'PRIVATE_SELLER');
  const contact = { kind: 'vendors', name: 'Vendor', phone: '', email: '', address: '', businessRoles: ['TRADE', 'TECHNICAL', 'STRAP'] };
  assert(contacts.contactInput.safeParse(contact).success);
  for (const invalid of [[], ['ADMIN'], ['TRADE','TRADE']]) assert(!contacts.contactInput.safeParse({ ...contact, businessRoles: invalid }).success);
  assert(!contacts.contactInput.safeParse({ ...contact, kind: 'customers', phone: '0900000000' }).success);
  const roles = [{ name: 'ADMIN', permissions: [{ code: 'SERVICE_UPDATE' }, { code: 'USER_MANAGE' }] }];
  const auth = await load('src/server/auth/getCurrentUser.ts', {
    'next/headers': { cookies: async () => ({ get: () => ({ value: 'fixture' }) }) },
    'next/cache': { unstable_cache: fn => fn }, './auth-token': { verifyAuthToken: () => ({ userId: 'vendor' }) },
    '@/app/(admin)/admin/auth/_server/auth.repo': { findUserById: async () => ({ id: 'vendor', email: 'fixture@example.test', isActive: true, name: 'Vendor', avatarUrl: null, roles, vendorTechnicalAccount: { userId: 'vendor' } }) },
  });
  const user = await auth.getCurrentUser();
  assert.equal(user, null, 'external accounts must never acquire staff identity');
  const apiAuth = await load('src/server/auth/requirePermissionApi.ts', { './getCurrentUser': { getCurrentUser: async () => user }, 'next/server': { NextResponse: { json: (body, options) => new Response(JSON.stringify(body), options) } } });
  assert.equal((await apiAuth.requirePermissionApi('SERVICE_UPDATE')).status, 401);
  assert.equal((await apiAuth.requireAnyPermissionApi(['USER_MANAGE', 'SERVICE_VIEW'])).status, 401);
  const tokens = await load('src/server/auth/auth-token.ts');
  const now = Date.now(), vendorToken = tokens.createVendorAuthToken('vendor', now), staffToken = tokens.createAuthToken('staff', now);
  assert.equal(tokens.verifyAuthToken(vendorToken, now), null);
  assert.equal(tokens.verifyVendorAuthToken(staffToken, now), null);
  assert.equal(tokens.verifyVendorAuthToken(vendorToken, now).userId, 'vendor');
  assert.equal(tokens.verifyVendorAuthToken(vendorToken, now + 13 * 3600000), null);
  assert.equal(tokens.verifyVendorAuthToken(vendorToken + 'tamper', now), null);
  const account = { isActive: true, vendorId: 'v', vendor: { isActive: true, role: 'SERVICE', businessRoles: [] } };
  const vendorIdentity = { id: 'vendor', name: 'Vendor', isActive: true, roles: [{ permissions: [{ code: 'VENDOR_TECHNICAL_ACCESS' }] }], vendorTechnicalAccount: account };
  const dedicatedAuth = await load('src/server/auth/getVendorCurrentUser.ts', {
    'next/headers': { cookies: async () => ({ get: name => name === 'vendor_auth_token' ? { value: vendorToken } : undefined }) },
    '@/app/(admin)/admin/auth/_server/auth.repo': { findUserById: async () => vendorIdentity },
  });
  assert.deepEqual(await dedicatedAuth.getVendorCurrentUser(), { id: 'vendor', name: 'Vendor', vendorId: 'v', technical: true, reconciliation: false });
  account.isActive = false;
  assert.equal(await dedicatedAuth.getVendorCurrentUser(), null);
  const middleware = await load('src/middleware.ts', {
    'next/server': { NextResponse: { json: (body, options) => new Response(JSON.stringify(body), options), redirect: url => new Response(null, { status: 307, headers: { location: String(url) } }), next: () => new Response(null, { status: 200 }) } },
    '@/server/auth/auth-token': tokens,
    '@/server/auth/admin-api-policy': { getAdminApiPolicy: () => null, getAdminPagePolicy: () => null, isAdminAccessAllowed: () => true },
    '@/app/(admin)/admin/auth/_server/auth.repo': { findUserById: async () => ({ ...vendorIdentity, roles: [...vendorIdentity.roles, ...roles] }) },
  });
  account.isActive = true;
  const request = pathname => ({ cookies: { get: name => name === 'vendor_auth_token' ? { value: vendorToken } : undefined }, nextUrl: { pathname, search: '' }, method: 'GET', url: 'https://fixture.test' + pathname });
  for (const route of ['/api/admin/users', '/api/media/download', '/api/admin/technical-issues/other']) assert.equal((await middleware.middleware(request(route))).status, 403, 'broad roles cannot bypass external route fence');
  assert.equal((await middleware.middleware(request('/api/vendor/technical'))).status, 200);
  assert.equal((await middleware.middleware(request('/admin/dashboard'))).headers.get('location'), 'https://fixture.test/vendor/technical');
  account.vendor.businessRoles = ['STRAP'];
  assert.equal(await dedicatedAuth.getVendorCurrentUser(), null);
  assert.equal((await middleware.middleware(request('/api/vendor/technical'))).status, 403);
  account.vendor.businessRoles = [];
  account.isActive = false;
  assert.equal((await middleware.middleware(request('/api/vendor/technical'))).status, 403);
  const query = await load('src/domains/service/server/vendor-portal/vendor-technical.query.ts', { '@/server/db/client': { prisma: {} } });
  for (const view of shared.VENDOR_TECHNICAL_VIEWS) {
    const where = query.vendorListFilters('vendor-a', 'query', view);
    assert.equal(where.AND[0].vendorId,'vendor-a');assert.equal(where.AND[0].actionMode,'VENDOR');assert.equal(where.AND[0].OR[0].vendorReportParentId,null);
  }
  const sharp = require('sharp');
  const png = await sharp({create:{width:12,height:12,channels:3,background:'#aaaaaa'}}).png().toBuffer();
  let imageAllowed=true,imageReads=0;
  const image = await load('src/domains/service/server/vendor-portal/vendor-watch-image.service.ts',{
    '@/server/db/client':{prisma:{vendorTechnicalAccount:{findUnique:async()=>imageAllowed?{isActive:true,vendorId:'image-vendor',vendor:{isActive:true,businessRoles:['TECHNICAL']},user:{isActive:true,roles:[{permissions:[{code:'VENDOR_TECHNICAL_ACCESS'}]}]}}:null},technicalIssue:{findFirst:async query=>query.where.id==='assigned'?{serviceRequest:{product:{productImage:[{fileKey:'products/assigned.png'}]}}}:null,count:async()=>1}}},
    '@/server/s3':{S3_BUCKET:'isolated',s3:{send:async command=>{imageReads++;assert.equal(command.input.Key,'products/assigned.png');return {ContentLength:png.length,Body:(async function*(){yield png;})()};}}},
  });
  assert.equal((await sharp(await image.getVendorWatchImage('user','assigned')).metadata()).format,'webp');
  await assert.rejects(()=>image.getVendorWatchImage('user','other'),error=>error.status===404);assert.equal(imageReads,1,'No storage read outside assignment');
  imageAllowed=false;await assert.rejects(()=>image.getVendorWatchImage('user','assigned'),error=>error.status===403);assert.equal(imageReads,1,'Revoked account cannot read image');
  console.log('Vendor route confinement, staff-session isolation, strict command and list-scope checks passed.');

  const loginCookies = [], loginLookups = [];
  const loginUser = { id:'staff',name:'Staff',username:'staff',email:null,isActive:true,passwordHash:'fixture-hash',roles:[],vendorTechnicalAccount:null };
  const login = await load('src/app/(admin)/admin/auth/_server/auth.service.ts', {
    './auth.repo': {findUserByLogin:async value=>{loginLookups.push(value);return loginUser},updateLastLogin:async()=>{}},
    'next/headers': {cookies:async()=>({get:()=>undefined,set:(...args)=>loginCookies.push(args)})},
    'bcryptjs': {compare:async()=>true}, '@/server/auth/auth-cookie':{isAuthCookieSecure:()=>false},
  });
  assert.equal((await login.loginService({identifier:'staff',password:'fixture'})).homePath,'/admin/dashboard');
  assert.equal((await login.loginService({email:'legacy@example.test',password:'fixture'})).id,'staff');
  assert.deepEqual(loginLookups,['staff','legacy@example.test']);
  assert(loginCookies.some(cookie=>cookie[0]==='auth_token'&&cookie[2].httpOnly));
  const identity=await load('src/domains/user/shared/login-identity.ts');
  assert.equal(identity.usernameInput.parse(' Vendor.Name '),'vendor.name');
  for(const invalid of ['a@b.test','space name','../bad','x']) assert(!identity.usernameInput.safeParse(invalid).success);
  let status = 'IN_PROGRESS', paymentCalls = 0, reportWrites = 0;
  const ownerDb = {
    $queryRaw: async () => [],
    technicalIssue: { findUnique: async () => ({ id: 'issue', technicalDetailCatalogId: 'detail', executionStatus: status, serviceRequestId: 'sr' }), update: async () => { status = 'DONE'; return { id: 'issue', actionMode: 'VENDOR', vendorId: 'assigned-vendor', serviceRequestId: 'sr' }; }, findMany: async () => [] },
    maintenanceRecord: { findFirst: async () => null }, payment: { findFirst: async () => null },
    serviceRequest: { findUnique: async () => null },
    vendorTechnicalReport: { updateMany: async input => { assert.equal(input.where.vendorId, 'assigned-vendor'); assert.equal(input.where.status, 'SUBMITTED'); assert.equal(input.data.status, 'ACCEPTED'); reportWrites++; } },
  };
  const owner = await load('src/domains/service/server/issue-board/service-issue-board.service.ts', {
    '@/server/db/client': { prisma: ownerDb, isPrismaClient: () => false, withDbTransaction: async (db, work) => work(db) },
    '@/domains/payment/server/payment.service': { ensureTechnicalIssuePaymentTx: async () => { paymentCalls++; return { id: 'payment', amount: 150000, status: 'UNPAID' }; } },
    '@/domains/task/server/task-technical-issue-sync.service': { syncTechnicalIssueToTasks: async () => {} },
    '@/domains/event/server/business-event.service': { recordBusinessEvent: async () => ({}) },
  });
  await owner.completeTechnicalIssue({ id: 'issue', actorId: 'staff', actualCost: 150000 }, ownerDb);
  assert.equal(reportWrites, 1); assert.equal(paymentCalls, 1);
  await assert.rejects(() => owner.completeTechnicalIssue({ id: 'issue', actorId: 'staff', actualCost: 150000 }, ownerDb), /đã hoàn tất/i);
  assert.equal(paymentCalls, 1);
  console.log('Existing owning completion command accepts only the current vendor report and retains single-payment completion behavior.');
}

async function database() {
  const url = new URL(process.env.DATABASE_URL || 'http://invalid');
  assert(['localhost', '127.0.0.1'].includes(url.hostname) && url.pathname === '/vendor_technical_test', 'Only the isolated local/CI vendor_technical_test database is permitted');
  const db = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const dbPort = { prisma: db, dbOrTx: value => value || db, isPrismaClient: value => '$transaction' in value, withDbTransaction: (value, work) => '$transaction' in value ? value.$transaction(work) : work(value) };
  const emitted = [], deferred = [];
  const transactionPort = { runBusinessEventTransaction: async (work, options = {}) => {
    const result = await db.$transaction(tx => work(tx, { emit: async input => {
      // Real SQL shares the source transaction. Worker transport is a controlled port.
      const event = await tx.businessEventLog.upsert({ where: { eventKey_targetType_targetId: { eventKey: input.eventKey, targetType: input.targetType, targetId: input.targetId } }, create: { eventKey: input.eventKey, targetType: input.targetType, targetId: input.targetId, actorUserId: input.actorUserId, metadataJson: input.payload }, update: { metadataJson: input.payload } });
      emitted.push(input); return { eventLog: event, projectionDeliveryKey: input.payload.sourceId };
    } }));
    options.deferConsumers?.(async () => {}); return result;
  } };
  let completeCalls = 0, failPayment = false;
  const commands = {
    createTechnicalIssue: async(input,tx)=>tx.technicalIssue.create({data:{assessmentId:input.assessmentId,serviceRequestId:input.serviceRequestId,vendorId:input.vendorId,actionMode:'VENDOR',area:input.area,summary:input.summary,technicalDetailCatalogId:input.technicalDetailCatalogId,openedAt:new Date()}}),
    cancelTechnicalIssue:async(id,_input,tx)=>tx.technicalIssue.update({where:{id},data:{executionStatus:'CANCELED'}}),
    updateTechnicalIssue: async (input, tx) => tx.technicalIssue.update({where:{id:input.id},data:{area:input.area,technicalDetailCatalogId:input.technicalDetailCatalogId,expectedWorkingDays:input.expectedWorkingDays}}),
    startTechnicalIssue: async (input, tx) => tx.technicalIssue.update({ where: { id: input.id }, data: { executionStatus: 'IN_PROGRESS', startedAt: new Date(), expectedWorkingDays: input.expectedWorkingDays } }),
    completeTechnicalIssue: async (input, tx) => {
      completeCalls++;
      await tx.technicalIssue.update({ where: { id: input.id }, data: { executionStatus: 'DONE', actualCost: input.actualCost, resolutionNote: input.resolutionNote, completedAt: new Date() } });
      if (failPayment) throw new Error('Controlled payment failure');
      await tx.vendorTechnicalReport.updateMany({ where: { technicalIssueId: input.id, status: 'SUBMITTED' }, data: { status: 'ACCEPTED', version: { increment: 1 } } });
      return tx.payment.create({ data: { technical_issue_id: input.id, method: 'BANK_TRANSFER', amount: input.actualCost, currency: 'VND', type: 'SERVICE', purpose: 'MAINTENANCE_COST', direction: 'OUT' } });
    },
  };
  const ports = { '@/server/db/client': dbPort, '@/domains/event/server/business-event-transaction': transactionPort, '../issue-board': commands };
  try {
    const permission = await db.permission.upsert({ where: { code: 'VENDOR_TECHNICAL_ACCESS' }, create: { code: 'VENDOR_TECHNICAL_ACCESS' }, update: {} });
    const role = await db.role.create({ data: { name: `VENDOR_FIXTURE_${suffix}`, permissions: { connect: { id: permission.id } } } });
    const staffRole = await db.role.create({ data: { name: `STAFF_FIXTURE_${suffix}`, permissions: { create: [{ code: `FIXTURE_UNUSED_${suffix}` }] } } });
    const admin = await db.user.create({ data: { email: `admin-${suffix}@example.test`, roles: { connectOrCreate: { where: { name: 'ADMIN' }, create: { name: 'ADMIN' } } } } });
    const vendors = await Promise.all(['a','b'].map(key => db.vendor.create({ data: { name: `Vendor ${key} ${suffix}`, role: 'SERVICE' } })));
    const users = await Promise.all(['a','b'].map(key => db.user.create({ data: { email: `vendor-${key}-${suffix}@example.test`, name: `Vendor ${key}`, roles: { connect: { id: role.id } } } })));
    await Promise.all(users.map((user, index) => db.vendorTechnicalAccount.create({ data: { userId: user.id, vendorId: vendors[index].id } })));
    const product = await db.product.create({ data: { title: `Watch ${suffix}`, type: 'WATCH', postContent: 'PRIVATE_MARGIN_987654321' } });
    const service = await db.serviceRequest.create({ data: { productId: product.id, refNo: `SR-${suffix}`, notes: 'PRIVATE_CUSTOMER_PHONE_12345' } });
    const assessment = await db.technicalAssessment.create({ data: { serviceRequestId: service.id } });
    const detail = await db.technicalDetailCatalog.create({ data: { area: 'GENERAL', code: `FIXTURE_${suffix}`, name: 'Thay pin' } });
    const issues = await Promise.all([{ vendorId: vendors[0].id, actionMode: 'VENDOR' }, { vendorId: vendors[1].id, actionMode: 'VENDOR' }, { vendorId: vendors[0].id, actionMode: 'INTERNAL' }].map((scope, index) => db.technicalIssue.create({ data: { ...scope, assessmentId: assessment.id, serviceRequestId: service.id, openedAt: new Date(), executionStatus: 'IN_PROGRESS', isConfirmed: true, technicalDetailCatalogId: detail.id, summary: `Issue ${index}`, note: 'PRIVATE_INTERNAL_NOTE', estimatedCost: 987654321 } })));
    const serviceModule = await load('src/domains/service/server/vendor-portal/vendor-technical.service.ts', ports);
    const queryModule = await load('src/domains/service/server/vendor-portal/vendor-technical.query.ts', ports);
    const initialPage = await queryModule.getVendorTechnicalPage(users[0].id,new URLSearchParams(),db);
    assert.equal(initialPage.items[0].stage,'READY','Existing internal IN_PROGRESS is not vendor activity');
    assert.equal(await db.vendorTechnicalReport.count({where:{vendorId:vendors[0].id}}),0,'Reading does not start work');

    const reviewModule = await load('src/domains/service/server/vendor-portal/vendor-review.service.ts', { ...ports, './vendor-technical.service': serviceModule });
    const accountModule = await load('src/domains/service/server/vendor-portal/vendor-account.service.ts', { ...ports, './vendor-technical.service': serviceModule });
    const contactsModule = await load('src/domains/contacts/server/contact-directory.service.ts', ports);
    const detailModule = await load('src/domains/contacts/server/vendor-transactions.service.ts', ports);
    const roleVendor = await contactsModule.saveContact({ kind: 'vendors', name: `Multi-role ${suffix}`, phone: '', email: '', address: '', businessRoles: ['TRADE','TECHNICAL','STRAP'] });
    assert.equal(roleVendor.role, 'BOTH'); assert.deepEqual(roleVendor.businessRoles, ['TRADE','TECHNICAL','STRAP']);
    const roleDetail = await detailModule.getVendorDetail(roleVendor.id, false, false, db);
    assert.deepEqual(roleDetail.businessRoles, roleVendor.businessRoles);
    const nonFinancial = await contactsModule.listContacts('vendors', `Multi-role ${suffix}`, 1);
    assert.deepEqual(nonFinancial.items[0].businessRoles, roleVendor.businessRoles);
    const financial = await contactsModule.listContacts('vendors', `Multi-role ${suffix}`, 1, false, 'all', 'nameAsc', { acquisitions: 'all', services: true });
    assert.deepEqual(financial.items[0].businessRoles, roleVendor.businessRoles);
    const changed = await contactsModule.saveContact({ kind: 'vendors', id: roleVendor.id, updatedAt: roleVendor.updatedAt.toISOString(), name: roleVendor.name, phone: '', email: '', address: '', businessRoles: ['STRAP'] });
    assert.equal(changed.id, roleVendor.id); assert.equal(changed.role, 'SUPPLIER'); assert.deepEqual(changed.businessRoles, ['STRAP']);
    await assert.rejects(() => contactsModule.saveContact({ kind: 'vendors', id: roleVendor.id, updatedAt: roleVendor.updatedAt.toISOString(), name: 'Stale edit', phone: '', email: '', address: '', businessRoles: ['TECHNICAL'] }), error => error.status === 409);
    const legacyEdit = await contactsModule.saveContact({ kind: 'vendors', id: changed.id, updatedAt: changed.updatedAt.toISOString(), name: 'Legacy name edit ' + suffix, phone: '', email: '', address: '' });
    assert.deepEqual(legacyEdit.businessRoles, ['STRAP'], 'older clients must preserve explicit roles');
    await assert.rejects(()=>accountModule.createVendorTechnicalAccount(admin.id,roleVendor.id,{username:'denied-'+suffix,password:'Fixture-only-password-2026'}),error=>error.status===403);
    const vendorC = await db.vendor.create({ data: { name: `Vendor c ${suffix}`, role: 'SERVICE' } });
    const accountInput = { username: `new-vendor-${suffix}`, password: 'Fixture-only-vendor-password-2026' };
    await assert.rejects(() => accountModule.createVendorTechnicalAccount(admin.id, vendorC.id, { ...accountInput, roleIds: ['ADMIN'] }), error => error.status === 400);
    const createdAccount = await accountModule.createVendorTechnicalAccount(admin.id, vendorC.id, accountInput);
    assert(!JSON.stringify(createdAccount).includes(accountInput.password)); assert(!JSON.stringify(createdAccount).includes('passwordHash'));
    const createdUser = await db.user.findUnique({ where: { id: createdAccount.userId }, include: { roles: { include: { permissions: true } } } });
    assert.deepEqual(createdUser.roles.map(role => role.name), ['EXTERNAL_VENDOR_TECHNICIAN']);
    assert.deepEqual(createdUser.roles.flatMap(role => role.permissions.map(permission => permission.code)), ['VENDOR_TECHNICAL_ACCESS']);
    assert.equal(createdUser.email, null); assert.equal(createdUser.username, accountInput.username);
    assert(await require('bcryptjs').compare(accountInput.password, createdUser.passwordHash));
    await assert.rejects(() => accountModule.createVendorTechnicalAccount(admin.id, vendorC.id, { ...accountInput, username: `second-${suffix}` }), error => error.status === 409);
    const removeTechnical = async () => {
      const fresh = await db.vendor.findUnique({where:{id:vendorC.id}});
      return contactsModule.saveContact({kind:'vendors',id:fresh.id,updatedAt:fresh.updatedAt.toISOString(),name:fresh.name,phone:'',email:'',address:'',businessRoles:['TRADE']});
    };
    await assert.rejects(removeTechnical,error=>error.status===409);
    await accountModule.updateVendorTechnicalAccount(admin.id,vendorC.id,{isActive:false});
    await removeTechnical();
    await assert.rejects(()=>accountModule.updateVendorTechnicalAccount(admin.id,vendorC.id,{isActive:true}),error=>error.status===403);
    await assert.rejects(()=>queryModule.getVendorTechnicalPage(createdAccount.userId,new URLSearchParams(),db),error=>error.status===403);
    await db.vendor.update({where:{id:vendorC.id},data:{businessRoles:['TRADE','TECHNICAL']}});
    assert.equal((await db.vendorTechnicalAccount.findUnique({where:{vendorId:vendorC.id}})).isActive,false);
    await accountModule.updateVendorTechnicalAccount(admin.id,vendorC.id,{isActive:true});
    // A provisioning transaction that already holds Vendor must commit before a
    // waiting role edit checks account state (fresh ReadCommitted snapshot).
    const raceVendor = await db.vendor.create({data:{name:'Role race '+suffix,role:'SERVICE'}});
    let unlockVendor, lockedVendor;
    const vendorGate = new Promise(resolve=>{unlockVendor=resolve});
    const vendorReady = new Promise(resolve=>{lockedVendor=resolve});
    const grantRace = db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${raceVendor.id} FOR UPDATE`;
      lockedVendor(); await vendorGate;
      const raceUser=await tx.user.create({data:{username:'race-'+suffix}});
      await tx.vendorTechnicalAccount.create({data:{userId:raceUser.id,vendorId:raceVendor.id}});
    });
    await vendorReady;
    const roleRace=contactsModule.saveContact({kind:'vendors',id:raceVendor.id,updatedAt:raceVendor.updatedAt.toISOString(),name:raceVendor.name,phone:'',email:'',address:'',businessRoles:['TRADE']});
    const deniedRoleRace=assert.rejects(()=>roleRace,error=>error.status===409);
    await new Promise(resolve=>setTimeout(resolve,20));unlockVendor();await grantRace;await deniedRoleRace;
    assert.equal((await db.vendor.findUnique({where:{id:raceVendor.id}})).role,'SERVICE');

    // Conversely an eligibility change committed while provisioning waits must
    // deny account creation; no orphan User or account may be inserted.
    const deniedVendor=await db.vendor.create({data:{name:'Create race '+suffix,role:'SERVICE'}});
    let releaseRole, roleChanged;
    const roleGate=new Promise(resolve=>{releaseRole=resolve});
    const roleReady=new Promise(resolve=>{roleChanged=resolve});
    const removeRace=db.$transaction(async tx=>{await tx.vendor.update({where:{id:deniedVendor.id},data:{role:'SUPPLIER',businessRoles:['TRADE']}});roleChanged();await roleGate;});
    await roleReady;
    const deniedCreate=assert.rejects(()=>accountModule.createVendorTechnicalAccount(admin.id,deniedVendor.id,{username:'denied-race-'+suffix,password:accountInput.password}),error=>error.status===403);
    await new Promise(resolve=>setTimeout(resolve,20));releaseRole();await removeRace;await deniedCreate;
    assert.equal(await db.user.count({where:{username:'denied-race-'+suffix}}),0);
    const actualAuthRepo = await load('src/app/(admin)/admin/auth/_server/auth.repo.ts', { '@/server/db/client': dbPort });
    const sessionCookies = [];
    const actualLogin = await load('src/app/(admin)/admin/auth/_server/auth.service.ts', {
      './auth.repo': actualAuthRepo,
      'next/headers': {cookies:async()=>({get:()=>undefined,set:(...args)=>sessionCookies.push(args)})},
      '@/server/auth/auth-cookie': {isAuthCookieSecure:()=>false},
    });
    const signedIn = await actualLogin.loginService({identifier:accountInput.username.toUpperCase(),password:accountInput.password});
    assert.equal(signedIn.id, createdAccount.userId); assert.equal(signedIn.homePath,'/vendor/technical');
    assert(sessionCookies.some(cookie=>cookie[0]==='vendor_auth_token'&&cookie[2].httpOnly));
    await assert.rejects(()=>actualLogin.loginService({identifier:accountInput.username,password:'wrong-password'}));
    const vendorD=await db.vendor.create({data:{name:'Second username-only '+suffix,role:'SERVICE'}});
    await assert.rejects(()=>accountModule.createVendorTechnicalAccount(admin.id,vendorD.id,{...accountInput,username:accountInput.username.toUpperCase()}),error=>error.status===409);
    const secondAccount=await accountModule.createVendorTechnicalAccount(admin.id,vendorD.id,{...accountInput,username:'second-'+suffix});
    assert.equal(secondAccount.user.email,null);
    const staffUsers=await load('src/app/(admin)/admin/users/_server/user.service.ts', {'@/server/db/client':dbPort});
    const usernameStaff=await staffUsers.createAdminUser({email:'staff-'+suffix+'@gmail.com',username:'staff-'+suffix,password:accountInput.password,roleIds:[staffRole.id]});
    assert.equal(usernameStaff.email,'staff-'+suffix+'@gmail.com');
    assert.equal((await actualLogin.loginService({identifier:'staff-'+suffix,password:accountInput.password})).homePath,'/admin/dashboard');
    const legacyPassword='Legacy-fixture-password-2026';
    await db.user.update({where:{id:users[0].id},data:{passwordHash:await require('bcryptjs').hash(legacyPassword,10)}});
    assert.equal((await actualLogin.loginService({email:users[0].email,password:legacyPassword})).id,users[0].id,'legacy email-only login survives migration');
    await accountModule.updateVendorTechnicalAccount(admin.id, vendorC.id, { isActive: false });
    await assert.rejects(() => queryModule.getVendorTechnicalPage(createdAccount.userId, new URLSearchParams(), db), error => error.status === 403);
    const actor = users[0].id, issue = issues[0];
    const page = await queryModule.getVendorTechnicalPage(actor, new URLSearchParams(), db);
    assert.deepEqual(page.items.map(item => item.id), [issue.id]); assert.equal(page.total, 1); assert.equal(page.counts.active, 1);
    for (const privateValue of ['PRIVATE_MARGIN', 'PRIVATE_CUSTOMER', 'PRIVATE_INTERNAL', '987654321', users[1].email]) assert(!JSON.stringify(page).includes(privateValue));
    const command = { action: 'submit', issueVersion: issue.updatedAt.toISOString(), reportVersion: 0, progressNote: 'Đã xử lý', resolutionNote: 'Đã thay pin và kiểm tra', proposedCost: 150000 };
    for (const denied of [issues[1], issues[2]]) await assert.rejects(() => serviceModule.updateVendorTechnicalReport({ userId: actor, issueId: denied.id, command: { ...command, issueVersion: denied.updatedAt.toISOString() }, deferConsumers: work => deferred.push(work) }), error => error.status === 404);
    await serviceModule.updateVendorTechnicalReport({ userId: actor, issueId: issue.id, command, deferConsumers: work => deferred.push(work) });
    assert.equal((await db.technicalIssue.findUnique({ where: { id: issue.id } })).executionStatus, 'IN_PROGRESS');
    assert.equal(await db.payment.count({ where: { technical_issue_id: issue.id } }), 0); assert.equal(completeCalls, 0);
    await serviceModule.updateVendorTechnicalReport({ userId: actor, issueId: issue.id, command, deferConsumers: () => {} });
    assert.equal(emitted.filter(event => event.eventKey === 'technical_issue.vendor_report.submitted').length, 1, 'double submit has no duplicate milestone');
    await assert.rejects(() => serviceModule.updateVendorTechnicalReport({ userId: actor, issueId: issue.id, command: { ...command, action: 'save', reportVersion: 1, progressNote: 'edited while submitted' }, deferConsumers: () => {} }), error => error.status === 409);
    const review = await reviewModule.getStaffVendorReport(admin.id, issue.id);
    await reviewModule.reviewVendorTechnicalReport({ actorId: admin.id, issueId: issue.id, command: { action: 'return', issueVersion: review.issueVersion, reportVersion: review.report.version, note: 'Kiểm tra thêm độ kín nước' }, deferConsumers: () => {} });
    let report = await db.vendorTechnicalReport.findUnique({ where: { technicalIssueId_vendorId: { technicalIssueId: issue.id, vendorId: vendors[0].id } } });
    await serviceModule.updateVendorTechnicalReport({ userId: actor, issueId: issue.id, command: { ...command, reportVersion: report.version, resolutionNote: 'Đã kiểm tra bổ sung' }, deferConsumers: () => {} });
    const inbox = await load('src/domains/notification/server/business-inbox.service.ts');
    const persistedEvent = await db.businessEventLog.findUnique({ where: { eventKey_targetType_targetId: { eventKey: 'technical_issue.vendor_report.submitted', targetType: 'TECHNICAL_ISSUE', targetId: issue.id } } });
    const firstSubmission = emitted.find(event => event.eventKey === 'technical_issue.vendor_report.submitted');
    const newSubmission = emitted.filter(event => event.eventKey === 'technical_issue.vendor_report.submitted').at(-1);
    assert.equal(await inbox.queueBusinessInbox(db, { ...persistedEvent, metadataJson: firstSubmission.payload }), 1);
    assert.equal(await inbox.queueBusinessInbox(db, { ...persistedEvent, metadataJson: firstSubmission.payload }), 0);
    assert.equal(await inbox.queueBusinessInbox(db, { ...persistedEvent, metadataJson: newSubmission.payload }), 1, 'resubmission needs a new actionable notification without repeating ordinary saves');
    const ready = await reviewModule.getStaffVendorReport(admin.id, issue.id);
    const accept = { actorId: admin.id, issueId: issue.id, command: { action: 'accept', issueVersion: ready.issueVersion, reportVersion: ready.report.version, actualCost: 150000, note: 'Đã kiểm tra' }, deferConsumers: () => {} };
    await assert.rejects(()=>reviewModule.reviewVendorTechnicalReport({...accept,command:{...accept.command,actualCost:140000}}),error=>error.status===409,'Shop cannot replace vendor cost');
    failPayment = true;
    await assert.rejects(() => reviewModule.reviewVendorTechnicalReport(accept), /Controlled payment failure/);
    assert.equal((await db.technicalIssue.findUnique({ where: { id: issue.id } })).executionStatus, 'IN_PROGRESS');
    assert.equal((await db.vendorTechnicalReport.findUnique({ where: { technicalIssueId_vendorId: { technicalIssueId: issue.id, vendorId: vendors[0].id } } })).status, 'SUBMITTED');
    assert.equal(await db.payment.count({ where: { technical_issue_id: issue.id } }), 0);
    failPayment = false; completeCalls = 0;
    await Promise.allSettled([reviewModule.reviewVendorTechnicalReport(accept), reviewModule.reviewVendorTechnicalReport(accept)]);
    assert.equal(completeCalls, 1); assert.equal(await db.payment.count({ where: { technical_issue_id: issue.id } }), 1);
    assert.equal(Number((await db.technicalIssue.findUnique({ where: { id: issue.id } })).actualCost), 150000);
    // Reassignment racing a mutation must win under the issue row lock, not just a preflight UI check.
    const racingIssue = await db.technicalIssue.create({ data: { vendorId: vendors[0].id, actionMode: 'VENDOR', assessmentId: assessment.id, serviceRequestId: service.id, openedAt: new Date(), executionStatus: 'IN_PROGRESS', isConfirmed: true, technicalDetailCatalogId: detail.id } });
    let releaseMove, moved;
    const moveGate = new Promise(resolve => { releaseMove = resolve; });
    const moveReady = new Promise(resolve => { moved = resolve; });
    const move = db.$transaction(async tx => { await tx.technicalIssue.update({ where: { id: racingIssue.id }, data: { vendorId: vendors[1].id } }); moved(); await moveGate; });
    await moveReady;
    const racingWrite = serviceModule.updateVendorTechnicalReport({ userId: actor, issueId: racingIssue.id, command: { ...command, action: 'save', issueVersion: racingIssue.updatedAt.toISOString() }, deferConsumers: () => {} });
    const deniedRace = assert.rejects(() => racingWrite, error => error.status === 404);
    await new Promise(resolve => setTimeout(resolve, 10)); releaseMove(); await move; await deniedRace;
    assert.equal(await db.vendorTechnicalReport.count({ where: { technicalIssueId: racingIssue.id } }), 0);
    await db.technicalIssue.update({ where: { id: issue.id }, data: { vendorId: vendors[1].id } });
    assert.equal((await queryModule.getVendorTechnicalPage(actor, new URLSearchParams({ view: 'ALL' }), db)).total, 0, 'reassignment revokes previous vendor immediately');
    const nextPage = await queryModule.getVendorTechnicalPage(users[1].id, new URLSearchParams({ view: 'ALL' }), db);
    const reassigned = nextPage.items.find(item => item.id === issue.id); assert.equal(reassigned.report.progressNote, '', 'new vendor cannot see previous vendor report'); assert.equal(reassigned.finalCost, null, 'new vendor cannot see previous vendor final charge');
    await db.vendorTechnicalAccount.update({ where: { userId: actor }, data: { isActive: false } });
    await assert.rejects(() => queryModule.getVendorTechnicalPage(actor, new URLSearchParams(), db), error => error.status === 403);
    // Even an accidentally broadened staff role cannot enter internal review commands.
    await db.user.update({ where: { id: users[1].id }, data: { roles: { connect: { id: staffRole.id } } } });
    await assert.rejects(() => reviewModule.getStaffVendorReport(users[1].id, issue.id), error => error.status === 403);
    report = await db.vendorTechnicalReport.findUnique({ where: { technicalIssueId_vendorId: { technicalIssueId: issue.id, vendorId: vendors[0].id } } }); assert.equal(report.status, 'ACCEPTED');
    await db.vendorTechnicalAccount.update({where:{userId:actor},data:{isActive:true}});
    const extraDetail=await db.technicalDetailCatalog.create({data:{area:'CASE',code:'CASE_'+suffix,name:'Spa vỏ'}});
    const multi=await db.technicalIssue.create({data:{vendorId:vendors[0].id,actionMode:'VENDOR',assessmentId:assessment.id,serviceRequestId:service.id,openedAt:new Date(),technicalDetailCatalogId:detail.id,summary:'Đề xuất ban đầu'}});
    const writeItems=async(items,action='save')=>{
      const fresh=await db.technicalIssue.findUnique({where:{id:multi.id}}),report=await db.vendorTechnicalReport.findUnique({where:{technicalIssueId_vendorId:{technicalIssueId:multi.id,vendorId:vendors[0].id}}});
      return serviceModule.updateVendorTechnicalReport({userId:actor,issueId:multi.id,command:{...command,action,issueVersion:fresh.updatedAt.toISOString(),reportVersion:report?.version||0,items},deferConsumers:()=>{}});
    };
    const workItems=[{technicalDetailCatalogId:detail.id,cost:100000,completed:true},{technicalDetailCatalogId:extraDetail.id,cost:50000,completed:false}];
    await writeItems(workItems);
    let multiReport=await db.vendorTechnicalReport.findUnique({where:{technicalIssueId_vendorId:{technicalIssueId:multi.id,vendorId:vendors[0].id}},include:{items:true}});
    assert.equal(multiReport.shopProposal.summary,'Đề xuất ban đầu');assert.equal(Number(multiReport.proposedCost),150000);
    const child=multiReport.items.find(line=>!line.isPrimary).technicalIssueId;
    assert.equal((await db.technicalIssue.findUnique({where:{id:child}})).vendorReportParentId,multiReport.id);
    assert(!(await queryModule.getVendorTechnicalPage(actor,new URLSearchParams({view:'ALL'}),db)).items.some(item=>item.id===child));
    await assert.rejects(()=>serviceModule.updateVendorTechnicalReport({userId:actor,issueId:child,command:{...command,items:workItems},deferConsumers:()=>{}}),error=>error.status===404);
    await assert.rejects(()=>writeItems(workItems,'submit'),error=>error.status===400);
    await writeItems(workItems);assert.equal(await db.technicalIssue.count({where:{vendorReportParentId:multiReport.id}}),1,'repeated save reuses child');
    await writeItems([workItems[0]]);assert.equal((await db.technicalIssue.findUnique({where:{id:child}})).executionStatus,'CANCELED');
    workItems[1].completed=true;await writeItems(workItems,'submit');
    multiReport=await db.vendorTechnicalReport.findUnique({where:{id:multiReport.id},include:{items:{where:{isActive:true}}}});
    const finalReview=await reviewModule.getStaffVendorReport(admin.id,multi.id);
    const multiAccept={actorId:admin.id,issueId:multi.id,command:{action:'accept',issueVersion:finalReview.issueVersion,reportVersion:finalReview.report.version,note:''},deferConsumers:()=>{}};
    failPayment=true;await assert.rejects(()=>reviewModule.reviewVendorTechnicalReport(multiAccept),/Controlled payment failure/);failPayment=false;
    assert.equal(await db.payment.count({where:{technical_issue_id:{in:multiReport.items.map(line=>line.technicalIssueId)}}}),0);
    await reviewModule.reviewVendorTechnicalReport(multiAccept);
    const paid=await db.payment.findMany({where:{technical_issue_id:{in:multiReport.items.map(line=>line.technicalIssueId)}}});
    assert.equal(paid.length,2);assert.equal(paid.reduce((sum,row)=>sum+Number(row.amount),0),150000);
    assert.equal((await reviewModule.getStaffVendorReport(admin.id,multi.id)).finalCost,150000);
    console.log('Multi-item catalog/price/completion, canonical child reuse/cancellation, atomic whole-report acceptance and item-level payment totals passed.');
    console.log('PostgreSQL vendor scope, private DTO, double submit, shop-only completion, concurrent review, reassignment and revocation checks passed. Payment/worker ports are isolated; owning-command regression runs separately.');
  } finally { await db.$disconnect(); }
}

(async () => { await unit(); if (process.argv.includes('--database')) await database(); })().catch(error => { console.error(error); process.exitCode = 1; });

