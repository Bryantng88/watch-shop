/* eslint-disable @typescript-eslint/no-require-imports -- Browser regression against production components; only data/network ports are isolated. */
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {build} = require('./lib/admin-fixture-esbuild.cjs');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const postcss = require('postcss');
const tailwind = require('tailwindcss');
const ts = require('typescript');

(async()=>{
  const root=process.cwd(),out=path.join(root,'.generated/roster-technical');
  await fs.mkdir(out,{recursive:true});
  const ports = {
    'next/navigation': `export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);const router={push:()=>{},replace:()=>{},refresh:()=>{},prefetch:()=>{}};export const useRouter=()=>router;`,
    'next/image': `import React from 'react';export default function Image({unoptimized,fill,priority,...props}){return <img {...props}/>;}`,
    '@/domains/shared/feedback/AppToastProvider': `export const useNotify=()=>({success:()=>{},error:()=>{},info:()=>{}});`,
    '@/domains/shared/ui/business/BusinessEntityPreview': `export const TechnicalIssueEditPanel=()=>null;export const DoneTechnicalIssueCostPanel=()=>null;`,
  };
  const fixture = `import React,{useState} from 'react';import{createRoot}from'react-dom/client';
    import TechnicalCaseWorkspace from './src/domains/service/client/technician/TechnicalCaseWorkspace';
    import TechnicalCaseList from './src/domains/service/ui/technical/TechnicalCaseList';
    import{technicalCaseSearch}from'./src/domains/service/shared/technical-case-search';
    import{OperationWorkspaceLayout}from'./src/domains/coordination/ui/OperationWorkspaceLayout';
    import{AdminNavigationProfileProvider}from'./src/domains/shared/ui/admin-design-contract/AdminNavigationProfile';
    import{AdminWorkspaceHeadingRow,AdminWorkspaceHeading}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading';
    import{AppDialogProvider}from'./src/domains/shared/feedback/AppDialogProvider';
    import{AdminWorkspaceNavigation}from'./src/domains/shared/ui/admin-design-contract/AdminWorkspaceNavigation';
    import UserList from './src/app/(admin)/admin/users/_client/ListUser';
    import{ADMIN_MANAGEMENT_STYLE}from'./src/domains/shared/ui/admin-design-contract/AdminManagement';
    const groups=[{key:'technical',label:'Kỹ thuật'},{key:'payment',label:'Thanh toán'},{key:'media',label:'Media'},{key:'shipping',label:'Vận chuyển'}];
    function Desktop(){const[state,setState]=useState({scope:'ALL',sort:'PRIORITY',attention:'ALL',page:1});return <OperationWorkspaceLayout groups={groups} activeGroup="technical" onGroupChange={()=>{}} stages={[{key:'ALL',label:'Tất cả',count:3},{key:'INSPECT',label:'Kiểm tra phân loại',count:1},{key:'PROCESSING',label:'Đang xử lý',count:1},{key:'DONE',label:'Đã xong',count:1}]} activeStage={state.scope} onStageChange={scope=>setState({...state,scope,page:1})}><AdminWorkspaceHeadingRow><AdminWorkspaceHeading>Xử lý lỗi kỹ thuật – Tất cả</AdminWorkspaceHeading></AdminWorkspaceHeadingRow><div className="fixtureContent"><TechnicalCaseList state={state} onStateChange={setState} doneRange="ALL" onDoneRangeChange={()=>{}} onUpdated={()=>{}} stageNavigation="external"/></div></OperationWorkspaceLayout>}
    const user={id:'active',name:'Đạt',email:'',roles:[{id:'tech',name:'TECHNICIAN'}],isActive:true,createdAt:'2026-12-20T10:00:00Z',updatedAt:'2026-12-25T10:00:00Z',collaboration:{manageGroups:false,quotaMb:1000}};
    const q=new URLSearchParams(location.search);const view=q.get('fixture');
    function App(){return <AppDialogProvider><AdminNavigationProfileProvider userId="fixture"><div className="admin-ui"><div className="previewLabel">Preview UI · dữ liệu mẫu</div>{view==='mobile'?<TechnicalCaseWorkspace initial={technicalCaseSearch({})}/>:view==='users'?<div style={ADMIN_MANAGEMENT_STYLE}><UserList items={[q.get('status')==='INACTIVE'?{...user,name:'Nhân viên',roles:[{id:'staff',name:'STAFF'}],isActive:false}:user]} roles={[]} total={1} page={1} pageSize={20} totalPages={1} rawSearchParams={Object.fromEntries(q)} canCreate={false} canUpdate canManageRoles={false} canManageCollaboration={false}/></div>:<Desktop/>}<div id="referenceNav"><AdminWorkspaceNavigation label="Đối chiếu" entries={[{href:'/reference',label:'Mục tham chiếu'}]} selected="/reference"/></div></div></AdminNavigationProfileProvider></AppDialogProvider>}
    createRoot(document.getElementById('root')).render(<App/>);`;
  const bundle=await build({stdin:{contents:fixture,loader:'tsx',resolveDir:root},bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{
    name:'fixture-ports',setup(builder){
      builder.onResolve({filter:/.*/},args=>ports[args.path]?{path:args.path,namespace:'port'}:undefined);
      builder.onLoad({filter:/.*/,namespace:'port'},args=>({contents:ports[args.path],loader:'tsx',resolveDir:root}));
      // Next replaces server actions with transport references; reproduce that boundary.
      builder.onLoad({filter:/\.[jt]sx?$/},async args=>{
        const source=await fs.readFile(args.path,'utf8');
        if(!/^\s*["']use server["']/.test(source))return;
        const tree=ts.createSourceFile(args.path,source,ts.ScriptTarget.Latest,true);
        const names=[];
        for(const statement of tree.statements){
          if(!statement.modifiers?.some(modifier=>modifier.kind===ts.SyntaxKind.ExportKeyword))continue;
          if(ts.isFunctionDeclaration(statement)&&statement.name)names.push(statement.name.text);
          if(ts.isVariableStatement(statement))for(const declaration of statement.declarationList.declarations)if(ts.isIdentifier(declaration.name))names.push(declaration.name.text);
        }
        return {loader:'js',contents:names.map(name=>`export async function ${name}(){throw Error('Unexpected fixture mutation: ${name}');}`).join('\n')};
      });
    },
  }]});
  const js=bundle.outputFiles.find(file=>file.path.endsWith('.js')).text;
  const css=await postcss([tailwind({content:[path.join(root,'src/**/*.{ts,tsx}')],theme:{extend:{}},plugins:[]})]).process(await fs.readFile('src/app/globals.css','utf8'),{from:path.join(root,'src/app/globals.css')});
  const row=(id,title,stage,total,done)=>({id,refNo:'SR-'+id,title,sku:null,imageUrl:'/watch.svg',productId:'product-'+id,issueId:'ti-'+id,total,done,stage,owners:['Kỹ thuật'],ownerDetails:[{kind:'INTERNAL',label:'Kỹ thuật'}],dueAt:null,updatedAt:'2026-12-25T10:00:00Z',cost:180000,unknownCosts:0,urgent:false,overdue:false});
  const rows=[row('one','Seiko type 2 mặt xanh','PROCESSING',3,1),row('two','Longines 7961 Quartz Black Dial','INSPECT',2,0),row('three','Seiko Olympic','DONE',1,1)];
  rows[0].owners=['Đạt'];rows[0].ownerDetails=[{id:'staff-dat',kind:'INTERNAL',label:'Đạt',avatarUrl:'/watch.svg'}];
  rows[2].owners=['Tí'];rows[2].ownerDetails=[{id:'vendor-ti',kind:'VENDOR',label:'Tí',avatarUrl:'/watch.svg'}];
  const requests=[];
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://local');
    const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
    if(url.pathname==='/app.js'){res.setHeader('Content-Type','application/javascript');return res.end(js);}
    if(url.pathname==='/api/admin/service-operation'){
      requests.push(Object.fromEntries(url.searchParams));
      if(url.searchParams.get('mode')==='technical-case'){
        const id=url.searchParams.get('serviceRequestId'),source=rows.find(row=>row.id===id)||rows[0];
        return json({items:Array.from({length:source.total},(_,i)=>({id:'item-'+i,summary:['Kiểm tra bộ máy','Thay kính','Bảo dưỡng'][i],note:'',updatedAt:'2026-12-25T10:00:00Z',executionStatus:'DONE',isConfirmed:true,actionMode:'INTERNAL',vendorId:null,vendorName:null,technicianName:'Đạt',technicalDetailCatalogId:null,expectedWorkingDays:null,expectedCompletionAt:null,actualCost:60000,estimatedCost:null,resolutionNote:'Đã kiểm tra',serviceRequest:{id:source.id,refNo:source.refNo,productTitle:source.title,sku:null,imageUrl:'/watch.svg'}})),total:source.total,page:1,pageSize:25,q:'',view:'ALL',counts:{active:2,processing:1,ready:0,inspect:1},canUpdate:false,canReadHistory:false,details:[],vendors:[],caseProgress:{total:source.total,done:source.done,canceled:0,cost:180000,unknownCosts:0}});
      }
      const scope=url.searchParams.get('scope'),query=(url.searchParams.get('q')||'').toLowerCase();
      const items=rows.filter(row=>(scope==='ALL'||row.stage===scope)&&row.title.toLowerCase().includes(query));
      return json({items,total:items.length,page:1,pageSize:25,counts:{ALL:3,INSPECT:1,PROCESSING:1,DONE:1}});
    }
    if(url.pathname==='/watch.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" rx="12" fill="#edf2f6"/><rect x="40" y="2" width="20" height="96" rx="4" fill="#56616f"/><circle cx="50" cy="50" r="27" fill="#183d4b" stroke="#a4a9a9" stroke-width="5"/><path d="M50 30v20l14 9" fill="none" stroke="#fff" stroke-width="2"/></svg>');}
    if(url.pathname.startsWith('/api/'))return json({items:[]});
    res.setHeader('Content-Type','text/html');res.end('<!doctype html><html data-admin-appearance="simple" data-admin-palette="gray"><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>'+css.css+'\nbody{margin:0;font:14px Arial;background:#fff;color:#18283c}.previewLabel{font:12px Arial;padding:10px 20px;border-bottom:1px solid #e2e8f0;color:#64748b}.fixtureContent{padding:20px}#referenceNav{position:absolute;left:-3000px;width:300px}#referenceNav>nav>div{display:flex}html{--admin-color-canvas:#fff;--admin-color-text:#18283c;--admin-color-body:#334155;--admin-color-muted:#64748b;--admin-color-divider:#e2e8f0;--admin-color-softSurface:#f6f8fb;--admin-color-controlBorder:#cbd5e1;--admin-color-link:#2563eb;--admin-color-focusRing:#60a5fa;--admin-color-rowHover:#f1f5f9}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
  try{
    browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
    const origin='http://127.0.0.1:'+server.address().port;
    for(const width of [1280,1920]){
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.goto(origin);await page.getByRole('button',{name:'Mở hồ sơ SR-one',exact:true}).waitFor();
      const menu=page.getByRole('navigation',{name:'Khu vực vận hành'});
      const font=locator=>locator.evaluate(element=>{const css=getComputedStyle(element);return [css.fontFamily,css.fontSize,css.fontWeight,css.lineHeight];});
      const technical=await font(menu.getByRole('button',{name:'Kỹ thuật',exact:true}));
      assert.deepEqual(technical,await font(menu.getByRole('button',{name:'Thanh toán',exact:true})));
      assert.deepEqual(technical,await font(page.getByRole('link',{name:'Mục tham chiếu',exact:true})),'area buttons and shared route links use the same font tokens');
      const table=page.getByRole('table',{name:'Hồ sơ kỹ thuật theo đồng hồ'}),headers=await table.locator('thead th').all();
      const boxes=await Promise.all(headers.map(header=>header.boundingBox()));
      assert(boxes[1].width<width*.45,'identity column no longer consumes all excess desktop width');
      assert(boxes[2].width>=180,'progress column has room before the owner column');
      const metric=await table.locator('tbody tr').first().locator('td[data-label="Tiến độ"] [class*=progressSummary]').boundingBox();
      assert(boxes[3].x-(metric.x+metric.width)>=16,'compact progress and owner remain separated');
      for(const name of ['Đạt','Tí']){const avatar=table.locator('td[data-label="Người xử lý / NCC"]').getByLabel(name,{exact:true}).locator('img');await avatar.waitFor();assert.equal(await avatar.getAttribute('src'),'/watch.svg','assigned identity passes its actual avatar');}
      await page.screenshot({path:path.join(out,'desktop-'+width+'.png'),fullPage:true});
      assert.deepEqual(errors,[]);await page.close();
    }
    for(const width of [360,390,760]){
      const page=await browser.newPage({viewport:{width,height:900},isMobile:true,hasTouch:true}),errors=[];page.on('pageerror',error=>{errors.push(error.message);console.error('phone error',error.message);});
      await page.goto(origin+'/?fixture=mobile');const first=page.getByRole('button',{name:'Mở hồ sơ SR-one',exact:true});await first.waitFor();
      assert.equal(await page.getByRole('table').locator('tbody tr').count(),3,'phone uses one row per SR, not six TI rows');
      assert.equal(await first.getByText('SR-one · 3 TI',{exact:true}).isVisible(),false,'reference remains in details rather than repeating on compact phone row');
      const firstRow=page.locator('tbody tr').first();
      assert((await firstRow.boundingBox()).height<=140,'mobile case stays a compact row, not a stacked desktop card');
      assert.equal(await firstRow.getByRole('progressbar').count(),1,'only one visible progress metric');
      assert.equal(await firstRow.locator('td[data-label="Chi phí"]').isVisible(),false,'cost stays in detail on phones');
      assert.equal(await firstRow.locator('td[data-label="Người xử lý / NCC"]').isVisible(),false,'no repeated field label');
      assert(await first.getByLabel('Đạt',{exact:true}).isVisible(),'owner is visible inside compact row');
      for(const label of ['Đang xử lý','Kiểm tra phân loại','Đã xong'])assert.equal(await first.getByText(label,{exact:true}).isVisible(),false,'phone row omits repeated stage text');
      const metricBox=await first.getByRole('progressbar').boundingBox(),ownerBox=await first.getByLabel('Đạt',{exact:true}).boundingBox();assert(Math.abs(metricBox.y+metricBox.height/2-ownerBox.y-ownerBox.height/2)<3,'owner and progress share one compact band');
      assert.equal(await firstRow.locator('td[data-label="Thao tác"]').isVisible(),false,'phone opens details from its compact identity, without a redundant menu field');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');
      if(width===390)await page.screenshot({path:path.join(out,'mobile-list.png'),fullPage:true});
      await first.click();const dialog=page.getByRole('dialog');await dialog.getByText('1. Kiểm tra bộ máy',{exact:true}).waitFor();
      assert(await dialog.getByText('2. Thay kính',{exact:true}).isVisible());assert(await dialog.getByText('3. Bảo dưỡng',{exact:true}).isVisible());
      assert.equal(requests.at(-1).serviceRequestId,'one','the grouped row opens the same SR detail endpoint as desktop');
      if(width===390)await page.screenshot({path:path.join(out,'mobile-case.png'),fullPage:true});
      await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
      await page.getByRole('button',{name:'Bộ lọc và thao tác',exact:true}).click();
      await page.getByRole('combobox',{name:'Tình trạng hồ sơ kỹ thuật',exact:true}).selectOption('PROCESSING');
      await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length===1);
      assert.equal(requests.at(-1).scope,'PROCESSING');
      await page.getByRole('button',{name:'Mở tìm kiếm',exact:true}).click();
      await page.getByRole('textbox',{name:'Tìm hồ sơ kỹ thuật',exact:true}).fill('Seiko');
      const searched=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==='/api/admin/service-operation'&&url.searchParams.get('mode')==='technical-cases'&&url.searchParams.get('q')==='Seiko';});
      await page.getByRole('button',{name:'Tìm hồ sơ',exact:true}).click();await searched;
      assert.equal(requests.at(-1).q,'Seiko');assert.equal(requests.at(-1).page,'1');
      assert.deepEqual(errors,[]);await page.close();
    }
    {
      const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      for(const failure of ['html','network','unauthorized']){
        let attempts=0;
        await phone.route('**/api/admin/service-operation?mode=technical-cases*',async route=>{
          if(++attempts>1)return route.continue();
          if(failure==='network')return route.abort('failed');
          return route.fulfill({status:failure==='unauthorized'?401:200,contentType:failure==='html'?'text/html':'application/json',body:failure==='html'?'<html>Session gateway</html>':JSON.stringify({message:'Unauthorized'})});
        });
        await phone.goto(origin+'/?fixture=mobile');
        const alert=phone.getByRole('alert');await alert.waitFor();
        assert((await alert.innerText()).includes(failure==='unauthorized'?'Phiên đăng nhập đã hết hạn':'Chưa tải được hồ sơ kỹ thuật'));
        assert(!/expected pattern|unexpected|Unauthorized|SyntaxError/.test(await alert.innerText()),'no browser/gateway diagnostics');
        assert.equal(attempts,1,'no silent retry loop across network/auth failures');
        await alert.getByRole('button',{name:'Thử lại',exact:true}).click();
        await phone.getByRole('button',{name:'Mở hồ sơ SR-one',exact:true}).waitFor();
        assert.equal(attempts,2,'explicit retry recovers the list');
        assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await phone.unroute('**/api/admin/service-operation?mode=technical-cases*');
      }
      await phone.close();
    }
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    await page.goto(origin+'/?fixture=users&q='+encodeURIComponent('Nhân viên')+'&status=INACTIVE');
    const status=page.getByRole('combobox',{name:'Trạng thái người dùng'});await status.waitFor();assert.equal(await status.inputValue(),'INACTIVE');
    assert((await page.getByRole('link',{name:'Xóa tìm',exact:true}).getAttribute('href')).includes('status=INACTIVE'));
    assert((await page.getByRole('searchbox',{name:'Tìm người dùng',exact:true}).boundingBox()).width>=240,'directory status does not squeeze search');
    await page.getByRole('search').evaluate(form=>form.addEventListener('submit',event=>{event.preventDefault();window.directorySubmission=Object.fromEntries(new FormData(form));}));
    await status.selectOption('ALL');
    assert.deepEqual(await page.evaluate(()=>window.directorySubmission),{q:'Nhân viên',status:'ALL'},'status changes submit the query and reset pagination');
    await page.screenshot({path:path.join(out,'directory.png'),fullPage:true});await page.close();
    console.log('PASS shared navigation typography, balanced desktop columns at 1280/1920, grouped SR rows/detail/filter/search on 360/390/760 phones, and directory search/status controls');
  }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
