import type {DB} from "@/server/db/client";
import {assertChatConversation} from "./chat-access";
import {isPersonalVaultConversation} from "../shared/personal-vault-conversation";
/** Read only the explicitly selected earlier message, under current owner/room ACL. */
export async function vaultReplyTarget(db:DB,assistantId:string,userId:string,requestId?:string){
 const invocation=await db.internalChatBenInvocation.findFirst({where:{...(requestId?{id:requestId}:{}),assistantConversationId:assistantId,requesterId:userId,status:{not:"CANCELLED"}},orderBy:{source:{sequence:"desc"}},include:{source:true}});
 if(!invocation?.source.replyToId||invocation.source.senderId!==userId)return null;
 const source=invocation.source,room=await assertChatConversation(db,source.conversationId,{id:userId,roles:[],permissions:[]});
 if(!isPersonalVaultConversation(room)||room.firstUserId!==userId||source.sequence<=room.visibleAfterSequence)return null;
 const target=await db.internalChatMessage.findFirst({where:{id:source.replyToId!,conversationId:source.conversationId,sequence:{gt:room.visibleAfterSequence,lt:source.sequence}},include:{attachments:{where:{uploaderId:userId,ready:true,deletionQueuedAt:null},select:{id:true}}}});
 return {source,target};
}
