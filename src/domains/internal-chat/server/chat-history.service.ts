import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { assertChatConversation, ChatError, type ChatActor } from "./chat-access";
import { chatReferenceInput } from "../shared/chat-input";
import { resolveChatReference } from "./chat-references";
export async function chatHistoryItems(id:string,actor:ChatActor,kind:"search"|"files"|"references",query:string,cursor?:string) {
 const access=await assertChatConversation(prisma,id,actor),floor=access.visibleAfterSequence;
 if(query.length>120)throw new ChatError("Tìm kiếm tối đa 120 ký tự.");
 if(kind==="search"&&query.trim().length<2)return {items:[],nextCursor:null};
 if(kind==="files") {
  const rows=await prisma.internalChatAttachment.findMany({where:{conversationId:id,ready:true,deletionQueuedAt:null,message:{sequence:{gt:floor}}},orderBy:[{createdAt:"desc"},{id:"desc"}],take:31,...(cursor?{cursor:{id:cursor},skip:1}:{})});
  return {items:rows.slice(0,30).map(r=>({id:r.id,messageId:r.messageId!,title:r.name,subtitle:Math.ceil(r.size/1024)+" KB",createdAt:r.createdAt.toISOString(),url:"/api/admin/internal-chat/files/"+encodeURIComponent(r.id)})),nextCursor:rows.length>30?rows[29].id:null};
 }
 if(cursor&&(!/^\d{1,19}$/.test(cursor)||BigInt(cursor)>BigInt("9223372036854775807")))throw new ChatError("Mốc lịch sử không hợp lệ.");
 const rows=await prisma.internalChatMessage.findMany({where:{conversationId:id,sequence:{gt:floor,...(cursor?{lt:BigInt(cursor)}:{})},...(kind==="search"?{body:{contains:query.trim(),mode:"insensitive" as const}}:{AND:[{references:{not:Prisma.DbNull}},{references:{not:Prisma.JsonNull}},{NOT:{references:{equals:[]}}}]})},select:{id:true,body:true,sequence:true,references:true,createdAt:true,sender:{select:{name:true}}},orderBy:{sequence:"desc"},take:31});
 const items=[];
 for(const r of rows.slice(0,30)) {
  if(kind==="search")items.push({id:r.id,messageId:r.id,title:r.body.slice(0,300),subtitle:r.sender?.name||"Thành viên",createdAt:r.createdAt.toISOString()});
  else {const parsed=chatReferenceInput.array().max(5).safeParse(r.references);for(const ref of parsed.success?parsed.data:[]){const resolved=await resolveChatReference(prisma,ref,actor);items.push({id:r.id+":"+ref.type+":"+ref.id,messageId:r.id,title:resolved.title,subtitle:r.sender?.name||"Thành viên",createdAt:r.createdAt.toISOString(),url:resolved.href||undefined});}}
 }
 return {items,nextCursor:rows.length>30?String(rows[29].sequence):null};
}
