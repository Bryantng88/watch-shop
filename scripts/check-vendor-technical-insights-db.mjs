// Owned, disposable PostgreSQL schema; never runs against staging/production.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import esbuild from 'esbuild';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const url=new URL(process.env.DATABASE_URL||'http://invalid');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&url.pathname==='/admin_management_test','Only owned loopback admin_management_test is allowed');
const schema='technical_prices_'+randomUUID().replaceAll('-','');const owner=new PrismaClient({datasourceUrl:url.toString()});url.searchParams.set('schema',schema);const db=new PrismaClient({datasourceUrl:url.toString()});let created=false;
try{
 await owner.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);created=true;
 for(const ddl of [
  `CREATE TABLE "ServiceCatalog" (id text PRIMARY KEY,name text)`,
  `CREATE TABLE "TechnicalDetailCatalog" (id text PRIMARY KEY,name text)`,
  `CREATE TABLE "ServiceRequest" (id text PRIMARY KEY,"vendorId" text,"refNo" text,status text,"servicecatalogid" text,"updatedAt" timestamp DEFAULT now())`,
  `CREATE TABLE "TechnicalIssue" (id text PRIMARY KEY,"vendorId" text,"serviceRequestId" text,"serviceCatalogId" text,"technicalDetailCatalogId" text,"executionStatus" text,"actualCost" numeric,"completedAt" timestamp DEFAULT now(),"updatedAt" timestamp DEFAULT now(),"canceledAt" timestamp)`,
  `CREATE TABLE "MaintenanceRecord" (id text PRIMARY KEY,"vendorId" text,"serviceRequestId" text,"technicalIssueId" text,"serviceCatalogId" text,"approvalStatus" text DEFAULT 'NOT_REQUIRED',"eventType" text,"totalCost" numeric,currency text DEFAULT 'VND',"servicedAt" timestamp DEFAULT now(),"createdAt" timestamp DEFAULT now())`,
 ])await db.$executeRawUnsafe(ddl);
 await db.$executeRawUnsafe(`INSERT INTO "ServiceCatalog" VALUES ('oil','Lau dầu')`);
 await db.$executeRawUnsafe(`INSERT INTO "TechnicalDetailCatalog" VALUES ('spa','Spa')`);
 await db.$executeRawUnsafe(`INSERT INTO "ServiceRequest" (id,"vendorId",status,servicecatalogid) VALUES ('parent','v1','IN_PROGRESS','oil'),('other-parent','v2','COMPLETED','oil'),('legacy','v1','COMPLETED','oil'),('snapshot','v1','DELIVERED','oil'),('usd','v1','COMPLETED','oil'),('unknown','v1','COMPLETED','oil'),('cancel','v1','CANCELED','oil')`);
 await db.$executeRawUnsafe(`INSERT INTO "TechnicalIssue" (id,"vendorId","serviceRequestId","serviceCatalogId","executionStatus","actualCost") VALUES ('t1','v1','parent','oil','DONE',100),('t2','v1','other-parent','oil','DONE',300),('zero',NULL,'parent','oil','DONE',0),('open','v1','parent','oil','OPEN',900),('missing','v1','parent','oil','DONE',NULL),('unclassified','v1','parent',NULL,'DONE',50),('private','v2','other-parent','oil','DONE',9000),('cancelled','v1','cancel','oil','DONE',600)`);
 await db.$executeRawUnsafe(`INSERT INTO "TechnicalIssue" (id,"vendorId","serviceRequestId","technicalDetailCatalogId","executionStatus","actualCost") VALUES ('spa','v1','parent','spa','DONE',400)`);
 await db.$executeRawUnsafe(`INSERT INTO "TechnicalIssue" (id,"vendorId","serviceRequestId","serviceCatalogId","executionStatus","actualCost","completedAt") VALUES ('old','v1','parent','oil','DONE',9000,now()-interval '2 years')`);
 await db.$executeRawUnsafe(`INSERT INTO "MaintenanceRecord" (id,"vendorId","serviceRequestId","technicalIssueId","serviceCatalogId","eventType","totalCost") VALUES ('mirror','v1','parent','t1','oil','COST',999),('parent-duplicate','v1','parent',NULL,'oil','COST',999),('c1','v1','legacy',NULL,'oil','COST',90),('c2','v1','legacy',NULL,'oil','COST',110),('completion-copy','v1','legacy',NULL,'oil','COMPLETED',200),('s1','v1','snapshot',NULL,'oil','COMPLETED',80),('s2','v1','snapshot',NULL,'oil','COMPLETED',120)`);
 await db.$executeRawUnsafe(`UPDATE "MaintenanceRecord" SET "servicedAt"=now()-interval '1 day' WHERE id='s1'`);
 await db.$executeRawUnsafe(`INSERT INTO "MaintenanceRecord" (id,"vendorId","serviceRequestId","serviceCatalogId","eventType","approvalStatus","totalCost",currency) VALUES ('pending','v1','legacy','oil','COST','PENDING',500,'VND'),('rejected','v1','legacy','oil','COST','REJECTED',800,'VND'),('wrong-vendor','v2','legacy','oil','COST','APPROVED',9000,'VND'),('usd','v1','usd','oil','COST','APPROVED',10,'USD')`);
 const bundle=await esbuild.build({entryPoints:[path.join(root,'src/domains/contacts/server/vendor-technical-insights.repo.ts')],bundle:true,write:false,platform:'node',format:'cjs',packages:'external'});const fixture={exports:{}};vm.runInNewContext(bundle.outputFiles[0].text,{module:fixture,exports:fixture.exports,require});const query=fixture.exports.vendorTechnicalInsightsRepo;
 const base={period:'12',page:1,currency:'VND'};const result=await query(db,'v1',base);
 assert.equal(result.total,3);const oil=result.groups.find(g=>g.key==='SC:oil'&&g.currency==='VND');assert.equal(oil.count,5);assert.equal(oil.average,144);assert.equal(oil.minimum,0);assert.equal(oil.maximum,300);assert.equal(result.unclassified,1);assert.equal(result.unpriced,2);
 assert.equal(result.groups.find(g=>g.currency==='USD').average,10);assert.equal(result.groups.find(g=>g.key==='TD:spa').average,400);
 const samples=await query(db,'v1',{...base,group:'SC:oil'});assert.equal(samples.total,5);assert.equal(samples.samples.length,5);assert.ok(!samples.samples.some(s=>['private','old','open','cancelled'].includes(s.id)));
 assert.equal((await query(db,'v1',{...base,group:'SC:oil',page:2})).samples.length,0);
 assert.equal((await query(db,'v1',{...base,period:'all'})).groups.find(g=>g.key==='SC:oil'&&g.currency==='VND').count,6);
 assert.equal((await query(db,'nobody',base)).total,0);
 await db.$executeRawUnsafe(`INSERT INTO "ServiceRequest" (id,"vendorId",status,servicecatalogid) VALUES ('mixed','v1','COMPLETED','oil')`);
 await db.$executeRawUnsafe(`INSERT INTO "MaintenanceRecord" (id,"vendorId","serviceRequestId","serviceCatalogId","eventType","totalCost",currency) VALUES ('mixed','v1','mixed','oil','COST',999,'MIXED')`);
 const invalidCurrency=await query(db,'v1',base);assert.equal(invalidCurrency.total,3);assert.equal(invalidCurrency.unpriced,3);assert.equal(invalidCurrency.groups.find(g=>g.key==='SC:oil'&&g.currency==='VND').average,144);
 console.log('PASS technical pricing insights: authoritative TI costs, no log double count, approved legacy costs, completion snapshots, classification, zero/missing costs, currency isolation, time filters, scoped vendor and bounded drill-down');
}finally{await db.$disconnect();if(created)await owner.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);await owner.$disconnect();}
