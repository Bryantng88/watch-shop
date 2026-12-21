/* eslint-disable @typescript-eslint/no-require-imports -- Local-only preview with synthetic, in-memory HTTP data. */
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const esbuild=require('./lib/admin-fixture-esbuild.cjs');
const root=path.resolve(__dirname,'..');
const summary=()=>({open:0,completed:0,cancelled:0,pending:0,partial:0,unpriced:0,review:0,draft:0});
const at='2026-12-03T07:20:00Z';
const txn=(status,total,extra={})=>({id:'',kind:'ACQUISITION',refNo:'',createdAt:at,status,total,currency:'VND',paidAmount:0,direction:'OUT',title:'Đồng hồ mẫu',...extra});
const customerData=[
 ['Nguyễn Minh An','0900000101','minhan@example.invalid','Quận 3, TP. Hồ Chí Minh',[txn('OPEN',4500000),txn('OPEN',8500000),txn('COMPLETED',12000000)]],
 ['Trần Khánh Linh','0900000102',null,'Phường Bến Thành, TP. Hồ Chí Minh',[txn('COMPLETED',8800000),txn('COMPLETED',3200000)]],
 ['Công ty Thương mại Đồng hồ Mẫu','0900000103','lienhe@example.invalid','Tầng 5, Tòa nhà Mẫu, đường Nguyễn Văn Trỗi, TP. Hồ Chí Minh',[txn('OPEN',24500000),txn('COMPLETED',18000000)]],
 ['Lê Thanh Bình','0900000104',null,null,[]],
 ['Phạm Hoàng Nam','0900000105',null,'Hà Nội',[txn('CANCELLED',6800000)]],
 ['Đỗ Ngọc Mai','0900000106','ngocmai@example.invalid','Đà Nẵng',[txn('OPEN',7500000),txn('OPEN',9500000),txn('OPEN',13000000)]],
 ['Bùi Anh Tuấn','0900000107',null,null,[txn('COMPLETED',16500000)]],
 ['Vũ Hà My','0900000108',null,'Bình Thạnh, TP. Hồ Chí Minh',[txn('OPEN',5200000)]],
];
const vendorData=[
 ['Xưởng Đồng hồ Mẫu','0900000201','xuong@example.invalid','TP. Hồ Chí Minh','BOTH',[txn('POSTED',4000000,{paidAmount:1500000}),txn('DONE',800000,{kind:'TECHNICAL_ISSUE',title:'Vệ sinh và sửa khóa'})]],
 ['Nhà cung cấp Minh Phát','0900000202',null,'Hà Nội','SUPPLIER',[txn('POSTED',18000000,{paidAmount:18000000}),txn('POSTED',3200000,{paidAmount:3200000})]],
 ['Dịch vụ Kỹ thuật Mẫu','0900000203','kythuat@example.invalid','Quận 5, TP. Hồ Chí Minh','SERVICE',[txn('DONE',null,{kind:'TECHNICAL_ISSUE',title:'Chi phí chưa xác nhận'})]],
 ['Đối tác Linh kiện Mẫu','0900000204',null,'Đà Nẵng','SUPPLIER',[txn('POSTED',2500000,{paidAmount:800000})]],
 ['Đối tác Ký gửi Mẫu','0900000205',null,'TP. Hồ Chí Minh','PRIVATE_SELLER',[txn('SOLD',9500000,{kind:'CONSIGNMENT',direction:'IN',title:'Gửi đối tác · Chờ quyết toán'})]],
 ['Kho Đồng hồ Mẫu','0900000206',null,null,'SUPPLIER',[]],
 ['Nhà cung cấp Quốc tế Mẫu','0900000207','trade@example.invalid','Singapore','SUPPLIER',[txn('POSTED',null,{currency:'MIXED'})]],
 ['Nhà cung cấp Tạm ngưng','0900000208',null,'Hà Nội','SUPPLIER',[txn('CANCELLED',4000000)]],
 ['Nhà cung cấp Bản nháp','0900000209',null,null,'SUPPLIER',[txn('DRAFT',1000000)]],
];
const make=(data,kind)=>data.map((row,i)=>{
 const customer=kind==='customers',txns=row[customer?4:5].map((t,n)=>({...t,id:`${kind}-${i+1}-${n+1}`,refNo:`${customer?'OD':'GD'}-M${String(i+1).padStart(2,'0')}-${n+1}`,settled:customer?t.status==='COMPLETED':t.total>0&&t.paidAmount>=t.total,cancelled:t.status==='CANCELLED',remainingAmount:t.total==null||t.status==='DRAFT'?null:Math.max(0,t.total-t.paidAmount),paymentCount:t.paidAmount?1:0,lastPaymentAt:t.paidAmount?at:null,href:customer?`/admin/orders/demo-${i+1}`:`/admin/acquisitions?focus=demo-${i+1}`}));
 return {id:`${customer?'c':'v'}${i+1}`,name:row[0],phone:row[1],email:row[2],address:row[3],updatedAt:at,createdAt:at,...(customer?{ward:null,district:null,city:null}:{role:row[4],isActive:i!==7,isAuthorized:false,bankName:'Ngân hàng mẫu',bankAcc:'0000000000'}),txns};
});
const records={customers:make(customerData,'customers'),vendors:make(vendorData,'vendors')};
const matches=(t,view)=>view==='open'||view==='unpaid'?!t.cancelled&&!t.settled:view==='completed'||view==='paid'?!t.cancelled&&t.settled:true;
function summarize(txns){const s=summary();for(const t of txns){if(t.cancelled){s.cancelled++;continue;}if(t.settled)s.completed++;else s.open++;if(t.status==='DRAFT'){s.draft++;continue;}if(t.currency==='MIXED'){s.review++;continue;}if(t.total===null){s.unpriced++;continue;}if(t.total>0&&!t.settled){s.pending++;if(t.paidAmount>0)s.partial++;}}return s;}
function project(record,view,limited){const {txns,...base}=record;delete base.bankAcc;delete base.bankName;if(limited)return base;const selected=txns.filter(t=>matches(t,view)),currencies=[...new Set(selected.map(t=>t.currency))],unknown=selected.some(t=>t.total===null||t.currency==='MIXED');return {...base,orderCount:selected.length,totalOrderValue:unknown||currencies.length>1?null:selected.reduce((n,t)=>n+t.total,0),orderCurrency:currencies.length>1||currencies[0]==='MIXED'?null:currencies[0]||'VND',transactionSummary:summarize(selected),transactionCounts:{acquisitions:selected.filter(t=>t.kind==='ACQUISITION').length,technicalIssues:selected.filter(t=>t.kind==='TECHNICAL_ISSUE').length,consignments:selected.filter(t=>t.kind==='CONSIGNMENT').length,services:selected.filter(t=>t.kind==='SERVICE').length}};}
async function createPreviewServer(){
 const entry=`import Review from './scripts/fixtures/StatusRolloutReview';import React from 'react';import{createRoot}from'react-dom/client';import Workspace from './src/domains/contacts/client/DirectoryWorkspace';import Contacts from './src/domains/contacts/client/ContactDirectory';import Detail from './src/domains/contacts/client/CustomerDetail';const data=JSON.parse(document.getElementById('preview-data').textContent);createRoot(document.getElementById('root')).render(<><div className="border-b border-slate-100 px-6 py-2 text-xs text-slate-500"><a className="mr-4 underline" href="/admin/status-review">Mua bán & vận hành</a><a className="mr-4 underline" href="/admin/customers">Khách hàng</a><a className="mr-4 underline" href="/admin/vendors">Nhà cung cấp</a>Bản xem trước local · Dữ liệu mẫu <a className="ml-4 underline" href={data.limited?'?access=full':'?access=limited'}>{data.limited?'Xem đủ thống kê':'Thử quyền chỉ xem liên hệ'}</a></div>{data.review?<Review/>:data.detail?<Detail customer={data.record} kind={data.kind} canUpdate canReadOrders={!data.limited}/>:<Workspace entries={[{href:'/admin/customers',label:'Khách hàng'},{href:'/admin/vendors',label:'Nhà cung cấp'}]} selected={'/admin/'+data.kind}><Contacts kind={data.kind} canCreate canUpdate canReadTransactions={!data.limited}/></Workspace>}</>);`;
 const bundle=await esbuild.build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,format:'iife',write:false,jsx:'automatic',plugins:[{name:'local-ports',setup(build){
  build.onResolve({filter:/^next\/navigation$|AppToastProvider$|AppDialogProvider$|^@\/domains\/task\/actions\/task\.actions$/},args=>({path:args.path,namespace:'ports'}));
  build.onLoad({filter:/.*/,namespace:'ports'},args=>({loader:'tsx',resolveDir:root,contents:args.path==='@/domains/task/actions/task.actions'?`export async function getOperationProjectionDeliveriesAction(){throw Error('Server action unavailable in contact preview');}`:args.path==='next/navigation'?`export const useRouter=()=>({push(path){location.href=path},refresh(){location.reload()}});`:args.path.endsWith('AppDialogProvider')?`export const useAppDialog=()=>({confirm:async()=>true});`:`export const useNotify=()=>({success(){},error(){}});`}));
 }}]});
 const css=(await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}'),path.join(root,'scripts/fixtures/*.{ts,tsx}')],corePlugins:{preflight:true}})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css;
 const code=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text;
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://local'),kind=url.pathname.includes('/vendors')||url.searchParams.get('kind')==='vendors'?'vendors':'customers';
  const limited=url.searchParams.has('access')?url.searchParams.get('access')==='limited':/(?:^|; )previewAccess=limited/.test(req.headers.cookie||'');
  const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/contacts'&&req.method==='POST'){
   let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);const group=records[input.kind];let record=group.find(r=>r.id===input.id);if(!record){record={id:`demo-${Date.now()}`,txns:[],createdAt:new Date().toISOString()};group.push(record);}Object.assign(record,{name:input.name,phone:input.phone,email:input.email,address:input.address,updatedAt:new Date().toISOString()});return json({item:project(record,'all',limited)});
  }
  if(url.pathname==='/api/admin/contacts'){
   const q=(url.searchParams.get('q')||'').toLocaleLowerCase(),view=url.searchParams.get('view')||'all',sort=url.searchParams.get('sort')||'nameAsc',page=Math.max(1,Number(url.searchParams.get('page')||1));
   const all=records[kind].filter(r=>[r.name,r.phone,r.email].some(v=>(v||'').toLocaleLowerCase().includes(q)));
   const items=all.map(r=>project(r,view,limited)).filter(r=>view==='all'||(r.orderCount||0)>0).sort((a,b)=>sort==='nameAsc'?a.name.localeCompare(b.name,'vi'):(sort==='ordersAsc'?1:-1)*((a.orderCount||0)-(b.orderCount||0))||a.name.localeCompare(b.name,'vi'));
   const states=kind==='customers'?['open','completed']:['unpaid','paid'];const viewCounts={all:all.length};for(const state of states)viewCounts[state]=all.filter(r=>r.txns.some(t=>matches(t,state))).length;
   return json({items:items.slice((page-1)*30,page*30),total:items.length,page,pageSize:30,...(!limited?{viewCounts}:{})});
  }
  const history=url.pathname.match(/^\/api\/admin\/contacts\/(customers|vendors)\/([^/]+)\/orders$/);
  if(history){if(limited)return json({error:'Không có quyền xem giao dịch.'},403);const record=records[history[1]].find(r=>r.id===history[2]);if(!record)return json({error:'Không có liên hệ mẫu.'},404);
   const view=url.searchParams.get('view')||'all',page=Math.max(1,Number(url.searchParams.get('page')||1)),pageSize=url.searchParams.get('mode')==='detail'?25:10;
   let rows=record.txns.filter(t=>matches(t,view));if(history[1]==='customers')return json({total:rows.length,totalValue:rows.reduce((n,t)=>n+(t.total||0),0),completed:rows.filter(t=>t.settled).length,cancelled:rows.filter(t=>t.cancelled).length,page,pageSize,items:rows.slice((page-1)*pageSize,page*pageSize).map(t=>({...t,total:t.total,itemCount:1,items:[{id:t.id,title:'Đồng hồ mẫu · chỉ dùng xem trước',quantity:1,unitPrice:t.total,subtotal:t.total}]}))});
   const source=url.searchParams.get('source'),direction=url.searchParams.get('direction'),q=(url.searchParams.get('q')||'').toLowerCase();rows=rows.filter(t=>(!source||source==='all'||t.kind===source)&&(!direction||direction==='all'||t.direction===direction)&&(!q||(t.title+' '+t.refNo).toLowerCase().includes(q)));
   return json({items:rows.slice((page-1)*pageSize,page*pageSize),total:rows.length,page,pageSize,allowedSources:['ACQUISITION','TECHNICAL_ISSUE','SERVICE','CONSIGNMENT'],transactionCounts:project({...record,txns:rows},'all',false).transactionCounts,totalsByCurrency:[{currency:'VND',value:rows.some(t=>t.total===null||t.currency==='MIXED')?null:rows.reduce((n,t)=>n+t.total,0)}],directionSummaries:[]});
  }
  if(url.pathname.startsWith('/api/'))return json({error:'Chỉ có dữ liệu mẫu cho danh bạ.'},404);
  if(!['/admin/customers','/admin/vendors','/admin/status-review'].some(p=>url.pathname.startsWith(p))){res.writeHead(302,{location:'/admin/customers'});return res.end();}
  res.setHeader('set-cookie',`previewAccess=${limited?'limited':'full'}; Path=/; SameSite=Lax`);
  const detail=/^\/admin\/(customers|vendors)\/[^/]+$/.test(url.pathname),record=records[kind].find(r=>r.id===url.pathname.split('/').pop());
  const data=JSON.stringify({kind,limited,review:url.pathname==='/admin/status-review',detail:detail&&Boolean(record),record:record?{...project(record,'all',limited),bankName:'Ngân hàng mẫu',bankAcc:'0000000000'}:null}).replace(/</g,'\\u003c');
  res.setHeader('content-type','text/html;charset=utf-8');res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><script id="preview-data" type="application/json">${data}</script><div id="root"></div><script>${code}</script>`);
 });
 return server;
}
module.exports={createPreviewServer};
if(require.main===module)createPreviewServer().then(server=>server.listen(Number(process.env.PORT||4076),'0.0.0.0',()=>console.log(`Local contact preview running on port ${server.address().port}; synthetic data only.`))).catch(error=>{console.error(error);process.exitCode=1;});
