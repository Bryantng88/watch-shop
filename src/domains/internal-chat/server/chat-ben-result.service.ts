import {listAssistant,sendAssistant} from "@/domains/ai-assistant/server/service";
import type {ReviewBinding} from "@/domains/ai-assistant/review-approval";
import {prisma} from "@/server/db/client";
import {assertChatConversation,ChatError,type ChatActor} from "./chat-access";

/** Resolve the clicked reply, never the owner's most recent assistant thread. */
async function resultRequest(messageId:string,actor:ChatActor){
 const request=await prisma.internalChatBenInvocation.findFirst({where:{replyMessageId:messageId,requesterId:actor.id,status:"COMPLETED"},include:{source:true}});
 if(!request?.assistantConversationId)throw new ChatError("Không còn kết quả Ben khả dụng cho tin nhắn này.",403);
 const room=await assertChatConversation(prisma,request.source.conversationId,actor);
 if(request.source.senderId!==actor.id||request.source.sequence<=room.visibleAfterSequence||(room.kind==="COMMON"&&room.activeMembership?.id!==request.requesterMembershipId))throw new ChatError("Quyền xem yêu cầu này đã thay đổi.",403);
 return request;
}

export async function getChatBenResult(messageId:string,actor:ChatActor){
 const request=await resultRequest(messageId,actor);
 const data=await listAssistant(actor.id,request.assistantConversationId!);
 await resultRequest(messageId,actor);
 return {sourceText:request.source.body,conversation:data.conversations[0]};
}

export async function sendChatBenResult(input:{messageId:string;requestKey:string;text:string;reviewApproval?:ReviewBinding},actor:ChatActor,defer?:(work:()=>Promise<void>)=>void){
 const request=await resultRequest(input.messageId,actor);
 // Existing owner/source/revision/approval/idempotency checks remain canonical.
 await sendAssistant(actor.id,{id:request.assistantConversationId!,requestKey:input.requestKey,text:input.text,...(input.reviewApproval?{reviewApproval:input.reviewApproval}:{})},defer);
 return getChatBenResult(input.messageId,actor);
}
