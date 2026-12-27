import {deliverWorkPushBatch} from "./work-push-batch";
import {allowedNotificationPush} from "./policy.service";
import {inboxDetail} from "./inbox.service";
import { chatPushPresentation } from "@/domains/internal-chat/server/chat-notifications";
import {adminWorkRecipients} from "./admin-work-recipients";
import {isPersonalWorkOwner} from "@/domains/personal-work/server/personal-work-access";
import { personalEventTiming } from "@/domains/personal-work/shared/personal-event";
import { sendNotification } from "web-push";
import { prisma, withDbTransaction, type DB } from "@/server/db/client";
import { benPushVapid, pushEndpoint } from "@/domains/ai-assistant/server/ben-push";
import { workRoute, reminderKey } from "./work-push-policy";
import { notificationText, workUpdatePresentation } from "./work-push-presentation";
import { monitorPushDisplay } from "./storefront-monitor-state";

// Call with the same transaction as the business mutation. No network before commit.
type WorkNotificationInput = {
  key: string; userId: string; actorId?: string | null; taskItemId?: string; checklistItemId?:string;
  kind: "CREATED" | "ASSIGNED" | "SHARED" | "CHANGED" | "UPDATED" | "CANCELLED" | "RESTORED" | "REMINDER";
  title: string; route: string; presentation?: {title:string;body:string;actor:string;scope:"FULL"|"ENTRY"};
};
export async function queueWorkNotification(db:DB,input:WorkNotificationInput){
 const admins=await adminWorkRecipients(db);
 const recipients=new Set([input.userId,...admins]);
 for(const userId of recipients){
  if(userId===input.actorId&&!admins.includes(userId))continue;
  const key=userId===input.userId?input.key:input.key.endsWith(":"+input.userId)?input.key.slice(0,-input.userId.length)+userId:`${input.key}:admin:${userId}`;
  await queueWorkRecipient(db,{...input,userId,key,...(userId!==input.userId&&["ASSIGNED","SHARED"].includes(input.kind)?{presentation:{title:input.presentation?.title||input.title,body:input.kind==="SHARED"?"Cập nhật chia sẻ công việc":"Cập nhật giao công việc",actor:"",scope:"FULL" as const}}:{})});
 }
}
/** Announcements target only the explicit recipient snapshot, without admin-observer fanout. */
export async function queueEventAnnouncementNotification(db:DB,input:{key:string;userId:string;actorId:string;taskItemId:string;title:string;route:string}){
 return queueWorkRecipient(db,{...input,kind:"SHARED",presentation:{title:notificationText(input.title,110),body:"Bạn nhận được một thông báo sự kiện.",actor:"",scope:"FULL"}});
}
async function queueWorkRecipient(db:DB,input:WorkNotificationInput) {
  const user = await db.user.findFirst({ where: { id: input.userId, isActive: true }, select: { id: true } });
  if (!user) return;
  let presentation=input.presentation;
  if(!presentation&&input.taskItemId&&["ASSIGNED","SHARED"].includes(input.kind)){
    const item=await db.taskItem.findUnique({where:{id:input.taskItemId},select:{title:true,personalWorkNumber:true}});
    const entry=input.checklistItemId?await db.taskItemChecklist.findFirst({where:{id:input.checklistItemId,taskItemId:input.taskItemId},select:{title:true}}):null;
    const actor=input.actorId?await db.user.findUnique({where:{id:input.actorId},select:{name:true}}):null;
    if(item&&(!input.checklistItemId||entry))presentation={title:notificationText(entry?entry.title:`${item.personalWorkNumber?`CV-${item.personalWorkNumber} · `:""}${item.title}`,110),body:notificationText(`${actor?.name||"Người phụ trách"} ${input.kind==="ASSIGNED"?"giao cho bạn công việc này":"chia sẻ với bạn "+(entry?"đầu việc này":"công việc này")}`,220),actor:notificationText(actor?.name||"Người phụ trách",40),scope:entry?"ENTRY":"FULL"};
  }
  const labels = { CREATED:"Công việc mới", ASSIGNED: "Bạn được giao công việc", SHARED: "Công việc được chia sẻ với bạn", CHANGED: "Lịch công việc đã thay đổi", UPDATED: "Công việc có cập nhật", CANCELLED: "Công việc đã hủy", RESTORED:"Công việc được mở lại", REMINDER: "Nhắc lịch công việc" };
  await db.notification.upsert({
    where: { dedupeKey: input.key }, update: {},
    create: { dedupeKey: input.key, userId: input.userId, type: `WORK_${input.kind}`, title: labels[input.kind], message: presentation?.scope==="ENTRY"?presentation.title:input.title,
      metadata: { route: input.route, taskItemId: input.taskItemId ?? null,checklistItemId:input.checklistItemId??null,...(presentation?{presentation}:{}) } },
  });
  const subscriptions = await db.benPushSubscription.findMany({ where: { userId: input.userId } });
  await db.workPushDelivery.createMany({ data: subscriptions.map(s => ({ notificationKey: input.key, userId: input.userId,
    taskItemId: input.taskItemId, checklistItemId:input.checklistItemId, kind: input.kind, route: input.route, endpoint: s.endpoint, subscriptionVersion: s.updatedAt })), skipDuplicates: true });
}

// Called only after attachment verification, inside the upload finalization transaction.
// Common files are also readable by entry-only recipients; use their shared entry
// as the delivery context so live share revocation still fences inbox and Ben.
export async function queueWorkAttachment(db:DB,input:{taskItemId:string;checklistItemId?:string;actorId:string;activityId:string}){
 const item=await db.taskItem.findUniqueOrThrow({where:{id:input.taskItemId},include:{task:true,personalShares:true,checklists:{include:{personalShares:true},orderBy:{id:"asc"}}}});
 const activity=await db.taskItemActivity.findFirstOrThrow({where:{id:input.activityId,taskItemId:item.id,actorUserId:input.actorId},include:{actorUser:{select:{name:true}}}});
 const metadata=activity.metadataJson as Record<string,unknown>|null;
 if(!metadata?.attachmentId||!["image","document"].includes(String(metadata.attachmentKind))||metadata.checklistItemId!==input.checklistItemId)throw new Error("Invalid attachment activity");
 const admins=await adminWorkRecipients(db);
 const personal=Boolean(item.personalOwnerUserId)||item.task?.kind==="PERSONAL";
 const full=new Set<string>([...admins,...item.personalShares.map(s=>s.userId),...(personal?[item.personalOwnerUserId,item.task?.kind==="PERSONAL"?item.task.createdByUserId:null,item.task?.kind==="PERSONAL"?item.task.assignedToUserId:null]:[item.assignedToUserId,item.userId,item.task?.assignedToUserId,...String(item.note??"").split(/\r?\n/).filter(line=>line.startsWith("sharedUserIds:")).flatMap(line=>line.slice(14).split(",").map(v=>v.trim()))])].filter((id):id is string=>Boolean(id)));
 const target=input.checklistItemId?item.checklists.find(entry=>entry.id===input.checklistItemId):undefined;
 if(input.checklistItemId&&!target)throw new Error("Invalid attachment entry");
 const partial=new Map<string,{id:string;title:string}>();
 for(const entry of target?[target]:item.checklists)for(const share of entry.personalShares)if(!full.has(share.userId)&&!partial.has(share.userId))partial.set(share.userId,entry);
 const actor=notificationText(activity.actorUser?.name||"Người phụ trách",40);
 for(const userId of new Set([...full,...partial.keys()])){
  if(userId===input.actorId&&!admins.includes(userId))continue;
  const entry=partial.get(userId)??target;
  await queueWorkRecipient(db,{key:`work:UPDATED:${activity.id}:${userId}`,userId,actorId:input.actorId,taskItemId:item.id,checklistItemId:entry?.id,kind:"UPDATED",title:item.title,route:workRoute(item.id,true,entry?.id),presentation:{title:notificationText(full.has(userId)?`${item.personalWorkNumber?`CV-${item.personalWorkNumber} · `:""}${item.title}`:entry?.title,110),body:notificationText(`${actor} đính kèm ${metadata.attachmentKind==="image"?"ảnh":"tài liệu"}${target?` vào “${notificationText(target.title,70)}”`:" vào công việc"}: ${notificationText(activity.body,140)}`,220),actor,scope:full.has(userId)?"FULL":"ENTRY"}});
 }
}

// The activity ID makes repeated enqueue idempotent without coalescing distinct updates.
export async function queuePersonalUpdate(db: DB, input: {taskItemId:string;checklistItemId?:string;actorId:string;activityId:string}) {
  const item = await db.taskItem.findUnique({where:{id:input.taskItemId},include:{personalShares:true,task:true}});
  if (!item) return;
  const entry = input.checklistItemId ? await db.taskItemChecklist.findFirst({where:{id:input.checklistItemId,taskItemId:item.id},include:{personalShares:true}}) : null;
  if (input.checklistItemId && !entry) throw new Error("Không tìm thấy đầu việc vừa cập nhật.");
  const activity = await db.taskItemActivity.findFirst({where:{id:input.activityId,taskItemId:item.id,actorUserId:input.actorId},include:{actorUser:{select:{name:true}}}});
  if(!activity)throw new Error("Không tìm thấy cập nhật vừa lưu.");
  const admins=await adminWorkRecipients(db);
  const full = new Set([...admins,item.personalOwnerUserId,item.task?.kind === "PERSONAL" ? item.task.createdByUserId : null,item.task?.kind === "PERSONAL" ? item.task.assignedToUserId : null,...item.personalShares.map(share=>share.userId)]);
  const recipients = new Set([...full,...(entry?.personalShares.map(share=>share.userId)??[])]);
  for (const userId of recipients) if (userId && (userId !== input.actorId||admins.includes(userId))) await queueWorkRecipient(db, {
    key:`work:UPDATED:${input.activityId}:${userId}`,userId,actorId:input.actorId,taskItemId:item.id,checklistItemId:entry?.id,kind:"UPDATED",
    title:entry ? entry.title : item.title,route:workRoute(item.id,true,entry?.id),
    presentation:{...workUpdatePresentation({title:item.title,number:item.personalWorkNumber,entryTitle:entry?.title,actor:activity.actorUser?.name||"Người phụ trách",body:activity.body,activityTitle:activity.title,metadata:activity.metadataJson,fullRead:full.has(userId)}),scope:full.has(userId)?"FULL":"ENTRY"},
  });
}

export async function queuePersonalChange(db: DB, id: string, actorId: string, kind: "CHANGED" | "CANCELLED" | "RESTORED", reason?:string|null) {
  const item = await db.taskItem.findUnique({ where: { id }, include: { personalShares: true,task:true,checklists:{include:{personalShares:true}} } });
  if (!item) return;
  const admins=await adminWorkRecipients(db);
  const full = new Set([...admins,item.personalOwnerUserId,item.task?.kind === "PERSONAL" ? item.task.createdByUserId : null,item.task?.kind === "PERSONAL" ? item.task.assignedToUserId : null, ...item.personalShares.map(s => s.userId)]);
  const actor=await db.user.findUnique({where:{id:actorId},select:{name:true,email:true}});
  const actorName=actor?.name||actor?.email||"Người phụ trách";
  const partial=new Map<string,{id:string;title:string}>();
  if(kind!=="CHANGED")for(const entry of item.checklists)for(const share of entry.personalShares)if(!full.has(share.userId)&&!partial.has(share.userId))partial.set(share.userId,entry);
  const recipients=[...new Set([...full,...partial.keys()])].filter((id):id is string=>Boolean(id)&&(id!==actorId||admins.includes(id)));
  const users=await db.user.findMany({where:{id:{in:recipients},isActive:true},select:{id:true}});
  const subscriptions=await db.benPushSubscription.findMany({where:{userId:{in:users.map(user=>user.id)}}});
  const records=users.map(({id:userId})=>{
    const entry=partial.get(userId),key=`work:${kind}:${id}:${item.updatedAt.toISOString()}:${userId}`,route=workRoute(id,true);
    const message=entry?`${entry.title} · ${actorName} ${kind==="CANCELLED"?"đã hủy công việc chứa đầu việc này":"đã mở lại công việc chứa đầu việc này"}`:kind==="CHANGED"?item.title:`${item.title} · ${actorName}${reason?": "+reason:""}`;
    return {userId,dedupeKey:key,type:`WORK_${kind}`,title:kind==="CANCELLED"?"Công việc đã hủy":kind==="RESTORED"?"Công việc được mở lại":"Lịch công việc đã thay đổi",message,metadata:{route,taskItemId:id,checklistItemId:entry?.id??null,...(kind==="CHANGED"?{presentation:{...workUpdatePresentation({title:item.title,number:item.personalWorkNumber,actor:actorName,body:null,activityTitle:"Sửa lịch",metadata:{deadlineAt:(item.scheduledEndAt||item.dueAt)?.toISOString(),previousDeadlineAt:null},fullRead:true}),scope:"FULL"}}:{})}};
  });
  for(let offset=0;offset<records.length;offset+=200)await db.notification.createMany({data:records.slice(offset,offset+200),skipDuplicates:true});
  const recordMap=new Map(records.map(row=>[row.userId,row]));
  const deliveries=subscriptions.map(subscription=>{
    const record=recordMap.get(subscription.userId)!;
    return {notificationKey:record.dedupeKey,userId:subscription.userId,taskItemId:id,checklistItemId:record.metadata.checklistItemId,kind,route:record.metadata.route,endpoint:subscription.endpoint,subscriptionVersion:subscription.updatedAt};
  });
  for(let offset=0;offset<deliveries.length;offset+=200)await db.workPushDelivery.createMany({data:deliveries.slice(offset,offset+200),skipDuplicates:true});
}

export async function runWorkPush(now = new Date(), send: typeof sendNotification = sendNotification, options: {reminders?: boolean} = {}) {
  // Catch up after short outages, without flooding users with old reminders.
  const items = options.reminders === false ? [] : await prisma.taskItem.findMany({ where: { personalOwnerUserId: { not: null }, mergedIntoTaskItemId:null, status: { notIn: ["DONE", "CANCELLED"] },
    reminderMinutes: {not:null}, dueAt: { gte: new Date(now.getTime() - 15 * 60000), lte: new Date(now.getTime()+60*60000) } }, include: { personalShares: true }, orderBy: [{dueAt:"asc"},{id:"asc"}], take: 500 });
  for (const item of items) {
    if (!personalEventTiming(item).timed || !item.dueAt || item.reminderMinutes===null || item.dueAt.getTime()-item.reminderMinutes*60000 > now.getTime() || item.dueAt.getTime()-item.reminderMinutes*60000 < now.getTime()-15*60000) continue;
    const recipients = new Set([item.personalOwnerUserId, ...item.personalShares.map(s => s.userId)]);
    for (const userId of recipients) if (userId && item.dueAt) await withDbTransaction(prisma, async tx => {
      // Recheck under row lock: cancellation/rescheduling must win before enqueue.
      await tx.$queryRaw`SELECT "id" FROM "TaskItem" WHERE "id"=${item.id} FOR UPDATE`;
      const current = await tx.taskItem.findUnique({where:{id:item.id},include:{personalShares:true}});
      if (!current || current.mergedIntoTaskItemId || ["DONE","CANCELLED"].includes(current.status) || current.dueAt?.getTime() !== item.dueAt?.getTime() || current.reminderMinutes !== item.reminderMinutes) return;
      if (current.personalOwnerUserId !== userId && !current.personalShares.some(s=>s.userId===userId)) return;
      await queueWorkNotification(tx, { key: reminderKey(item.id, userId, item.dueAt!, item.reminderMinutes ?? 0), userId, taskItemId: item.id, kind: "REMINDER", title: current.title, route: workRoute(item.id, true) });
    });
  }
  const vapid = benPushVapid();
  if (!vapid) return { reminders: items.length, configured: false };
  const rows = await prisma.workPushDelivery.findMany({ where: { deliveredAt: null, attempts: { lt: 5 }, availableAt: { lte: now },
    OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] }, orderBy: { createdAt: "asc" }, take: 100 });
  let sent = 0;
  await deliverWorkPushBatch(rows, async row => {
    const leaseUntil = new Date(Date.now() + 60000);
    const claim = await prisma.workPushDelivery.updateMany({ where: { id: row.id, deliveredAt: null, attempts: row.attempts,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] }, data: { leaseUntil, attempts: { increment: 1 } } });
    if (!claim.count) return;
    try {
      const subscription = await prisma.benPushSubscription.findFirst({ where: { endpoint: row.endpoint, userId: row.userId, updatedAt: row.subscriptionVersion, user: { isActive: true } } });
      const item = row.taskItemId ? await prisma.taskItem.findUnique({where:{id:row.taskItemId},include:{personalShares:true,task:true}}) : null;
      const entryShared = row.checklistItemId && item ? await prisma.personalChecklistShare.findFirst({where:{checklistItemId:row.checklistItemId,userId:row.userId,checklist:{taskItemId:item.id}},select:{id:true}}) : null;
      const personal = item && (Boolean(item.personalOwnerUserId) || item.task?.kind === "PERSONAL");
      const adminObserver=await prisma.user.findFirst({where:{id:row.userId,isActive:true,roles:{some:{name:"ADMIN"}}},select:{id:true}});
      const fullRead = item && (adminObserver || (personal ? isPersonalWorkOwner(item,row.userId) || item.personalShares.some(s=>s.userId===row.userId) :
        item.assignedToUserId===row.userId || item.userId===row.userId || item.task?.assignedToUserId===row.userId ||
        String(item.note??"").split(/\r?\n/).some(line=>line.startsWith("sharedUserIds:")&&line.slice(14).split(",").map(v=>v.trim()).includes(row.userId))));
      const canRead = Boolean(entryShared) || Boolean(fullRead);
      const notification = await prisma.notification.findUnique({where:{dedupeKey:row.notificationKey}});
      if(!notification||!await allowedNotificationPush(prisma,row.userId,notification)){
       await prisma.workPushDelivery.updateMany({where:{id:row.id,leaseUntil},data:{deliveredAt:new Date(),leaseUntil:null}});return;
      }
      let businessDisplay:{title:string;body:string;actor:string}|null=null;
      if(row.kind==="BUSINESS_INBOX"){
       const user=await prisma.user.findFirst({where:{id:row.userId,isActive:true},include:{roles:{include:{permissions:true}}}});
       const detail=user?await inboxDetail({id:user.id,roles:user.roles.map(r=>r.name),permissions:user.roles.flatMap(r=>r.permissions.map(p=>p.code))},notification.id):null;
       if(!detail||detail.unavailableReason){await prisma.workPushDelivery.updateMany({where:{id:row.id,leaseUntil},data:{deliveredAt:new Date(),leaseUntil:null}});return;}
       businessDisplay={title:notificationText(detail.title,110),body:notificationText(detail.message,220),actor:detail.actor||""};
      }
      const chatDelivery=row.kind==="INTERNAL_CHAT";
      const chatDisplay=chatDelivery?await chatPushPresentation(prisma,row.userId,notification):null;
      const systemMonitor = row.kind === "SYSTEM_STOREFRONT";
      const monitorDisplay = monitorPushDisplay(row.kind, notification, Boolean(adminObserver));
      const metadata = notification?.metadata as {internalChatId?:string;presentation?:{title:string;body:string;actor:string;scope:string}} | null;
      const presentation = metadata?.presentation;
      const presentationAllowed = !presentation || (presentation.scope === "FULL" ? fullRead : entryShared || fullRead);
      const staleAssignment=item?.status==="CANCELLED"&&["ASSIGNED","SHARED","CHANGED","UPDATED"].includes(row.kind);
      const staleReminder = row.kind === "REMINDER" && (!item?.dueAt || item.reminderMinutes===null || ["DONE","CANCELLED"].includes(item.status) || reminderKey(item.id,row.userId,item.dueAt,item.reminderMinutes??0) !== row.notificationKey || item.dueAt.getTime()-(item.reminderMinutes??0)*60000 < Date.now()-15*60000);
      if (subscription && notification && (!chatDelivery||chatDisplay) && (!systemMonitor || monitorDisplay) && (!row.taskItemId || canRead) && presentationAllowed && !staleReminder && !staleAssignment && pushEndpoint.safeParse(subscription.endpoint).success) {
        // Resolve non-update work labels only after current access has been checked.
        const display = businessDisplay || chatDisplay || monitorDisplay || presentation || (item && fullRead ? {title:notificationText(`${item.personalWorkNumber?`CV-${item.personalWorkNumber} · `:""}${item.title}`,110),body:notificationText(notification.title,220),actor:""} : undefined);
        await send({endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth}},
          JSON.stringify({type:"work",kind:row.kind,route:systemMonitor?"/admin/system/health":row.route,tag:row.notificationKey,...(display?{presentation:{version:1,title:display.title,body:display.body,actor:display.actor},group:chatDelivery&&metadata?.internalChatId?`chat:${row.userId}:${metadata.internalChatId}`:row.kind==="UPDATED"?`work-update:${row.userId}:${row.taskItemId}:${presentation?.scope==="ENTRY"?row.checklistItemId:"full"}`:undefined}:{})}), {vapidDetails:vapid,TTL:900,timeout:5000});
        sent++;
      }
      await prisma.workPushDelivery.updateMany({where:{id:row.id,leaseUntil},data:{deliveredAt:new Date(),leaseUntil:null}});
    } catch (error) {
      const status = (error as {statusCode?:number})?.statusCode;
      if (status === 404 || status === 410) {
        await prisma.benPushSubscription.deleteMany({where:{endpoint:row.endpoint,userId:row.userId,updatedAt:row.subscriptionVersion}});
        await prisma.workPushDelivery.updateMany({where:{id:row.id,leaseUntil},data:{deliveredAt:new Date(),leaseUntil:null}});
      } else await prisma.workPushDelivery.updateMany({where:{id:row.id,leaseUntil},data:{leaseUntil:null,availableAt:new Date(Date.now()+Math.min(900,30*2**row.attempts)*1000)}});
    }
  }, row=>row.endpoint);
  if(options.reminders !== false) await prisma.workPushDelivery.deleteMany({where:{createdAt:{lt:new Date(now.getTime()-30*86400000)}}});
  return { reminders: items.length, sent, configured: true };
}
