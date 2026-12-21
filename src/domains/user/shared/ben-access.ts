import type {ReviewBinding} from "@/domains/ai-assistant/review-approval";
import {z} from "zod";
import {accountEmailInput} from "./login-identity";
export const BEN_ACCESS_HOST="ben.vinticwatches.vn";
// Existing accounts may retain CUIDs; new accounts use UUIDs. Neither is authority:
// preparation still requires a unique directory match and current Admin checks.
const benAccessUserId=z.union([z.string().uuid(),z.string().regex(/^c[a-z0-9]{24}$/)]);
export const benAccessIntent=z.object({intent:z.literal("GRANT_BEN_ACCESS"),sourceMessageId:z.string().uuid(),userId:benAccessUserId}).strict();
export const benAccessDraftSchema=z.object({requestId:z.string().uuid(),revision:z.number().int().positive(),sourceMessageId:z.string().uuid(),userId:benAccessUserId,name:z.string().max(200),email:accountEmailInput,hostname:z.literal(BEN_ACCESS_HOST),snapshot:z.string().regex(/^[a-f0-9]{64}$/),expiresAt:z.string().datetime()}).strict();
export type BenAccessDraft=z.infer<typeof benAccessDraftSchema>;
export type BenAccessJob={draft:BenAccessDraft;approvedBy:string;approvedAt:string;status:"QUEUED"|"PROCESSING"|"SUCCEEDED"|"FAILED"|"CANCELLED";attempts:number;retryAt:string;lease?:string;leaseUntil?:string;policyId?:string;error?:string};
export function benAccessConfigured(env:Readonly<Record<string,string|undefined>>=process.env){return env.BEN_ACCESS_ENABLED==="1"&&/^[a-f0-9]{32}$/i.test(env.BEN_ACCESS_ACCOUNT_ID||"")&&z.uuid().safeParse(env.BEN_ACCESS_APPLICATION_ID).success&&z.uuid().safeParse(env.BEN_ACCESS_TEMPLATE_POLICY_ID).success&&(env.BEN_ACCESS_API_TOKEN?.length||0)>=20;}

export type BenAccessChatReviewData={conversationId:string;draft?:BenAccessDraft;job?:BenAccessJob;review?:ReviewBinding};
