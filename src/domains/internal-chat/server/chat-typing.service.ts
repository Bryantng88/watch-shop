import {prisma} from "@/server/db/client";
import {assertChatConversation,type ChatActor,staffWhere} from "./chat-access";
import type {ChatTyping} from "../shared/chat.types";

export const CHAT_TYPING_TTL_MS=8000;
/** Presence only: no draft text, message, notification or read receipt is written. */
export async function setChatTyping(conversationId:string,sessionId:string,active:boolean,actor:ChatActor){
 return prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "InternalChatConversation" WHERE "id"=${conversationId} FOR UPDATE`;
  const room=await assertChatConversation(tx,conversationId,actor);
  if(room.firstUserId===actor.id&&room.secondUserId===actor.id)return {ok:true};
  if(!active){
   await tx.internalChatState.updateMany({where:{conversationId,userId:actor.id,typingSessionId:sessionId},data:{typingUntil:null,typingSessionId:null,typingMembershipId:null}});
  }else{
   const data={typingUntil:new Date(Date.now()+CHAT_TYPING_TTL_MS),typingSessionId:sessionId,typingMembershipId:room.activeMembership?.id||null};
   await tx.internalChatState.upsert({where:{conversationId_userId:{conversationId,userId:actor.id}},create:{conversationId,userId:actor.id,...data},update:data});
  }
  return {ok:true};
 });
}

type Room=Awaited<ReturnType<typeof assertChatConversation>>;
export async function chatTypingPeople(room:Room,viewer:ChatActor):Promise<ChatTyping[]>{
 const candidates=room.kind==="COMMON"?room.memberships.filter(member=>member.userId!==viewer.id).map(member=>({userId:member.userId,typingMembershipId:member.id})):[room.firstUserId,room.secondUserId].filter((id):id is string=>Boolean(id)&&id!==viewer.id).map(userId=>({userId,typingMembershipId:null}));
 if(!candidates.length)return [];
 const rows=await prisma.internalChatState.findMany({where:{conversationId:room.id,typingUntil:{gt:new Date()},OR:candidates,user:staffWhere},select:{typingUntil:true,user:{select:{id:true,name:true,avatarUrl:true}}},orderBy:{userId:"asc"},take:20});
 return rows.map(row=>({userId:row.user.id,name:row.user.name||"Thành viên",avatarUrl:row.user.avatarUrl,expiresAt:row.typingUntil!.toISOString()}));
}
