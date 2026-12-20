import type { z } from "zod";
import { prisma } from "@/server/db/client";
import { chatGroupInput, createChatGroupInput } from "../shared/chat-input";
import { chatRoster, ChatError, type ChatActor } from "./chat-access";
import { assertChatGroupManager, chatGroupRights } from "./chat-group-access";

export async function ensureCommonChat() {
  const common=await prisma.internalChatConversation.upsert({where:{key:"COMMON"},update:{},create:{key:"COMMON",kind:"COMMON",name:"Vintic"}}).catch(error=>{
    if((error as {code?:string}).code!=="P2002")throw error;
    return prisma.internalChatConversation.findUniqueOrThrow({where:{key:"COMMON"}});
  });
  if(!common.membershipConfigured) await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${common.id} FOR UPDATE`;
    const locked=await tx.internalChatConversation.findUniqueOrThrow({where:{id:common.id}});
    if(locked.membershipConfigured)return;
    const people=await chatRoster(tx);
    await tx.internalChatMembership.createMany({data:people.map(p=>({conversationId:common.id,userId:p.id,joinedVersion:locked.settingsVersion,visibleAfterSequence:BigInt(0),historyPolicy:"FULL",source:"INITIAL"}))});
    await tx.internalChatConversation.update({where:{id:common.id},data:{membershipConfigured:true,memberIds:people.map(p=>p.id),name:locked.name||"Vintic"}});
    await tx.internalChatGroupAudit.create({data:{conversationId:common.id,actorName:"Hệ thống",action:"INITIALIZED",details:{memberCount:people.length}}});
  });
  return prisma.internalChatConversation.findUniqueOrThrow({where:{id:common.id},include:{memberships:{where:{leftAt:null}}}});
}
export async function updateChatGroup(raw:z.input<typeof chatGroupInput>,actor:ChatActor) {
 const input=chatGroupInput.parse(raw);
 return prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${input.conversationId} FOR UPDATE`;
  const group=await tx.internalChatConversation.findUnique({where:{id:input.conversationId},include:{memberships:{where:{leftAt:null}}}});
  if(!group||group.kind!=="COMMON")throw new ChatError("Không tìm thấy nhóm.",404);
  const rights=await assertChatGroupManager(tx,actor,group.createdByUserId);
  if(group.settingsVersion!==input.version)throw new ChatError("Nhóm vừa được cập nhật. Hãy tải lại trước khi sửa.",409);
  const ids=[...new Set(input.memberIds)],people=await chatRoster(tx);
  if(ids.some(id=>!people.some(p=>p.id===id)))throw new ChatError("Chỉ thêm nhân sự đang hoạt động vào nhóm.");
  if(!rights.admin&&!ids.includes(actor.id))throw new ChatError("Người tạo cần ở lại nhóm mình quản lý.");
  if(!rights.admin&&Object.entries(input.historyByUser).some(([id,policy])=>policy==="FULL"&&group.memberships.find(m=>m.userId===id)?.historyPolicy!=="FULL"))throw new ChatError("Chỉ Admin được cấp toàn bộ lịch sử.",403);
  if(Object.keys(input.historyByUser).some(id=>!ids.includes(id)))throw new ChatError("Quyền lịch sử chỉ áp dụng cho thành viên được chọn.");
  const version=group.settingsVersion+1,now=new Date();
  const audit=(action:string,subjectUserId:string|null,details:Record<string,string>)=>tx.internalChatGroupAudit.create({data:{conversationId:group.id,actorId:actor.id,actorName:people.find(p=>p.id===actor.id)?.name||"Thành viên",subjectUserId,subjectName:people.find(p=>p.id===subjectUserId)?.name||null,action,details}});
  if(input.name!==group.name)await audit("RENAMED",null,{from:group.name||"Vintic",to:input.name});
  for(const member of group.memberships) {
    const desired=input.historyByUser[member.userId]||member.historyPolicy;
    if(!ids.includes(member.userId)||desired!==member.historyPolicy) {
      await tx.internalChatMembership.update({where:{id:member.id},data:{leftAt:now,leftByUserId:actor.id}});
      await audit(ids.includes(member.userId)?"HISTORY_CHANGED":"REMOVED",member.userId,{previousPolicy:member.historyPolicy,newPolicy:ids.includes(member.userId)?desired:"NONE"});
    }
  }
  for(const userId of ids) {
    const previous=group.memberships.find(m=>m.userId===userId),policy=input.historyByUser[userId]||previous?.historyPolicy||"FROM_JOIN";
    if(!previous||policy!==previous.historyPolicy) {
      const floor=policy==="FULL"?BigInt(0):group.latestSequence;
      await tx.internalChatMembership.create({data:{conversationId:group.id,userId,joinedVersion:version,historyPolicy:policy,visibleAfterSequence:floor,joinedByUserId:actor.id}});
      if(!previous)await audit("ADDED",userId,{historyPolicy:policy,visibleAfterSequence:String(floor)});
      // An old read cursor must not mark a new membership's messages read.
      await tx.internalChatState.upsert({where:{conversationId_userId:{conversationId:group.id,userId}},create:{conversationId:group.id,userId,lastReadSequence:floor},update:{lastReadSequence:floor,lastReadAt:null}});
    }
  }
  await tx.internalChatConversation.update({where:{id:group.id},data:{name:input.name,memberIds:ids,membershipConfigured:true,settingsVersion:version}});
  return {id:group.id};
 });
}
export async function chatGroupAudit(conversationId:string,actor:ChatActor) {
 const group=await prisma.internalChatConversation.findUnique({where:{id:conversationId},select:{kind:true,createdByUserId:true}});
 if(group?.kind!=="COMMON")throw new ChatError("Không tìm thấy nhóm.",404);
 await assertChatGroupManager(prisma,actor,group.createdByUserId);
 const events=await prisma.internalChatGroupAudit.findMany({where:{conversationId},orderBy:[{createdAt:"desc"},{id:"desc"}],take:50});
 return events.map(e=>({id:e.id,action:e.action,actorName:e.actorName,subjectName:e.subjectName,createdAt:e.createdAt.toISOString(),details:e.details}));
}

export async function createChatGroup(raw:z.input<typeof createChatGroupInput>,actor:ChatActor) {
 const input=createChatGroupInput.parse(raw);
 return prisma.$transaction(async tx=>{
  const rights=await chatGroupRights(tx,actor);
  if(!rights.canCreate)throw new ChatError("Bạn chưa được cấp quyền tạo nhóm.",403);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`chat-group:${actor.id}:${input.requestId}`},0))`;
  const key=`GROUP:${actor.id}:${input.requestId}`;
  const previous=await tx.internalChatConversation.findUnique({where:{key}});
  const ids=[...new Set([actor.id,...input.memberIds])].sort();
  if(previous){if(previous.name!==input.name||previous.memberIds.slice().sort().join("|")!==ids.join("|"))throw new ChatError("Yêu cầu tạo nhóm đã thay đổi.",409);return {id:previous.id};}
  const people=await chatRoster(tx);
  if(ids.some(id=>!people.some(person=>person.id===id)))throw new ChatError("Chỉ thêm nhân sự đang hoạt động vào nhóm.");
  const group=await tx.internalChatConversation.create({data:{key,kind:"COMMON",name:input.name,createdByUserId:actor.id,memberIds:ids,membershipConfigured:true}});
  await tx.internalChatMembership.createMany({data:ids.map(userId=>({conversationId:group.id,userId,joinedVersion:0,visibleAfterSequence:BigInt(0),historyPolicy:"FROM_JOIN",joinedByUserId:actor.id}))});
  await tx.internalChatGroupAudit.create({data:{conversationId:group.id,actorId:actor.id,actorName:people.find(p=>p.id===actor.id)?.name||"Thành viên",action:"CREATED",details:{memberCount:ids.length}}});
  return {id:group.id};
 });
}
