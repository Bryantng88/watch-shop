/* eslint-disable @typescript-eslint/no-require-imports -- Isolated contract and PostgreSQL fixture runner. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const ts=require('typescript'),root=path.resolve(__dirname,'..');
function loader(overrides={}){
 const cache=new Map();
 function load(file){
  const absolute=path.isAbsolute(file)?file:path.join(root,file);
  const filename=[absolute,absolute+'.ts',absolute+'.tsx',path.join(absolute,'index.ts')].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
  if(!filename)throw Error('Missing fixture source '+file);
  if(cache.has(filename))return cache.get(filename).exports;
  const loadedModule={exports:{}};cache.set(filename,loadedModule);
  const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
  const request=id=>Object.hasOwn(overrides,id)?overrides[id]:id.startsWith('@/')?load(path.join(root,'src',id.slice(2))):id.startsWith('.')?load(path.resolve(path.dirname(filename),id)):require(id);
  vm.runInNewContext(code,{module:loadedModule,exports:loadedModule.exports,require:request,URL,URLSearchParams,Response,Request,console,process},{filename});
  return loadedModule.exports;
 }
 return load;
}
const plain=loader(),policy=plain('src/domains/payment/shared/unpaid-cases.ts'),nav=plain('src/domains/shared/ui/navigation/operations-navigation.ts'),P=plain('src/constants/permissions.ts').PERMISSIONS;
const repo=plain('src/domains/payment/server/unpaid-cases.repo.ts');
const input=(area='technical',extra={})=>({area,q:'',page:1,pageSize:20,summary:false,...extra});
function normalize(value){return JSON.parse(JSON.stringify(value));}

async function unit(){
 assert.equal(policy.parseUnpaidCaseQuery(new URLSearchParams('area=media')),null);
 assert.equal(policy.parseUnpaidCaseQuery(new URLSearchParams('area=ALL')),null);
 assert.equal(policy.parseUnpaidCaseQuery(new URLSearchParams('area=technical&caseId=%00bad')),null);
 const parsed=policy.parseUnpaidCaseQuery(new URLSearchParams({area:'technical',page:'-1',pageSize:'999',q:'x'.repeat(200)}));
 assert.equal(parsed.page,1);assert.equal(parsed.pageSize,50);assert.equal(parsed.q.length,120);
 assert.deepEqual(normalize(nav.operationsEntries({permissions:[P.ORDER_VIEW]})).map(x=>x.key),['order']);
 assert.equal(nav.operationsDestination({permissions:[P.ORDER_VIEW]}),'/admin/orders');
 assert.equal(nav.operationsDestination({permissions:[P.TASK_VIEW]}),'/admin/coordination/operation');
 assert.equal(nav.operationsEntries({roles:['ADMIN'],permissions:[]}).length,7);
 assert.equal(nav.canReadUnpaidArea({permissions:[P.TASK_VIEW]},'technical'),false);
 assert.equal(nav.canReadUnpaidArea({permissions:[P.SERVICE_PAYMENT_VIEW]},'technical'),true);
 assert.equal(nav.canReadUnpaidArea({permissions:[P.SERVICE_PAYMENT_VIEW]},'shipment'),false);
 assert.equal(nav.canReadUnpaidArea({permissions:[P.PAYMENT_VIEW_ALL]},'shipment'),true);
 assert.equal(nav.canReadUnpaidArea({roles:['ADMIN'],permissions:[]},'order'),true);
 assert(nav.operationsStageLinks('technical').find(x=>x.label==='Đã xong').href.includes('tiCaseScope=DONE'));
 const central=new URL(policy.unpaidPaymentHref({id:'payment-fixture',direction:'OUT'}),'http://fixture');
 assert.equal(central.searchParams.get('view'),'payment-collection-flow');assert.equal(central.searchParams.get('flowQuery'),'payment-fixture');assert.equal(central.searchParams.get('flowPaymentDirection'),'OUT');
 assert.equal(policy.unpaidPaymentHref({id:'legacy-fixture',direction:'UNKNOWN'}),null,'missing direction never guesses a settlement action');
 for(const area of Object.keys(policy.UNPAID_CASE_SCOPES)){assert.equal(typeof nav.UNPAID_AREAS[area].permission,'string');assert(policy.parseUnpaidCaseQuery(new URLSearchParams({area})));}
 assert.throws(()=>repo.unpaidCaseListSql(input('ALL')));
 for(const area of ['order','acquisition','technical','shipment']){
  const statement=repo.unpaidCaseListSql(input(area,{q:"x%' OR TRUE --"}));
  assert(statement.text.includes('"status"=\'UNPAID\''));assert(statement.text.includes('"amount">0'));
  assert(!statement.text.includes("OR TRUE --"));assert(statement.values.includes("%x\\%' OR TRUE --%"));
  assert(!/\b(?:INSERT|UPDATE|DELETE|CREATE|DROP)\b/i.test(statement.text));
  assert(statement.values.includes(20));assert(statement.values.includes(0));
  assert(!repo.unpaidCaseListSql(input(area,{summary:true})).text.includes('"Product"'),'count read omits identity enrichment');
 }
 let auth={user:null,permissions:[]},reads=0,fail=false;
 const db={$queryRaw:async()=>{reads++;if(fail)throw Error('private database error');return[{allCount:2,total:1,items:[]}];}};
 const load=loader({
  'next/server':{NextResponse:{json:(data,options={})=>new Response(JSON.stringify(data),{...options,headers:{'content-type':'application/json',...options.headers}})}},
  '@/server/db/client':{prisma:db},
  '@/server/auth/requirePermission':{getCurrentUserPermissions:async()=>auth},
 });
 const route=load('src/app/api/admin/payments/unpaid-cases/route.ts');
 let response=await route.GET(new Request('http://fixture?area=technical'));assert.equal(response.status,401);assert.equal(reads,0);
 auth={user:{id:'fixture',roles:[]},permissions:[P.TASK_VIEW]};
 response=await route.GET(new Request('http://fixture?area=technical'));assert.equal(response.status,403);assert.equal(reads,0);
 auth.permissions=[P.SERVICE_PAYMENT_VIEW];response=await route.GET(new Request('http://fixture?area=shipment'));assert.equal(response.status,403);assert.equal(reads,0);
 response=await route.GET(new Request('http://fixture?area=technical&summary=1'));assert.equal(response.status,200);assert.equal((await response.json()).allCount,2);assert.equal(reads,1);assert.equal(response.headers.get('cache-control'),'private, no-store');
 response=await route.GET(new Request('http://fixture?area=technical'));assert.equal(response.status,200);const page=await response.json();assert.equal(page.allCount,2);assert.equal(page.total,1);assert.equal(page.totalPages,1);
 for(const[area,permission]of Object.entries({order:P.ORDER_PAYMENT_VIEW,acquisition:P.ACQUISITION_PAYMENT_VIEW,technical:P.SERVICE_PAYMENT_VIEW,shipment:P.SHIPMENT_PAYMENT_VIEW})){
  auth.permissions=[permission];response=await route.GET(new Request('http://fixture?area='+area+'&summary=1'));assert.equal(response.status,200);
 }
 const before=reads;response=await route.GET(new Request('http://fixture?area=ALL'));assert.equal(response.status,400);assert.equal(reads,before);
 fail=true;auth.permissions=[P.SERVICE_PAYMENT_VIEW];response=await route.GET(new Request('http://fixture?area=technical'));assert.equal(response.status,503);assert(!(await response.text()).includes('private database error'));
 console.log('PASS unpaid input bounds, navigation/read scopes, financial authorization before reads, no-store/error states and read-only parameterized queries');
}

function sqlFixture(){
 const database=process.env.UNPAID_CASES_TEST_DATABASE_URL;
 assert(database,'UNPAID_CASES_TEST_DATABASE_URL is required for --sql');
 const url=new URL(database);assert(['localhost','127.0.0.1','postgres'].includes(url.hostname)&&url.pathname.endsWith('_test'),'only an explicit local test database is accepted');
 const schema='unpaid_cases_contract_'+process.pid;
 function execute(sql){const result=spawnSync('psql',[database,'-X','-qAt','-v','ON_ERROR_STOP=1','-c',sql],{encoding:'utf8',maxBuffer:1024*1024});if(result.error)throw result.error;assert.equal(result.status,0,result.stderr);return result.stdout.trim();}
 const literal=value=>typeof value==='number'?String(value):value===null?'NULL':"'"+String(value).replaceAll("'","''")+"'";
 function query(statement){const text=`SELECT row_to_json(result) FROM (${statement.text}) result`;const args=statement.values.length?`(${statement.values.map(literal).join(',')})`:'';const output=execute(`SET search_path TO "${schema}"; PREPARE case_read AS ${text}; EXECUTE case_read${args};`);return JSON.parse(output.split('\n').at(-1));}
 execute(`CREATE SCHEMA "${schema}"; SET search_path TO "${schema}";
 CREATE TABLE "Payment" (id text PRIMARY KEY,"refNo" text,amount numeric(12,2),currency text NOT NULL DEFAULT 'VND',direction text,status text,"order_id" text,"acquisition_id" text,"service_request_id" text,"technical_issue_id" text,"shipment_id" text,purpose text DEFAULT 'MAINTENANCE_COST',method text DEFAULT 'BANK_TRANSFER',"payeeName" text,"updatedAt" timestamp DEFAULT now());
 CREATE TABLE "TechnicalIssue" (id text PRIMARY KEY,"serviceRequestId" text,summary text,"vendorNameSnap" text);
 CREATE TABLE "Product" (id text PRIMARY KEY,title text,"primaryImageUrl" text);
 CREATE TABLE "ServiceRequest" (id text PRIMARY KEY,"refNo" text,"productId" text,"modelSnapshot" text,"primaryImageUrlSnapshot" text);
 CREATE TABLE "Order" (id text PRIMARY KEY,"refNo" text,"customerName" text);
 CREATE TABLE "OrderItem" (id text PRIMARY KEY,"orderId" text,"productId" text,title text,img text,"createdAt" timestamp DEFAULT now());
 CREATE TABLE "Acquisition" (id text PRIMARY KEY,"refNo" text);
 CREATE TABLE "AcquisitionItem" (id text PRIMARY KEY,"acquisitionId" text,"productId" text,"productTitle" text,"createdAt" timestamp DEFAULT now());
 CREATE TABLE "Shipment" (id uuid PRIMARY KEY,"refNo" text,"orderId" text,"customerName" text);
 INSERT INTO "Product" VALUES ('watch1','Same watch title',NULL),('watch2','Same watch title',NULL);
 INSERT INTO "ServiceRequest" (id,"refNo","productId") VALUES ('sr1','SR-ONE','watch1'),('sr2','SR-TWO','watch2'),('unpriced','SR-UNPRICED','watch1');
 INSERT INTO "TechnicalIssue"(id,"serviceRequestId") VALUES ('ti1','sr1'),('ti2','sr1'),('ti3','sr2');
 INSERT INTO "Order" VALUES ('order1','OD-ONE','Customer fixture'); INSERT INTO "OrderItem"(id,"orderId","productId",title) VALUES ('oi1','order1','watch1','Watch');
 INSERT INTO "Acquisition" VALUES ('acq1','PN-ONE'); INSERT INTO "AcquisitionItem"(id,"acquisitionId","productId","productTitle") VALUES ('ai1','acq1','watch2','Watch');
 INSERT INTO "Shipment" VALUES ('11111111-1111-4111-8111-111111111111','GH-ONE','order1','Customer fixture');
 INSERT INTO "Payment"(id,amount,direction,status,"technical_issue_id") VALUES ('t1',100,'OUT','UNPAID','ti1'),('t2',200,'OUT','UNPAID','ti2'),('paid',500,'OUT','PAID','ti1'),('collected',40,'OUT','COLLECTED','ti1'),('t3',700,'OUT','UNPAID','ti3'),('zero',0,'OUT','UNPAID','ti3'),('negative',-5,'OUT','UNPAID','ti3'),('canceled',80,'OUT','CANCELED','ti3'),('refunded',90,'OUT','REFUNDED','ti3');
 INSERT INTO "Payment"(id,amount,currency,direction,status,"technical_issue_id") VALUES ('usd',10,'USD','OUT','UNPAID','ti1');
 INSERT INTO "Payment"(id,amount,direction,status,"service_request_id") VALUES ('incoming',60,'IN','UNPAID','sr1');
 INSERT INTO "Payment"(id,amount,direction,status,"order_id") VALUES ('order-payment',500,'IN','UNPAID','order1');
 INSERT INTO "Payment"(id,amount,direction,status,"acquisition_id") VALUES ('acq-payment',1000,'OUT','UNPAID','acq1');
 INSERT INTO "Payment"(id,amount,direction,status,"order_id","shipment_id") VALUES ('ship-payment',45,'OUT','UNPAID','order1','11111111-1111-4111-8111-111111111111');`);
 try{
  let result=query(repo.unpaidCaseListSql(input()));assert.equal(result.allCount,2);assert.equal(result.total,2);assert.equal(result.items.length,2);
  const sr=result.items.find(row=>row.id==='sr1');assert.equal(sr.paymentCount,4);assert.equal(sr.balances.length,3);assert.equal(sr.balances.find(b=>b.currency==='VND'&&b.direction==='OUT').amount,'300.00');assert.equal(sr.balances.find(b=>b.currency==='USD').amount,'10.00');assert.equal(sr.balances.find(b=>b.direction==='IN').amount,'60.00');assert(!result.items.some(row=>row.id==='unpriced'));
  result=query(repo.unpaidCaseListSql(input('technical',{q:'SR-ONE'})));assert.equal(result.total,1);assert.equal(result.allCount,2);
  result=query(repo.unpaidCaseListSql(input('technical',{q:'%'})));assert.equal(result.total,0);assert.equal(result.allCount,2);
  result=query(repo.unpaidCaseListSql(input('technical',{pageSize:1})));assert.equal(result.total,2);assert.equal(result.items.length,1);
  result=query(repo.unpaidCaseListSql(input('technical',{page:99})));assert.equal(result.total,2);assert.deepEqual(result.items,[]);
  result=query(repo.unpaidCasePaymentsSql(input('technical',{caseId:'sr1',pageSize:2})));assert.equal(result.total,4);assert.equal(result.items.length,2);assert(result.items.every(row=>!['paid','collected'].includes(row.id)));
  result=query(repo.unpaidCasePaymentsSql(input('technical',{caseId:"sr1' OR TRUE --"})));assert.equal(result.total,0);
  for(const area of ['order','acquisition','shipment']){result=query(repo.unpaidCaseListSql(input(area)));assert.equal(result.total,1);assert.equal(result.items[0].paymentCount,1);}
  result=query(repo.unpaidCaseListSql(input('order')));assert.equal(result.items[0].balances[0].amount,'500.00','shipment payment is not duplicated under order');
  result=query(repo.unpaidCaseListSql(input('technical',{summary:true})));assert.equal(result.allCount,2);
  execute(`SET search_path TO "${schema}"; UPDATE "Payment" SET status='PAID' WHERE id='t1';`);
  result=query(repo.unpaidCaseListSql(input()));assert.equal(result.total,2);assert.equal(result.items.find(row=>row.id==='sr1').balances.find(b=>b.currency==='VND'&&b.direction==='OUT').amount,'200.00','partial settlement retains remaining case debt');
  execute(`SET search_path TO "${schema}"; UPDATE "Payment" SET status='PAID' WHERE id IN ('t2','usd','incoming');`);
  result=query(repo.unpaidCaseListSql(input()));assert.equal(result.total,1);assert.equal(result.items[0].id,'sr2','only fully settled case leaves the unpaid view');
  console.log('PASS PostgreSQL grouping by SR/owner, same-title identities, partial/full settlement, currencies/directions, canceled/refunded/zero/unpriced exclusions, stable counts/pagination and scope overlap');
 }finally{execute(`DROP SCHEMA "${schema}" CASCADE;`);}
}
(async()=>{await unit();if(process.argv.includes('--sql'))sqlFixture();})().catch(error=>{console.error(error);process.exitCode=1;});
