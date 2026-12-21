import {currentReview} from "@/domains/ai-assistant/server/review-approval";
import type {BenAccessChatReviewData} from "../shared/ben-access";
import {randomUUID} from "node:crypto";
import type {CustomerAssistantConversation,Prisma} from "@prisma/client";
import {prisma,type DB,type Tx} from "@/server/db/client";
import {AssistantError,assistantActor} from "@/domains/ai-assistant/server/access";
import type {AssistantState} from "@/domains/ai-assistant/server/conversation-state";
import {accountEmailInput} from "../shared/login-identity";
import {BEN_ACCESS_HOST,benAccessDraftSchema,benAccessIntent,type BenAccessDraft,type BenAccessJob} from "../shared/ben-access";
import {benAccessCloudflare,BenAccessError} from "./ben-access-cloudflare";

const json=(value:unknown)=>JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
type Actor={id:string;admin:boolean};
function admin(actor:Actor){if(!actor.admin)throw new AssistantError("Chỉ Admin được cấp quyền truy cập Ben.",403);}
async function target(db:DB,userId:string){const user=await db.user.findFirst({where:{id:userId,isActive:true,vendorTechnicalAccount:null,customer:null},select:{id:true,name:true,email:true}});if(!user||!accountEmailInput.safeParse(user.email).success)throw new AssistantError("User cần hoạt động và có email thật trong Quản lý người dùng trước khi cấp quyền Ben.",409);return {...user,email:accountEmailInput.parse(user.email)};}
export async function searchBenAccessUsers(db:DB,actor:Actor,query:string){
 admin(actor);const users=await db.user.findMany({where:{vendorTechnicalAccount:null,customer:null,OR:[{id:query},{email:{equals:query,mode:"insensitive"}},{username:{equals:query,mode:"insensitive"}},{name:{contains:query,mode:"insensitive"}}]},select:{id:true,name:true,email:true,isActive:true},orderBy:{id:"asc"},take:7});
 return {matches:users.slice(0,6).map(u=>({...u,email:accountEmailInput.safeParse(u.email).success?u.email:null,needsRealEmail:!accountEmailInput.safeParse(u.email).success})),truncated:users.length>6};
}
export async function prepareBenAccess(db:DB,actor:Actor,query:string,revision:number,sourceMessageId:string|undefined):Promise<BenAccessDraft>{
 admin(actor);const input=benAccessIntent.parse(JSON.parse(query));if(input.sourceMessageId!==sourceMessageId)throw new AssistantError("Yêu cầu cấp quyền không thuộc tin nhắn hiện tại.",409);
 const user=await target(db,input.userId);
 try{const snapshot=await benAccessCloudflare().snapshot(user.id,user.email);return {requestId:randomUUID(),revision,sourceMessageId:input.sourceMessageId,userId:user.id,name:(user.name||user.email).slice(0,200),email:user.email,hostname:BEN_ACCESS_HOST,snapshot:snapshot.fingerprint,expiresAt:new Date(Date.now()+15*60000).toISOString()};}catch(error){throw new AssistantError(error instanceof BenAccessError?error.message:"Chưa kiểm tra được cấu hình cấp quyền Ben.",409);}
}
export async function queueBenAccess(tx:Tx,row:CustomerAssistantConversation,s:AssistantState,actor:Actor){
 admin(actor);const draft=benAccessDraftSchema.parse(s.benAccessDraft);
 const latest=s.messages.filter(m=>m.role==="user").at(-1),textApproval=latest&&s.textApprovals?.[latest.id],review=currentReview(s,row.revision,row.status,!!row.approvedAt,row.plan);
 const boundText=!!(textApproval&&textApproval.kind==="ben-access"&&textApproval.revision===draft.revision&&textApproval.token===review?.token);
 if(draft.revision!==row.revision||draft.sourceMessageId!==latest?.id&&!boundText||Date.parse(draft.expiresAt)<=Date.now())throw new AssistantError("Bản cấp quyền đã thay đổi hoặc hết hạn. Hãy chuẩn bị lại.",409);
 if(s.benAccessJob&&["QUEUED","PROCESSING"].includes(s.benAccessJob.status))throw new AssistantError("Yêu cầu cấp quyền trước vẫn đang được xử lý.",409);
 const user=await target(tx,draft.userId);if(user.email!==draft.email)throw new AssistantError("Email user đã thay đổi. Hãy chuẩn bị và duyệt lại.",409);
 const job:BenAccessJob={draft,approvedBy:actor.id,approvedAt:new Date().toISOString(),status:"QUEUED",attempts:0,retryAt:new Date().toISOString()};
 const next={...s,benAccessJob:job};delete next.benAccessDraft;
 next.messages=[...next.messages,{id:randomUUID(),role:"assistant",text:`Đã nhận xác nhận cấp quyền Ben cho ${draft.email}. Đang chờ hệ thống kiểm tra và thực hiện; chưa báo hoàn tất.`,requiredPermissions:[],adminOnly:true}];
 await tx.customerAssistantConversation.update({where:{id:row.id},data:{state:json(next),status:"NEEDS_INFO"}});
}

/** Durable outbox in the owned conversation state, drained on the existing authenticated worker poll. */
export async function drainBenAccessJobs(){
 for(let index=0;index<2;index++){
  const claimed=await prisma.$transaction(async tx=>{
   const rows=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "CustomerAssistantConversation" WHERE
    ("state"->'benAccessJob'->>'status') IN ('QUEUED','PROCESSING') AND (("state"->'benAccessJob'->>'status'='QUEUED' AND ("state"->'benAccessJob'->>'retryAt')::timestamptz<=now())
    OR ("state"->'benAccessJob'->>'status'='PROCESSING' AND ("state"->'benAccessJob'->>'leaseUntil')::timestamptz<=now()))
    ORDER BY "updatedAt" LIMIT 1 FOR UPDATE SKIP LOCKED`;
   if(!rows[0])return null;const row=await tx.customerAssistantConversation.findUniqueOrThrow({where:{id:rows[0].id}}),s=row.state as unknown as AssistantState,job=s.benAccessJob!;
   benAccessDraftSchema.parse(job.draft);
   if(job.attempts>=3){job.status="FAILED";job.error="Chưa xác nhận được kết quả sau các lần thử. Kiểm tra quyền hiện có trước khi chuẩn bị lại.";delete job.lease;delete job.leaseUntil;s.benAccessAudit=[...(s.benAccessAudit||[]),{...job}];await tx.customerAssistantConversation.update({where:{id:row.id},data:{state:json(s)}});return null;}
   job.status="PROCESSING";job.attempts++;job.lease=randomUUID();job.leaseUntil=new Date(Date.now()+90000).toISOString();
   await tx.customerAssistantConversation.update({where:{id:row.id},data:{state:json(s)}});return {conversationId:row.id,ownerId:row.ownerId,job};
  });
  if(!claimed)return;
  const {job}=claimed;let policyId:string|undefined,error:string|undefined,cancelled=false;
  try{
   const actor=await assistantActor(prisma,claimed.ownerId);admin(actor);if(actor.id!==job.approvedBy)throw new AssistantError("Người duyệt không còn khớp tài khoản yêu cầu.",403);
   const user=await target(prisma,job.draft.userId);if(user.email!==job.draft.email||Date.parse(job.draft.expiresAt)<=Date.now())throw new AssistantError("Email hoặc thời hạn duyệt đã thay đổi. Cần duyệt lại.",409);
   policyId=await benAccessCloudflare().grant(user.id,user.email,job.draft.snapshot,async()=>{
    const fresh=await assistantActor(prisma,claimed.ownerId);admin(fresh);const currentUser=await target(prisma,job.draft.userId);
    const current=await prisma.customerAssistantConversation.findUniqueOrThrow({where:{id:claimed.conversationId},select:{state:true}});const held=(current.state as unknown as AssistantState).benAccessJob;
    if(fresh.id!==job.approvedBy||currentUser.email!==job.draft.email||Date.parse(job.draft.expiresAt)<=Date.now()||!held||held.lease!==job.lease||held.status!=="PROCESSING"||Date.parse(held.leaseUntil||"")-Date.now()<10000)throw new AssistantError("Quyền, email hoặc lượt xử lý đã thay đổi. Cần kiểm tra lại yêu cầu.",409);
   });
  }catch(failure){cancelled=failure instanceof AssistantError;error=failure instanceof AssistantError||failure instanceof BenAccessError?failure.message:"Chưa xác nhận được kết quả cấp quyền Ben.";}
  await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "CustomerAssistantConversation" WHERE "id"=${claimed.conversationId} FOR UPDATE`;
   const row=await tx.customerAssistantConversation.findUniqueOrThrow({where:{id:claimed.conversationId}}),s=row.state as unknown as AssistantState,current=s.benAccessJob;
   if(!current||current.draft.requestId!==job.draft.requestId||current.lease!==job.lease)return;
   current.policyId=policyId;current.error=error;delete current.lease;delete current.leaseUntil;
   current.status=policyId?"SUCCEEDED":cancelled?"CANCELLED":current.attempts<3?"QUEUED":"FAILED";current.retryAt=new Date(Date.now()+30000*current.attempts).toISOString();
   if(current.status!=="QUEUED"){
    s.benAccessAudit=[...(s.benAccessAudit||[]),{...current}];
    s.messages=[...s.messages,{id:randomUUID(),role:"assistant",text:policyId?`Đã xác nhận quyền truy cập ${BEN_ACCESS_HOST} cho ${job.draft.email}. Quyền nghiệp vụ trong hệ thống giữ nguyên.`:`Chưa hoàn tất cấp quyền Ben cho ${job.draft.email}. ${error} Không tự thay đổi các quyền khác.`,requiredPermissions:[],adminOnly:true}];
   }
   await tx.customerAssistantConversation.update({where:{id:row.id},data:{state:json(s)}});
  });
 }
}

export async function privateBenAccessReview(conversationId:string,userId:string,sourceRequestId:string):Promise<BenAccessChatReviewData|null>{
 const actor=await assistantActor(prisma,userId);if(!actor.admin)return null;
 const row=await prisma.customerAssistantConversation.findFirst({where:{id:conversationId,ownerId:userId}});if(!row)return null;
 const s=row.state as unknown as AssistantState;
 const draft=s.benAccessDraft?.sourceMessageId===sourceRequestId&&s.benAccessDraft.revision===row.revision?s.benAccessDraft:undefined;
 const job=s.benAccessJob?.draft.sourceMessageId===sourceRequestId?s.benAccessJob:undefined;
 if(!draft&&!job)return null;const review=currentReview(s,row.revision,row.status,!!row.approvedAt,row.plan);
 return {conversationId,...(draft?{draft}:{}),...(job?{job:{...job,lease:undefined,leaseUntil:undefined}}:{}),...(review?.kind==="ben-access"?{review:{kind:review.kind,token:review.token,revision:review.revision}}:{})};
}
