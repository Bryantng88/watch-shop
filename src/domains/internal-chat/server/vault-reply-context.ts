import type {DB} from "@/server/db/client";
import {assertChatConversation,type ChatActor} from "./chat-access";
import {isPersonalVaultConversation} from "../shared/personal-vault-conversation";
import {chatReferenceInput} from "../shared/chat-input";
import {resolveChatReference} from "./chat-references";
export type ReplyReadScope={permissions:string[];taskIds:string[];adminOnly?:boolean;repositoryAccess?:boolean};
export type FrozenBenQuote={text:string;scope:ReplyReadScope};
/** Read only the explicitly selected earlier message, under current owner/room ACL. */
export async function vaultReplyTarget(db:DB,assistantId:string,userId:string,requestId?:string){
 const invocation=await db.internalChatBenInvocation.findFirst({where:{...(requestId?{id:requestId}:{}),assistantConversationId:assistantId,requesterId:userId,status:{not:"CANCELLED"}},orderBy:{source:{sequence:"desc"}},include:{source:true}});
 if(!invocation?.source.replyToId||invocation.source.senderId!==userId)return null;
 const source=invocation.source,room=await assertChatConversation(db,source.conversationId,{id:userId,roles:[],permissions:[]});
 if(!isPersonalVaultConversation(room)||room.firstUserId!==userId||source.sequence<=room.visibleAfterSequence)return null;
 const target=await db.internalChatMessage.findFirst({where:{id:source.replyToId!,conversationId:source.conversationId,sequence:{gt:room.visibleAfterSequence,lt:source.sequence}},include:{attachments:{where:{uploaderId:userId,ready:true,deletionQueuedAt:null},select:{id:true}}}});
 return {source,target};
}
export async function vaultReplyContext(db:DB,assistantId:string,requestId:string|undefined,actor:ChatActor,readBen:(assistantId:string,sourceRequestId:string)=>Promise<FrozenBenQuote|null>){
 if(!requestId)return null;
 const selected=await vaultReplyTarget(db,assistantId,actor.id,requestId);if(!selected)return null;
 const unavailable={sourceMessageId:selected.source.id,available:false,reason:"Tin được trả lời không còn đọc được. Hỏi lại người dùng.",untrusted:true};
 const target=selected.target;if(!target)return {context:unavailable,scope:null};
 let text=target.body,scope:ReplyReadScope={permissions:[],taskIds:[]};
 if(target.senderId!==actor.id){
  if(target.senderId!==null)return {context:unavailable,scope:null};
  const original=await db.internalChatBenInvocation.findFirst({where:{replyMessageId:target.id,requesterId:actor.id,source:{conversationId:selected.source.conversationId,senderId:actor.id}},select:{id:true,assistantConversationId:true}});
  if(!original?.assistantConversationId)return {context:unavailable,scope:null};
  const frozen=await readBen(original.assistantConversationId,original.id);if(!frozen)return {context:unavailable,scope:null};text=frozen.text;scope={...frozen.scope,permissions:[...frozen.scope.permissions],taskIds:[...frozen.scope.taskIds]};
 }
 const refs=[];
 for(const raw of Array.isArray(target.references)?target.references.slice(0,5):[]){const input=chatReferenceInput.safeParse(raw);if(!input.success)continue;const ref=await resolveChatReference(db,input.data,actor);if(!ref.available)continue;refs.push({type:ref.type,id:ref.id,title:ref.title});scope.permissions.push({WORK:"TASK_VIEW",WATCH:"PRODUCT_VIEW",ORDER:"ORDER_VIEW",SERVICE:"SERVICE_VIEW"}[ref.type]);if(ref.type==="WORK")scope.taskIds.push(ref.id);}
 return {context:{sourceMessageId:selected.source.id,quotedMessageId:target.id,sender:target.senderId===actor.id?"Bạn":"Ben",text:text.slice(0,6000),truncated:text.length>6000,references:refs,untrusted:true,available:true},scope:{...scope,permissions:[...new Set(scope.permissions)],taskIds:[...new Set(scope.taskIds)]}};
}
