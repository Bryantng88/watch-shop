/* eslint-disable @typescript-eslint/no-require-imports -- Real components with isolated synthetic HTTP ports. */
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const esbuild=require('../lib/admin-fixture-esbuild.cjs');
const root=path.resolve(__dirname,'../..');

async function buildFixture(){
 const entry=`import React,{useState,useSyncExternalStore} from 'react';import{createRoot}from'react-dom/client';
 import{usePathname,useSearchParams,useRouter}from'next/navigation';
 import{AdminTopNavigation}from'./src/app/(admin)/admin/_client/AdmidSideBar';
 import AdminTopbar from'./src/app/(admin)/admin/_client/AdminTopBar';
 import{AdminShellHeadingProvider}from'./src/domains/shared/ui/admin-design-contract/AdminShellHeading';
 import{AdminNavigationHistoryProvider}from'./src/domains/shared/ui/navigation/AdminNavigationHistory';
 import{OperationsNavigationProvider}from'./src/domains/shared/ui/navigation/OperationsNavigationProvider';
 import{OPERATIONS_ENTRIES,OPERATIONS_ROOT,UNPAID_AREAS,operationAreaForMode,operationsStageLinks,unpaidAreaHref}from'./src/domains/shared/ui/navigation/operations-navigation';
 import UnpaidCasesWorkspace from'./src/domains/payment/ui/UnpaidCasesWorkspace';
 import PaymentWorkspace from'./src/domains/payment/ui/PaymentWorkspace';
 import TradingWorkspace from'./src/domains/trading/client/TradingWorkspace';
 import{OperationWorkspaceLayout}from'./src/domains/coordination/ui/OperationWorkspaceLayout';
 import{AdminDataTable}from'./src/domains/shared/ui/admin-design-contract/AdminDataTable';
 import{AdminListThumbnail}from'./src/domains/shared/ui/admin-design-contract/AdminListThumbnail';
 import{AdminWorkspaceHeading}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading';
 import{AdminButton}from'./src/domains/shared/ui/admin-design-contract/AdminButton';
 import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';
 import{PERMISSIONS as P}from'./src/constants/permissions';
 import{tradingEntries}from'./src/domains/trading/shared/trading-navigation';
 function theme(value){document.documentElement.dataset.adminAppearance=value;for(const[key,color]of Object.entries(ADMIN_DARK_COLORS)){if(value==='dark')document.documentElement.style.setProperty('--admin-color-'+key,color);else document.documentElement.style.removeProperty('--admin-color-'+key);}}window.setPreviewTheme=theme;theme(new URLSearchParams(location.search).get('theme')||'simple');
 const role=new URLSearchParams(location.search).get('role');const actor=role==='order'?{permissions:[P.ORDER_VIEW,P.ORDER_PAYMENT_VIEW]}:role==='task'?{permissions:[P.TASK_VIEW]}:role==='service'?{permissions:[P.TASK_VIEW,P.SERVICE_PAYMENT_VIEW]}:{roles:['ADMIN'],permissions:Object.values(P)};
 const sample=[{id:'sample',title:'Seiko octagon demi',refNo:'SR-250926-000002',imageUrl:'/fixture/watch.jpg'}];
 function ModuleTable(){return <AdminDataTable label="Hồ sơ mẫu" items={sample} rowKey={x=>x.id} mobile="stack" columns={[{key:'watch',primary:true,label:'Đồng hồ / Hồ sơ',cell:item=><div className="flex items-center gap-3"><AdminListThumbnail src={item.imageUrl} label={item.title}/><span><b className="block text-sm">{item.title}</b><small className="block text-xs text-slate-500">{item.refNo}</small></span></div>}]} />;}
 function App(){const pathname=usePathname(),params=useSearchParams(),router=useRouter();const[version,setVersion]=useState(0);const area=params.get('area')||'technical';const view=params.get('view')||'technical-issue-flow';const current=operationAreaForMode(view)||'technical';const paymentId=params.get('flowQuery');
  let content;
  if(pathname==='/admin/coordination/unpaid'||pathname==='/preview-unified')content=<UnpaidCasesWorkspace key={area} area={area in UNPAID_AREAS?area:'technical'}/>;
  else if(['/admin/orders','/admin/acquisitions','/admin/consignments'].includes(pathname))content=<TradingWorkspace entries={tradingEntries(actor)} selected={pathname}><AdminWorkspaceHeading>{OPERATIONS_ENTRIES.find(x=>x.href===pathname)?.label}</AdminWorkspaceHeading><ModuleTable/></TradingWorkspace>;
  else if(view==='payment-collection-flow'&&paymentId){const payment=window.__seed.find(item=>item.id===paymentId);content=payment?<PaymentWorkspace key={paymentId+':'+version} open owner={{type:payment.area==='order'?'ORDER':payment.area==='acquisition'?'ACQUISITION':'SERVICE',id:payment.caseId,code:payment.refNo,title:payment.label,totalAmount:Number(payment.amount),remainingAmount:Number(payment.amount),direction:payment.direction,listEndpoint:'/fixture/payment?id='+paymentId,disableCreate:true}} onClose={()=>router.push(unpaidAreaHref(payment.area))} onCreatePayment={()=>{}} onCompletePayment={async input=>{await fetch('/fixture/settle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});setVersion(x=>x+1);router.push(unpaidAreaHref(payment.area));}} onUpdated={()=>setVersion(x=>x+1)}/>:<p>Không có khoản mẫu.</p>;}
  else{const groupKeys=['technical-issue-flow','payment-collection-flow','media-production-flow','shipment-operation-flow'];const groups=groupKeys.map(key=>({key,label:OPERATIONS_ENTRIES.find(x=>x.key===operationAreaForMode(key)).label}));const stages=current==='technical'?[{key:'ALL',label:'Tất cả'},{key:'INSPECT',label:'Kiểm tra phân loại'},{key:'PROCESSING',label:'Đang xử lý'},{key:'DONE',label:'Đã xong'}]:[{key:'ALL',label:'Tất cả'}];content=<OperationWorkspaceLayout enabled={!params.has('standalone')} groups={groups} activeGroup={view} onGroupChange={key=>router.push(OPERATIONS_ROOT+'?view='+key)} stages={stages} activeStage={params.get('tiCaseScope')||'ALL'} onStageChange={stage=>router.push(OPERATIONS_ROOT+'?view='+view+'&tiCaseScope='+stage)}><AdminWorkspaceHeading>{OPERATIONS_ENTRIES.find(x=>x.key===current)?.label||'Vận hành'}</AdminWorkspaceHeading><ModuleTable/></OperationWorkspaceLayout>;}
  return <OperationsNavigationProvider actor={actor}><AdminNavigationHistoryProvider><div id="preview-bar"><span>Preview · Dữ liệu mẫu</span><button type="button" onClick={()=>theme('simple')}>Sáng</button><button type="button" onClick={()=>theme('dark')}>Tối</button></div><AdminTopbar title="Vận hành" navigation={<AdminTopNavigation user={{...actor,id:'preview-user'}}/>} user={{id:'preview-user',name:'Preview',roles:actor.roles||[]}}/><AdminShellHeadingProvider pathname={pathname}><main id="fixture-content">{content}</main></AdminShellHeadingProvider></AdminNavigationHistoryProvider></OperationsNavigationProvider>;
 }createRoot(document.getElementById('root')).render(<App/>);`;
 const navigation=`import React,{useSyncExternalStore} from 'react';const subscribe=fn=>{window.addEventListener('fixture-navigation',fn);window.addEventListener('popstate',fn);return()=>{window.removeEventListener('fixture-navigation',fn);window.removeEventListener('popstate',fn)}};function snapshot(){return location.href}export function navigate(url,replace=false){history[replace?'replaceState':'pushState'](null,'',url);window.dispatchEvent(new Event('fixture-navigation'))}export function usePathname(){return new URL(useSyncExternalStore(subscribe,snapshot)).pathname}export function useSearchParams(){return new URL(useSyncExternalStore(subscribe,snapshot)).searchParams}export const useRouter=()=>({push:url=>navigate(url),replace:url=>navigate(url,true),refresh:()=>window.dispatchEvent(new Event('focus')),prefetch:()=>Promise.resolve(),back:()=>history.back()});`;
 const link=`import React from'react';import{navigate}from'next/navigation';export const useLinkStatus=()=>({pending:false});export default React.forwardRef(function Link({href,prefetch,replace,onClick,children,...props},ref){return <a {...props} ref={ref} href={typeof href==='string'?href:href.pathname} onClick={event=>{onClick?.(event);if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.button)return;event.preventDefault();navigate(typeof href==='string'?href:href.pathname,replace)}}>{children}</a>});`;
 const ports={
  'next/navigation':navigation,'next/link':link,
  '@/domains/system/client/SystemHealthProvider':`export const useSystemHealth=()=>({unreadCount:0});export const SystemHealthProvider=({children})=>children;`,
  '@/domains/internal-chat/ui/chat-store':`export const useInternalChat=()=>({state:{bootstrap:null,notificationPage:null}});`,
 };
 const output=await esbuild.build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,format:'iife',jsx:'automatic',write:false,plugins:[{name:'synthetic-ports',setup(build){build.onResolve({filter:/.*/},args=>Object.hasOwn(ports,args.path)?{path:args.path,namespace:'port'}:undefined);build.onLoad({filter:/.*/,namespace:'port'},args=>({contents:ports[args.path],loader:'tsx',resolveDir:root}));}}]});
 const js=output.outputFiles.find(file=>file.path.endsWith('.js')).text;
 const css=(await require('postcss')([require('tailwindcss')({...require(path.join(root,'tailwind.config.js')),content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(await fs.readFile(path.join(root,'src/app/globals.css'),'utf8'),{from:path.join(root,'src/app/globals.css')})).css+(output.outputFiles.find(file=>file.path.endsWith('.css'))?.text||'');
 return {js,css};
}
function seed(){
 const make=(id,area,caseId,title,refNo,amount,label,direction='OUT',currency='VND',status='UNPAID')=>({id,area,caseId,title,caseRef:refNo,refNo:'TT-'+id.toUpperCase(),amount,direction,currency,status,label,counterparty:area==='technical'?'NCC Tí':null,purpose:area==='technical'?'MAINTENANCE_COST':'ORDER_REMAIN',method:'BANK_TRANSFER',imageUrl:'/fixture/watch.jpg',updatedAt:'2026-12-30T02:00:00.000Z'});
 return [make('p1','technical','sr1','Seiko octagon demi','SR-250926-000002','500000.00','Lau dầu'),make('p2','technical','sr1','Seiko octagon demi','SR-250926-000002','200000.00','Thay kính'),make('p3','technical','sr2','IWC Schaffhausen Automatic · mặt bạc · vỏ tròn','SR-191026-000001','350000.00','Sửa khóa dây'),make('p4','technical','sr3','Longines 1961 Quartz Black Dial','SR-260726-000012','100000.00','Phần chi còn lại'),make('paid','technical','sr3','Longines 1961 Quartz Black Dial','SR-260726-000012','400000.00','Đã thanh toán','OUT','VND','PAID'),make('in','technical','sr1','Seiko octagon demi','SR-250926-000002','300000.00','Phí dịch vụ khách hàng','IN'),make('usd','technical','sr2','IWC Schaffhausen Automatic · mặt bạc · vỏ tròn','SR-191026-000001','15.00','Linh kiện','OUT','USD'),make('ship1','shipment','shipment1','Seiko Olympic','GH-260726-000011','45000.00','Phí vận chuyển'),make('order1','order','order1','Omega Seamaster Professional 300M','OD-261230-000001','1200000.00','Phần còn lại','IN'),make('acq1','acquisition','acq1','Longines ultra có dây thép','PN-261229-000001','850000.00','Tiền mua đồng hồ')];
}
function grouped(payments,area){
 const map=new Map();for(const payment of payments.filter(p=>p.area===area&&p.status==='UNPAID'&&Number(p.amount)>0)){
  let item=map.get(payment.caseId);if(!item){item={id:payment.caseId,refNo:payment.caseRef,title:payment.title,imageUrl:payment.imageUrl,updatedAt:payment.updatedAt,paymentCount:0,balances:[]};map.set(item.id,item);}item.paymentCount++;
  let balance=item.balances.find(b=>b.currency===payment.currency&&b.direction===payment.direction);if(!balance){balance={currency:payment.currency,direction:payment.direction,amount:'0.00',paymentCount:0};item.balances.push(balance);}balance.amount=(Number(balance.amount)+Number(payment.amount)).toFixed(2);balance.paymentCount++;
 }return [...map.values()];
}
async function createFixture(){
 const built=await buildFixture(),photo=await fs.readFile(path.join(root,'public/temp_watch.jpg'));
 const sessions=new Map();let serial=0;
 const server=http.createServer(async(req,res)=>{
  try{const url=new URL(req.url,'http://fixture');let sid=(req.headers.cookie||'').match(/unpaid-fixture=(\d+)/)?.[1];
   if(!sid||!sessions.has(sid)){sid=String(++serial);sessions.set(sid,{payments:seed(),error:false,delay:0,requests:[]});res.setHeader('Set-Cookie','unpaid-fixture='+sid+'; Path=/; SameSite=Lax');}const state=sessions.get(sid);state.requests.push({path:url.pathname,method:req.method,query:url.search});res.setHeader('Cache-Control','no-store');
   const json=(data,status=200)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
   if(url.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(built.js);}
   if(url.pathname==='/fixture/watch.jpg'){res.setHeader('Content-Type','image/jpeg');return res.end(photo);}
   if(url.pathname==='/fixture/state')return json(state);
   if(url.pathname==='/fixture/control'){const body=await readBody(req);Object.assign(state,body);return json({ok:true});}
   if(url.pathname==='/fixture/settle'){const body=await readBody(req);const payment=state.payments.find(p=>p.id===body.paymentId);if(payment)payment.status='PAID';return json({ok:true});}
   if(url.pathname==='/fixture/payment')return json({items:state.payments.filter(p=>p.id===url.searchParams.get('id')).map(p=>({...p,amount:Number(p.amount)}))});
   if(url.pathname==='/api/admin/payments/unpaid-cases'){
    const area=url.searchParams.get('area');if(state.delay)await new Promise(resolve=>setTimeout(resolve,state.delay));if(state.error)return json({error:'Chưa tải được hồ sơ chưa thanh toán. Vui lòng thử lại.'},503);
    if(url.searchParams.get('summary')==='1')return json({allCount:grouped(state.payments,area).length});
    const page=Number(url.searchParams.get('page')||1),pageSize=20,caseId=url.searchParams.get('caseId');
    if(caseId){const items=state.payments.filter(p=>p.area===area&&p.caseId===caseId&&p.status==='UNPAID');return json({area,caseId,items:items.slice((page-1)*pageSize,page*pageSize),total:items.length,page,pageSize,totalPages:Math.max(1,Math.ceil(items.length/pageSize))});}
    const all=grouped(state.payments,area),q=(url.searchParams.get('q')||'').toLowerCase(),items=all.filter(item=>(item.title+' '+item.refNo).toLowerCase().includes(q));
    return json({area,items:items.slice((page-1)*pageSize,page*pageSize),allCount:all.length,total:items.length,page,pageSize,totalPages:Math.max(1,Math.ceil(items.length/pageSize))});
   }
   if(url.pathname.startsWith('/api/'))return json({error:'Synthetic fixture route only'},404);
   const initial=JSON.stringify(state.payments).replaceAll('<','\\u003c');
   res.setHeader('Content-Type','text/html;charset=utf-8');res.end(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vận hành · Hồ sơ chưa thanh toán</title><style>${built.css}body{margin:0;background:var(--admin-color-canvas,#fff)}#preview-bar{display:flex;align-items:center;gap:12px;min-height:32px;padding:4px 16px;font:12px system-ui;color:var(--admin-color-muted,#64748b);border-bottom:1px solid var(--admin-color-divider,#e2e8f0)}#preview-bar button{padding:2px 8px}#fixture-topnav{border-bottom:1px solid var(--admin-color-divider,#e2e8f0)}#fixture-content{max-width:1560px;margin:auto;padding:16px;min-width:0}@media(max-width:760px){#fixture-content{padding:12px}}</style><div id="root"></div><script>window.__seed=${initial};window.process={env:{}};</script><script src="/app.js"></script></html>`);
  }catch(error){res.statusCode=500;res.end(String(error.message));}
 });return{server,sessions};
}
async function readBody(req){let text='';for await(const part of req)text+=part;return JSON.parse(text||'{}');}
module.exports={buildFixture,createFixture};
