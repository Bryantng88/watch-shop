// Owned disposable schema only; never write customer/vendor fixtures to public tables.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {PrismaClient} from '@prisma/client';
import esbuild from 'esbuild';
const require=createRequire(import.meta.url),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const url=new URL(process.env.DATABASE_URL||'http://invalid');
const ci=['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&url.pathname==='/admin_management_test';
const stage=process.env.CONTACTS_DB_REHEARSAL==='1'&&url.hostname==='watch-shop-staging-db'&&url.pathname==='/watch_shop_storefront_staging';
assert.ok(ci||stage,'Only owned CI database or explicit isolated staging-schema rehearsal');
const schema='contacts_test_'+randomUUID().replaceAll('-','');
url.searchParams.set('connection_limit','4');url.searchParams.set('pool_timeout','10');
const owner=new PrismaClient({datasourceUrl:url.toString()});url.searchParams.set('schema',schema);
const db=new PrismaClient({datasourceUrl:url.toString()});let created=false;
try{
 await owner.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);created=true;
 const ddl=[
  `CREATE TYPE "VendorBusinessRole" AS ENUM ('TRADE','TECHNICAL','STRAP')`,
  `CREATE TABLE "Customer" (id text PRIMARY KEY,name text,phone text,email text,address text,"updatedAt" timestamp DEFAULT now())`,
  `CREATE TABLE "Vendor" (id text PRIMARY KEY,name text,phone text,email text,address text,"updatedAt" timestamp DEFAULT now(),"createdAt" timestamp DEFAULT now(),role text DEFAULT 'SUPPLIER',"businessRoles" "VendorBusinessRole"[] NOT NULL DEFAULT ARRAY[]::"VendorBusinessRole"[],"isActive" boolean DEFAULT true,"isAuthorized" boolean DEFAULT false,"bankName" text,"bankAcc" text,note text)`,
  `CREATE TABLE "Order" (id text PRIMARY KEY,"customerId" text,"refNo" text,"createdAt" timestamp DEFAULT now(),status text,subtotal numeric)`,
  `CREATE TABLE "Acquisition" (id text PRIMARY KEY,"vendorId" text,"refNo" text,"acquiredAt" timestamp DEFAULT now(),"accquisitionStt" text,"totalAmount" numeric,currency text,consignment jsonb,type text DEFAULT 'PURCHASE')`,
  `CREATE TABLE "AcquisitionItem" (id text,"acquisitionId" text,"productType" text,"productTitle" text)`,
  `CREATE TABLE "ServiceRequest" (id text PRIMARY KEY,"vendorId" text,"refNo" text,"createdAt" timestamp DEFAULT now(),status text)`,
  `CREATE TABLE "TechnicalIssue" (id text PRIMARY KEY,"vendorId" text,"serviceRequestId" text,"createdAt" timestamp DEFAULT now(),"executionStatus" text,"actualCost" numeric,"estimatedCost" numeric,"canceledAt" timestamp,area text,"issueType" text,summary text)`,
  `CREATE TABLE "MaintenanceRecord" (id text,"serviceRequestId" text,"technicalIssueId" text,"vendorId" text,"totalCost" numeric,currency text DEFAULT 'VND')`,
  `CREATE TABLE "Payment" (id text,amount numeric,currency text,direction text,status text,type text,acquisition_id text,technical_issue_id text,service_request_id text,vendor_id text,"paidAt" timestamp DEFAULT now())`,
 ];
 for(const sql of ddl)await db.$executeRawUnsafe(sql);
 await db.$executeRawUnsafe(`INSERT INTO "Customer"(id,name) VALUES ('many','Sort Z'),('few','Sort A'),('none','Sort N')`);
 await db.$executeRawUnsafe(`INSERT INTO "Order"(id,"customerId",status,subtotal) SELECT 'o'||n,'many',CASE WHEN n<=20 THEN 'COMPLETED' WHEN n=35 THEN 'CANCELLED' ELSE 'PROCESSING' END,100 FROM generate_series(1,35) n`);
 await db.$executeRawUnsafe(`INSERT INTO "Order"(id,"customerId",status,subtotal) VALUES ('f','few','COMPLETED',50),('guest',NULL,'PROCESSING',99999)`);
 await db.$executeRawUnsafe(`INSERT INTO "Vendor"(id,name,"bankAcc",note) VALUES ('v1','Vendor 1','PRIVATE BANK','PRIVATE NOTE'),('v2','Vendor 2',NULL,NULL),('v0','Vendor 0',NULL,NULL),('v3','Vendor 3',NULL,NULL)`);
 await db.$executeRawUnsafe(`INSERT INTO "Acquisition"(id,"vendorId","accquisitionStt","totalAmount",currency) VALUES ('a','v1','POSTED',100,'VND'),('b','v1','POSTED',100,'VND'),('c','v1','CANCELED',100,'VND'),('usd','v2','POSTED',2,'USD'),('vnd','v2','POSTED',3,'VND')`);
 await db.$executeRawUnsafe(`INSERT INTO "AcquisitionItem" (id,"acquisitionId","productType") SELECT id,id,CASE WHEN "vendorId"='v2' THEN 'WATCH_STRAP' ELSE 'WATCH' END FROM "Acquisition"`);
 await db.$executeRawUnsafe(`INSERT INTO "ServiceRequest"(id,"vendorId",status) VALUES ('parent','v1','DONE'),('legacy','v1','DONE'),('unpriced','v3','DONE')`);
 await db.$executeRawUnsafe(`INSERT INTO "TechnicalIssue"(id,"serviceRequestId","executionStatus","actualCost","estimatedCost") VALUES ('ti','parent','COMPLETED',100,100),('unknown','unpriced','COMPLETED',NULL,100)`);
 await db.$executeRawUnsafe(`INSERT INTO "MaintenanceRecord"(id,"serviceRequestId","technicalIssueId","vendorId","totalCost") VALUES ('m','legacy',NULL,'v1',100)`);
 await db.$executeRawUnsafe(`INSERT INTO "Payment" (id,amount,currency,direction,status,type,acquisition_id,technical_issue_id,service_request_id) VALUES ('pa',50,'VND','OUT','PAID','ACQUISITION','a',NULL,NULL),('pb',100,'VND','OUT','COLLECTED','ACQUISITION','b',NULL,NULL),('pti',100,'VND','OUT','PAID','SERVICE',NULL,'ti','parent'),('legacy',25,'VND','OUT','PAID','SERVICE',NULL,NULL,'legacy'),('wrong-direction',1000,'VND','IN','PAID','ACQUISITION','a',NULL,NULL),('refund',1000,'VND','OUT','REFUNDED','ACQUISITION','a',NULL,NULL),('unknown',100,'VND','OUT','PAID','SERVICE',NULL,'unknown','unpriced')`);
 let code;
 if(process.env.CONTACTS_FIXTURE_BUNDLE)code=await fs.readFile(process.env.CONTACTS_FIXTURE_BUNDLE,'utf8');
 else {
  const result=await esbuild.build({stdin:{contents:`export {contactTransactionDirectoryRepo} from './src/domains/contacts/server/contact-transactions.repo';export {getVendorTransactions,getVendorDetail} from './src/domains/contacts/server/vendor-transactions.service';`,loader:'ts',resolveDir:root},bundle:true,write:false,platform:'node',format:'cjs',packages:'external',plugins:[{name:'owned-db',setup(build){
   build.onResolve({filter:/^@\/server\/db\/client$/},()=>({path:'db',namespace:'fixture'}));build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const prisma=globalThis.__db'}));
   build.onResolve({filter:/^@\//},async({path:p})=>{for(const suffix of ['.ts','.tsx']){const file=path.join(root,p.replace(/^@\//,'src/'))+suffix;try{await fs.access(file);return{path:file}}catch{}}return null;});
  }}]});code=result.outputFiles[0].text;
 }
 const fixture={exports:{}};vm.runInNewContext(code,{module:fixture,exports:fixture.exports,require,__db:db,Date,encodeURIComponent});
 const {contactTransactionDirectoryRepo:list,getVendorTransactions:history,getVendorDetail:detail}=fixture.exports;
 const customers=await list(db,'customers','Sort',1,'all','ordersDesc');
 assert.deepEqual(Array.from(customers.items,i=>i.id),['many','few','none']);
 assert.deepEqual(JSON.parse(JSON.stringify(customers.viewCounts)),{all:3,open:1,completed:2});
 assert.deepEqual(JSON.parse(JSON.stringify(customers.items[0].transactionSummary)),{open:14,completed:20,cancelled:1,pending:14,partial:0,unpriced:0,review:0,draft:0});
 assert.match(customers.items[0].updatedAt,/Z$/,'edit concurrency timestamp remains Zod datetime compatible');
 const open=await list(db,'customers','Sort',1,'open','ordersAsc');assert.equal(open.items.length,1);assert.equal(open.items[0].orderCount,14);assert.equal(open.items[0].totalOrderValue,1400);
 assert.equal(open.items[0].transactionSummary.completed,0,'row summary follows the same active filter as count and value');
 const completed=await list(db,'customers','Sort',1,'completed','ordersAsc');assert.deepEqual(Array.from(completed.items,i=>i.id),['few','many']);
 const scope={acquisitions:'all',services:true};
 const vendors=await list(db,'vendors','',1,'all','ordersDesc',scope);assert.equal(vendors.items[0].id,'v1');assert.equal(vendors.items[0].orderCount,5,'TI parent service not counted twice');assert.equal(vendors.items[0].totalOrderValue,500);
 assert.equal(vendors.items.find(i=>i.id==='v1').transactionSummary.pending,2);assert.equal(vendors.items.find(i=>i.id==='v1').transactionSummary.partial,2);assert.equal(vendors.items.find(i=>i.id==='v1').transactionSummary.cancelled,1);
 assert.equal(vendors.items.find(i=>i.id==='v2').totalOrderValue,null,'never add VND to USD');
 assert.equal(vendors.items.find(i=>i.id==='v0').orderCount,0);assert.equal(vendors.items.find(i=>i.id==='v0').totalOrderValue,0);
 const unpaid=await history('v1',1,'unpaid',scope,db);assert.equal(unpaid.total,2,'partial and legacy payments remain unpaid; wrong direction/refunds ignored');
 const paid=await history('v1',1,'paid',scope,db);assert.equal(paid.total,2);assert.ok(paid.items.every(i=>i.settled&&!i.cancelled));
 const full=await history('v1',1,'all',scope,db);assert.equal(full.total,5);assert.ok(full.items.some(i=>i.kind==='TECHNICAL_ISSUE'));assert.ok(full.items.some(i=>i.kind==='SERVICE'));
 const partial=full.items.find(i=>i.kind==='ACQUISITION'&&i.id==='a');assert.equal(partial.paidAmount,50);assert.equal(partial.remainingAmount,50);assert.equal(partial.paymentCount,1);assert.ok(partial.lastPaymentAt);
 const outgoing=full.directionSummaries.find(s=>s.direction==='OUT'&&s.currency==='VND');assert.equal(outgoing.paid,275);assert.equal(outgoing.remaining,125,'cancelled/paid items do not become outstanding');
 await db.$executeRawUnsafe(`UPDATE "AcquisitionItem" SET "productTitle"='Seiko khách A' WHERE "acquisitionId"='a'`);
 const detailQuery=await history('v1',1,'all',scope,db,{mode:'detail',source:'ACQUISITION',q:'Seiko',direction:'OUT'});assert.equal(detailQuery.pageSize,25);assert.equal(detailQuery.total,1);assert.equal(detailQuery.items[0].id,'a');assert.equal(detailQuery.items[0].title,'Seiko khách A');assert.equal(detailQuery.directionSummaries[0].remaining,50);
 assert.equal((await history('v1',1,'all',{acquisitions:'none',services:true},db,{mode:'detail',source:'ACQUISITION'})).total,0,'detail filters cannot widen financial scopes');
 const watchOnly=await history('v1',1,'all',{acquisitions:'watch',services:false},db);assert.equal(watchOnly.total,3);
 assert.equal((await history('v2',1,'all',{acquisitions:'watch',services:false},db)).total,0);
 assert.equal((await history('v3',1,'paid',scope,db)).total,0,'estimated/unknown actual cost is not falsely paid');
 const privateView=await detail('v1',false,false,db);assert.equal(privateView.bankAcc,undefined);assert.equal(privateView.note,undefined);
 const financeView=await detail('v1',true,false,db);assert.equal(financeView.bankAcc,'PRIVATE BANK');assert.equal(financeView.note,undefined);
 await db.$executeRawUnsafe(`INSERT INTO "Customer"(id,name) SELECT 'g'||n,'Global '||n FROM generate_series(0,34) n`);
 await db.$executeRawUnsafe(`INSERT INTO "Order"(id,"customerId",status,subtotal) SELECT 'g'||n||'-'||i,'g'||n,'PROCESSING',1 FROM generate_series(0,34) n CROSS JOIN LATERAL generate_series(1,n+1) i`);
 const global=await list(db,'customers','Global',2,'all','ordersDesc');assert.equal(global.total,35);assert.equal(global.items.length,5);assert.equal(global.items[0].id,'g4','sort all contacts before pagination');assert.equal(global.viewCounts.open,35);
 await db.$executeRawUnsafe(`INSERT INTO "ServiceRequest"(id,"vendorId",status) VALUES ('mixed','v3','DONE')`);
 await db.$executeRawUnsafe(`INSERT INTO "Payment" (id,amount,currency,direction,status,type,acquisition_id,technical_issue_id,service_request_id) VALUES ('mixed-vnd',100,'VND','OUT','PAID','SERVICE',NULL,NULL,'mixed'),('mixed-usd',2,'USD','OUT','PAID','SERVICE',NULL,NULL,'mixed')`);
 const mixed=await history('v3',1,'unpaid',scope,db);assert.ok(mixed.items.some(i=>i.total===null&&i.currency==='MIXED'&&!i.settled));
 assert.equal((await list(db,'vendors','Vendor 3',1,'all','nameAsc',scope)).items[0].totalOrderValue,null);
 // SR-only historical work remains visible alongside newer TI work only if
 // it has its own non-TI maintenance/payment source; never count TI twice.
 await db.$executeRawUnsafe(`INSERT INTO "MaintenanceRecord"(id,"serviceRequestId","vendorId","totalCost") VALUES ('legacy-with-ti','parent','v1',40)`);
 const legacyWithTi=await history('v1',1,'all',scope,db);assert.equal(legacyWithTi.total,6);assert.equal(legacyWithTi.items.find(i=>i.kind==='SERVICE'&&i.id==='parent').total,40);
 // Each consignment uses the Acquisition payment owner, but is listed once as
 // its own source. Active terms are not a payable amount; only SALE sets net.
 await db.$executeRawUnsafe(`INSERT INTO "Vendor"(id,name) VALUES ('kg','Consignment fixture'),('ti-vendor','TI-only fixture')`);
 await db.$executeRawUnsafe(`INSERT INTO "Acquisition"(id,"vendorId","accquisitionStt","totalAmount",currency,type,consignment) VALUES
 ('kg-in','kg','POSTED',900,'VND','CONSIGNMENT','{"version":1,"direction":"IN","status":"SOLD"}'),
 ('kg-out','kg','POSTED',800,'VND','CONSIGNMENT','{"version":1,"direction":"OUT","status":"SOLD"}'),
 ('kg-active','kg','POSTED',0,'VND','CONSIGNMENT','{"version":1,"direction":"IN","status":"ACTIVE"}'),
 ('kg-return','kg','POSTED',0,'VND','CONSIGNMENT','{"version":1,"direction":"OUT","status":"RETURNED"}'),
 ('kg-zero','kg','POSTED',0,'VND','CONSIGNMENT','{"version":1,"direction":"IN","status":"SETTLED"}'),
 ('kg-legacy','kg','POSTED',600,'VND','CONSIGNMENT',NULL)`);
 await db.$executeRawUnsafe(`INSERT INTO "AcquisitionItem" (id,"acquisitionId","productType") SELECT id,id,'WATCH' FROM "Acquisition" WHERE "vendorId"='kg'`);
 await db.$executeRawUnsafe(`INSERT INTO "Payment" (id,amount,currency,direction,status,type,acquisition_id) VALUES
 ('kg-in-paid',900,'VND','OUT','PAID','ACQUISITION','kg-in'),
 ('kg-out-paid',800,'VND','IN','COLLECTED','ACQUISITION','kg-out'),
 ('kg-out-wrong',9999,'VND','OUT','PAID','ACQUISITION','kg-out'),
 ('kg-legacy-paid',600,'VND','OUT','PAID','ACQUISITION','kg-legacy')`);
 const kg=await history('kg',1,'all',scope,db);assert.equal(kg.total,6);assert.ok(kg.items.every(i=>i.kind==='CONSIGNMENT'&&i.href.startsWith('/admin/consignments?id=')));
 assert.equal(kg.items.find(i=>i.id==='kg-in').direction,'OUT');assert.equal(kg.items.find(i=>i.id==='kg-out').direction,'IN');
 assert.equal(kg.items.find(i=>i.id==='kg-active').total,null);assert.equal(kg.items.find(i=>i.id==='kg-active').settled,false);
 assert.equal(kg.items.find(i=>i.id==='kg-return').cancelled,true);assert.equal(kg.items.find(i=>i.id==='kg-legacy').total,600);assert.equal(kg.items.find(i=>i.id==='kg-legacy').settled,true);assert.equal(kg.items.find(i=>i.id==='kg-zero').settled,true);
 assert.equal((await history('kg',1,'paid',scope,db)).total,4);assert.equal((await history('kg',1,'unpaid',scope,db)).total,1);
 assert.equal(kg.transactionCounts.consignments,6);assert.equal(kg.transactionCounts.acquisitions,0);assert.equal(kg.totalsByCurrency[0].value,null,'unpriced consignment must not silently count as zero');
 const kgDirectory=(await list(db,'vendors','Consignment fixture',1,'all','nameAsc',scope)).items[0];assert.equal(kgDirectory.orderCount,6);assert.equal(kgDirectory.transactionCounts.consignments,6);assert.equal(kgDirectory.totalOrderValue,null);
 assert.equal((await history('kg',1,'all',{acquisitions:'none',services:true},db)).total,0,'consignments retain acquisition financial scope');
 const incoming=kg.directionSummaries.find(s=>s.direction==='IN');assert.equal(incoming.paid,800);assert.equal(incoming.remaining,0);assert.equal(kg.directionSummaries.find(s=>s.direction==='OUT').unpriced,1);
 // A vendor with TI work alone is visible. An explicit payment to another
 // vendor does not settle the current vendor's TI balance.
 await db.$executeRawUnsafe(`INSERT INTO "ServiceRequest"(id,"vendorId",status) VALUES ('ti-only-parent','ti-vendor','COMPLETED')`);
 await db.$executeRawUnsafe(`INSERT INTO "TechnicalIssue"(id,"vendorId","serviceRequestId","executionStatus","actualCost",summary) VALUES ('ti-only','ti-vendor','ti-only-parent','DONE',250,'Sửa khóa nhà cung cấp')`);
 await db.$executeRawUnsafe(`INSERT INTO "Payment" (id,amount,currency,direction,status,type,technical_issue_id,service_request_id,vendor_id) VALUES ('wrong-vendor',250,'VND','OUT','PAID','SERVICE','ti-only','ti-only-parent','v1')`);
 const tiOnly=await history('ti-vendor',1,'unpaid',scope,db);assert.equal(tiOnly.total,1);assert.equal(tiOnly.items[0].title,'Sửa khóa nhà cung cấp');assert.equal(tiOnly.transactionCounts.technicalIssues,1);
 assert.equal((await history('ti-vendor',1,'all',{acquisitions:'all',services:false},db)).total,0);
 await db.$executeRawUnsafe(`INSERT INTO "Payment" (id,amount,currency,direction,status,type,technical_issue_id,service_request_id,vendor_id) VALUES ('right-vendor',250,'VND','OUT','PAID','SERVICE','ti-only','ti-only-parent','ti-vendor')`);
 assert.equal((await history('ti-vendor',1,'paid',scope,db)).total,1);
 console.log('PASS owned SQL fixture: global count sorting, per-view counts and totals, drafts/cancellation, partial/settled/refund/direction, TI de-duplication, legacy service, currency separation, owner scopes and vendor field privacy.');
}finally{await db.$disconnect();if(created){assert.match(schema,/^contacts_test_[a-f0-9]{32}$/);await owner.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);}await owner.$disconnect();}

