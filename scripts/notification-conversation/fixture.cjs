/* eslint-disable @typescript-eslint/no-require-imports -- Isolated real-component browser fixture. */
/* Local owner-only preview; synthetic chat data, actual PR262 UI components. */
const {build}=require('../lib/admin-fixture-esbuild.cjs'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{randomUUID}=require('node:crypto');
async function createFixture(){
 const root=path.resolve(__dirname,'../..');
 const built=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import React from'react';import{createRoot}from'react-dom/client';import{WorkChatLayout}from'./src/domains/internal-chat/ui/WorkChatLayout';import{MobileBusinessProvider}from'./src/domains/shared/ui/navigation/MobileBusinessNavigation';import{sharedChatStore}from'./src/domains/internal-chat/ui/chat-store';import{ADMIN_DARK_COLORS}from'./src/domains/shared/ui/admin-design-contract/admin-ui.foundation';if(new URLSearchParams(location.search).get('theme')==='dark')for(const[k,v]of Object.entries(ADMIN_DARK_COLORS))document.documentElement.style.setProperty('--admin-color-'+k,v);window.chatStore=sharedChatStore('owner');createRoot(document.getElementById('root')).render(<MobileBusinessProvider permissions={[]} admin><WorkChatLayout userId="owner" canViewWork={false}><p/></WorkChatLayout></MobileBusinessProvider>);`},bundle:true,write:false,format:'iife',jsx:'automatic',plugins:[{name:'preview-next',setup(b){b.onResolve({filter:/^next\/(navigation|image)$/},a=>({path:a.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'tsx',resolveDir:root,contents:a.path.endsWith('navigation')?'const params=new URLSearchParams(location.search);export const useSearchParams=()=>params;':`import React from'react';export default function Image({unoptimized,...props}){return <img {...props}/>} `}));}}]});
 const owner={id:'owner',name:'Long',active:true,avatarUrl:null},peer={id:'peer',name:'Đạt',position:'Kỹ thuật',active:true,avatarUrl:null,lastActiveAt:new Date(Date.now()-3*60000).toISOString()},vi={id:'vi',name:'Vi',position:'Media',active:true,avatarUrl:null},an={id:'an',name:'An',active:true,avatarUrl:null},people=[owner,peer,vi,an];
 const stamp=minutes=>new Date(Date.now()-minutes*60000).toISOString();
 const watch={type:'WATCH',id:'watch-preview',title:'Garmin MARQ Adventurer · 46 mm',imageUrl:'/temp_watch.jpg',href:'/admin/watches/watch-preview',available:true},order={type:'ORDER',id:'order-preview',title:'OD-211226-000012',href:'/admin/orders/order-preview',available:true};
 const make=(id,sender,body,minutes,references=[])=>({id,requestId:id,sequence:id.slice(1),sender,body,createdAt:stamp(minutes),references,attachments:[],mentionedUserIds:[],replyTo:null,recipientSnapshotKnown:true});
 const samples=[make('m1',owner,'Đúng chiếc Garmin này nhé.',27,[watch]),make('m2',peer,'Dạ, đúng mẫu này anh.',26),make('m3',owner,'Đơn hàng kèm theo nhé.',25,[order]),make('m4',peer,'Em đã cập nhật rồi ạ.',24),make('m5',owner,'Ok, cảm ơn em.',1)];
 const rooms=[{id:'direct',kind:'DIRECT',name:'Đạt',other:peer,memberIds:['owner','peer']},{id:'group',kind:'COMMON',name:'Quản trị Vintic',other:null,memberIds:people.map(p=>p.id)},{id:'vault',kind:'DIRECT',isVault:true,name:'Kho riêng',other:owner,memberIds:['owner']}];
 const messages=new Map(rooms.map(room=>[room.id,samples.map(m=>({...m,conversationId:room.id}))]));
 const state=new Map(rooms.map(room=>[room.id,'5']));
 const bootstrap=()=>({userId:'owner',people,canCreateGroup:true,managedGroups:[{...rooms[1],version:1}],conversations:rooms.map(room=>({...room,accessRevision:room.id+':1',version:1,latestSequence:messages.get(room.id).at(-1)?.sequence||'0',lastReadSequence:state.get(room.id)||'0',muted:false,unreadCount:0,lastMessage:{senderId:'owner',senderName:'Long',body:messages.get(room.id).at(-1)?.body||'',createdAt:messages.get(room.id).at(-1)?.createdAt||stamp(1)}}))});
 const controls={failLoad:false,failRead:false,userId:'owner',readCalls:[],chatCalls:[],loadCalls:[]};
 const notices=[
  {id:"n1",type:"WORK_ASSIGNED",title:"Bạn được giao công việc mới",message:"Kiểm tra hồ sơ kỹ thuật và cập nhật kết quả trước 17:00.",group:"Công việc",actor:"Long",destination:"/admin/personal-work?item=sample-work",priority:"NORMAL",isRead:false,createdAt:stamp(1500)},
  {id:"n2",type:"TECHNICAL_OVERDUE",title:"Phiếu kỹ thuật đã quá hạn",message:"SR-211226-000003 · Cần kiểm tra lại lịch hẹn và cập nhật tiến độ xử lý.",group:"Kỹ thuật",actor:"Hệ thống",destination:"/admin/services/sample/technical",priority:"HIGH",isRead:false,createdAt:stamp(1450)},
  {id:"n3",type:"order.created",title:"Đơn hàng mới đã được tạo",message:"OD-211226-000012 · Đã ghi nhận đơn hàng. Xem chi tiết để kiểm tra và xử lý.",group:"Đơn hàng",actor:"An",destination:"/admin/orders/sample",priority:"NORMAL",isRead:false,createdAt:stamp(30)},
  {id:"n4",type:"technical_issue.completed",title:"Kỹ thuật đã báo hoàn tất",message:"SR-211226-000008 · Đạt đã cập nhật kết quả kiểm tra. Cần nghiệm thu trước khi bàn giao.",group:"Kỹ thuật",actor:"Đạt",destination:"/admin/services/sample/technical",priority:"HIGH",isRead:false,createdAt:stamp(12)},
  {id:"n5",type:"watch.image.submitted",title:"Ảnh đồng hồ đang chờ duyệt",message:"Garmin MARQ Adventurer · Vi vừa gửi bộ ảnh mới. Xem và duyệt để tiếp tục đăng bán.",group:"Media",actor:"Vi",imageUrl:"/temp_watch.jpg",destination:"/admin/ben/media",priority:"NORMAL",isRead:false,createdAt:stamp(2)},
 ].map(n=>({...n,updatedAt:n.createdAt,unavailableReason:null}));
 const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const json=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  if(u.pathname==='/app.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(built.outputFiles.find(f=>f.path.endsWith('.js')).text);}
  if(['/temp_watch.jpg','/ben/avatar.jpg'].includes(u.pathname)){res.setHeader('Content-Type','image/jpeg');return res.end(await fs.readFile(path.join(root,'public',u.pathname)));}
  if(u.pathname.startsWith('/api/admin/notifications')){
   if(req.method==='POST'){if(controls.failRead)return json({message:'Chưa lưu được trạng thái đọc.'},503);let raw="";for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw||"{}");controls.readCalls.push(input.id);const row=notices.find(n=>n.id===input.id);if(!row)return json({message:"Không tìm thấy thông báo"},404);row.isRead=input.isRead!==false;return json({ok:true,userId:"owner",unreadCount:notices.filter(n=>!n.isRead).length});}
   if(controls.failLoad)return json({message:"Chưa tải được thông báo."},503);
   controls.loadCalls.push(u.search);
   if(u.pathname!=="/api/admin/notifications")return json(notices.find(n=>n.id===u.pathname.split("/").at(-1))||{},200);
   if(u.searchParams.get("summary")==="1")return json({userId:"owner",unreadCount:notices.filter(n=>!n.isRead).length});
   const groups={work:"Công việc",technical:"Kỹ thuật",orders:"Đơn hàng",media:"Media",stock:"Kho hàng",payments:"Thanh toán"};
   let selected=notices.filter(n=>!u.searchParams.get("group")||n.group===groups[u.searchParams.get("group")]);const view=u.searchParams.get("view");if(view==="unread")selected=selected.filter(n=>!n.isRead);if(view==="read")selected=selected.filter(n=>n.isRead);const q=u.searchParams.get("q")?.toLocaleLowerCase();if(q)selected=selected.filter(n=>(n.title+" "+n.message).toLocaleLowerCase().includes(q));
   return json({userId:controls.userId,items:[...selected].reverse().slice(0,Number(u.searchParams.get("take")||20)),nextCursor:null,unreadCount:notices.filter(n=>!n.isRead).length});
  }
  if(u.pathname.startsWith('/api/')){
   controls.chatCalls.push(u.search);
   const id=u.searchParams.get('conversationId')||'direct';
   if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw||'{}'),roomId=input.conversationId||input.input?.conversationId||id;
    if(input.action==='read'){const seq=messages.get(roomId)?.find(m=>m.id===input.messageId)?.sequence||'5';state.set(roomId,seq);return json({sequence:seq});}
    if(input.action==='send'){const payload=input.input||input,rows=messages.get(payload.conversationId)||messages.get('direct');const message={...make('m'+String(Number(rows.at(-1)?.sequence||0)+1),owner,payload.body||'',0,(payload.references||[]).map(ref=>ref.type==='WATCH'?watch:order)),id:randomUUID(),requestId:payload.requestId,conversationId:payload.conversationId};message.sequence=String(Number(rows.at(-1)?.sequence||0)+1);rows.push(message);return json(message);}
    return json({ok:true});
   }
   if(u.searchParams.has('receipts')){const row=messages.get(id)?.find(m=>m.id===u.searchParams.get('receipts'));const seen=Number(row?.sequence||0)<=5;return json((id==='vault'?[]:id==='group'?[peer,vi,an]:[peer]).map(person=>({person,seen,readAt:seen?stamp(.5):null})));}
   if(u.searchParams.has('referenceDetail')){const ref=u.searchParams.get('referenceDetail')==='WATCH'?watch:order;return json({reference:ref,facts:[{label:'SKU',value:'GAR-MARQ-001'},{label:'Tình trạng',value:'Sẵn sàng'}],items:[],...(ref.type==='WATCH'?{imageUrl:'/temp_watch.jpg',images:[{url:'/temp_watch.jpg',label:watch.title}]}:{})});}
   if(u.searchParams.has('referenceType'))return json(u.searchParams.get('referenceType')==='WATCH'?watch:order);
   if(u.searchParams.has('referenceSearch'))return json([{...watch,code:'GAR-MARQ-001'}]);
   if(u.searchParams.has('group'))return json({...rooms[1],version:1,members:people.map(p=>({userId:p.id,historyPolicy:'FULL',joinedAt:stamp(100),source:'DIRECT'}))});
   if(u.searchParams.has('conversationId'))return json({items:messages.get(id)||[],hasOlder:false,hasNewer:false,readStates:[{userId:'peer',sequence:'5',readAt:stamp(.5)}],recipientIds:people.map(p=>p.id),typing:[]});
   return json(bootstrap());
  }
  res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Preview hội thoại Thông báo</title><style>body{margin:0;background:var(--admin-color-canvas,#fff);color:var(--admin-color-text,#18283c);font:14px Arial}*{box-sizing:border-box}.previewBar{height:28px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 12px;font:11px Arial;border-bottom:1px solid var(--admin-color-divider,#dce4ee);color:var(--admin-color-muted,#64748b)}.previewBar a{color:inherit;margin-left:12px}main{height:calc(100dvh - 28px);overflow:hidden;max-width:1240px;margin:auto}#root{height:100%}@media(min-width:761px){main{padding:16px 24px 0}}</style><div class="previewBar"><span>Thông báo · Preview dữ liệu mẫu</span><span><a href="/?chat=system-notifications&theme=simple">Sáng</a><a href="/?chat=system-notifications&theme=dark">Tối</a></span></div><main><div id="root"></div></main><script src="/app.js"></script>');
 }catch{res.writeHead(500);res.end('Preview unavailable');}});
 return {server,notices,controls};
}
module.exports={createFixture};
