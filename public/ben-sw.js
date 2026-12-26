// Ben stays online-only: never persist conversations, authenticated HTML or APIs.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.method !== "GET" || event.request.mode !== "navigate" || new URL(event.request.url).pathname !== "/admin/ben") return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Ben · Offline</title><body style="font-family:system-ui;padding:32px"><h1>Ben đang chờ kết nối</h1><p>Kết nối mạng rồi mở lại để tiếp tục trò chuyện.</p><a href="/admin/ben">Thử lại</a></body></html>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  )));
});

function workNotificationRoute(value) {
  if (typeof value !== "string" || value.length > 1024 || /[\\\u0000-\u0020\u007f]/.test(value)) return "/admin/ben";
  if (value === "/admin/ben") return value;
  if (/^\/admin\/ben\?[^#]*$/.test(value)) {
    const params = new URL(value, self.location.origin).searchParams;
    if ([...params.keys()].some(key => !["chat","chatMessage"].includes(key)) || ["chat","chatMessage"].some(key=>params.getAll(key).length>1)) return "/admin/ben";
    const chat=params.get("chat"), message=params.get("chatMessage");
    if (!chat || !/^[\w-]{1,128}$/.test(chat) || (params.has("chatMessage") && (!message || !/^[\w-]{1,128}$/.test(message)))) return "/admin/ben";
    return "/admin/ben?chat="+encodeURIComponent(chat)+(message?"&chatMessage="+encodeURIComponent(message):"");
  }
  if (/^\/admin\/personal-work(?:\?[^#]*)?$/.test(value)) {
    const url = new URL(value, self.location.origin);
    const params = url.searchParams;
    if(params.has("chat")){
      if([...params.keys()].some(key=>!["chat","chatMessage"].includes(key))||["chat","chatMessage"].some(key=>params.getAll(key).length>1))return "/admin/ben";
      const chat=params.get("chat"),message=params.get("chatMessage");
      if(!chat||!/^[\w-]{1,128}$/.test(chat)||(params.has("chatMessage")&&(!message||!/^[\w-]{1,128}$/.test(message))))return "/admin/ben";
      return "/admin/personal-work?chat="+encodeURIComponent(chat)+(message?"&chatMessage="+encodeURIComponent(message):"");
    }
    if ([...params.keys()].some(key => !["view","item","entry"].includes(key)) || ["view","item","entry"].some(key=>params.getAll(key).length>1) || (params.has("view") && params.get("view") !== "list")) return "/admin/ben";
    const id = params.get("item");
    if (params.has("item") && (!id || !/^[\w-]{1,160}$/.test(id))) return "/admin/ben";
    const entry=params.get("entry");
    if(params.has("entry")&&(!id||!entry||!/^[\w-]{1,160}$/.test(entry)))return "/admin/ben";
    return "/admin/personal-work?view=list" + (id ? "&item=" + encodeURIComponent(id) : "") + (entry?"&entry="+encodeURIComponent(entry):"");
  }
  const match = value.match(/^\/admin\/ben\/work\/([^/?#]+)$/);
  if (match) {
    try {
      const id = decodeURIComponent(match[1]);
      if (/^[\w-]{1,160}$/.test(id)) return "/admin/ben/work/" + encodeURIComponent(id);
    } catch {}
  }
  return "/admin/ben";
}
function benWindowPath(client) {
  try {
    const url = new URL(client.url);
    if (url.origin === self.location.origin && (url.pathname === "/admin/ben" || url.pathname === "/admin/personal-work" || /^\/admin\/ben\/work\/[\w-]+$/.test(url.pathname))) return url.pathname;
  } catch {}
  return null;
}
let pushChain=Promise.resolve();
function pushText(value,limit){return typeof value==="string"?Array.from(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").replace(/\s+/g," ").trim()).slice(0,limit).join(""):"";}
self.addEventListener("push", event => {
  let payload = {};
  try { const data = event.data?.json(); if (data && typeof data === "object" && !Array.isArray(data)) payload = data; } catch {}
  const labels = { INTERNAL_CHAT: "Có tin nhắn nội bộ mới", SYSTEM_STOREFRONT: "Có cập nhật tình trạng website", ASSIGNED: "Bạn được giao một công việc mới", SHARED: "Có công việc được chia sẻ với bạn", CHANGED: "Lịch công việc đã thay đổi", UPDATED: "Công việc có cập nhật mới", CANCELLED: "Có công việc đã hủy", RESTORED: "Có công việc được mở lại", REMINDER: "Bạn có lịch công việc hoặc sự kiện cần nhắc" };
  const label = Object.prototype.hasOwnProperty.call(labels, payload.kind) ? labels[payload.kind] : undefined;
  const isWork = payload.type === "assignment" || payload.type === "work" || Boolean(label);
  event.waitUntil(pushChain=pushChain.catch(()=>{}).then(async()=>{
  const p=payload.presentation;
  const detailed=payload.type==="work"&&label&&p?.version===1&&typeof p.title==="string"&&typeof p.body==="string";
  const chatGroup=detailed&&payload.kind==="INTERNAL_CHAT"&&typeof payload.group==="string"&&/^chat:[\w-]+:[\w-]+$/.test(payload.group)?payload.group:null;
  const group=chatGroup||(detailed&&payload.kind==="UPDATED"&&typeof payload.group==="string"&&/^work-update:[\w-]+:[\w-]+:(?:full|[\w-]+)$/.test(payload.group)?payload.group:null);
  let quiet=false;
  if(chatGroup&&typeof MessageChannel!=="undefined"){
    const route=new URL(workNotificationRoute(payload.route),self.location.origin),room=route.searchParams.get("chat"),message=route.searchParams.get("chatMessage");
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true}).catch(()=>[]);
    const visible=windows.filter(client=>client.visibilityState==="visible"&&client.focused);
    for(const client of visible){
      const result=await new Promise(resolve=>{const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve({});},250);channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();resolve({active:event.data?.active===true,webSoundHandled:event.data?.webSoundHandled===true});};try{client.postMessage({type:"CHAT_PUSH_VISIBILITY",conversationId:room,messageId:message,supportsWebSound:true,webSoundDeadline:Date.now()+200},[channel.port2]);}catch{clearTimeout(timer);channel.port1.close();resolve({});}});
      if(result.active||result.webSoundHandled){quiet=true;break;}
    }
  }
  let body=detailed?pushText(p.body,220):label||"Bạn có công việc mới";
  const key=pushText(payload.tag,250),actor=detailed?pushText(p.actor,40):"";
  let grouped={at:Date.now(),count:1,keys:[key],actors:actor?[actor]:[]};
  if(group&&self.registration.getNotifications){
    const current=(await self.registration.getNotifications({tag:group}).catch(()=>[]))[0];
    const previous=current?.data?.grouped;
    if(previous&&Date.now()-previous.at<120000&&Array.isArray(previous.keys)&&Array.isArray(previous.actors)){
      if(previous.keys.includes(key)){
        quiet=true;grouped=previous;body=pushText(current.body,220)||body;
      }else{
      const actors=[...new Set([...previous.actors,actor].filter(Boolean))].slice(-3).map(a=>pushText(a,40));
      grouped={at:Date.now(),count:Math.min(99,(Number(previous.count)||1)+1),keys:[...previous.keys,key].slice(-20),actors};
      body=chatGroup?`${grouped.count} tin nhắn mới · ${body}`:`${actors.slice(0,2).join(" và ")||"Công việc"} có ${grouped.count} cập nhật mới`;
      }
    }
  }
  // userVisibleOnly requires a visible notification for every delivered push.
  // Refresh the same card quietly for active chat/replays; never drop the event.
  await self.registration.showNotification(detailed?"Ben · "+pushText(p.title,110):"Ben", {
    body,
    icon: "/ben/icon-192.png", badge: "/ben/notification-badge-v1.png",
    tag: group||key||"ben-assignment",
    ...(quiet?{silent:true,renotify:false}:chatGroup?{renotify:false}:{}),
    data: { route: workNotificationRoute(payload.route ?? (isWork ? "/admin/personal-work?view=list" : undefined)),...(group?{grouped}:{}) },
  });
  // The visible OS notification never waits for UI invalidation. Hints contain
  // no content/counts; every client reloads through its current authenticated API.
  let hintTimer,openWindows=[];
  try{openWindows=await Promise.race([Promise.resolve().then(()=>self.clients.matchAll({type:"window",includeUncontrolled:true})),new Promise(resolve=>{hintTimer=setTimeout(()=>resolve([]),250);})]);}catch{}finally{clearTimeout(hintTimer);}
  for(const client of openWindows){try{client.postMessage({type:"BEN_NOTIFICATION_RECEIVED",kind:label?payload.kind:""});}catch{}}
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    // Old displayed notifications may have no route, or the pre-list item route.
    const route = workNotificationRoute(event.notification.data?.route ?? "/admin/personal-work?view=list");
    const destination = new URL(route, self.location.origin);
    let windows = [];
    try { windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true }); } catch {}
    const candidates = windows.filter(client => benWindowPath(client));
    const rank = client => benWindowPath(client) === destination.pathname ? 0 : benWindowPath(client) === "/admin/ben" ? 1 : 2;
    candidates.sort((a, b) => rank(a) - rank(b));
    for (const client of candidates) {
      try {
        const navigated = await client.navigate(destination.href);
        // Mobile clients can disappear or return null while the app resumes.
        if (!navigated) continue;
        await navigated.focus();
        return;
      } catch { /* Try another Ben window, then an explicit openWindow fallback. */ }
    }
    const opened = await self.clients.openWindow(destination.href);
    if (opened) { try { await opened.focus(); } catch {} }
  })());
});

