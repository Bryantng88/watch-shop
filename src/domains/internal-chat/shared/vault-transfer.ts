import {z} from "zod";
import { CHAT_ATTACHMENT_LIMIT } from "./chat-limits";
export const vaultTransferIntent=z.object({sourceMessageId:z.string().uuid(),attachmentIds:z.array(z.string().uuid()).min(1).max(CHAT_ATTACHMENT_LIMIT),destination:z.enum(["INLINE","EDIT","COVER"]),segment:z.enum(["MEN","WOMEN","UNISEX"])}).strict();
export const vaultTransferPlan=vaultTransferIntent.extend({reviewKey:z.string().uuid(),status:z.enum(["PREPARED","APPROVED","SUCCEEDED","FAILED"]),sourceKeys:z.array(z.string().regex(/^media\/(men|women|unisex)\/(inline|edit|cover)\/[a-f0-9/-]+\.webp$/i)).max(CHAT_ATTACHMENT_LIMIT).optional()}).strict();
export function readVaultTransfer(value:unknown){const parsed=vaultTransferPlan.safeParse(value);return parsed.success?parsed.data:null;}
export type VaultTransferReview={id:string;reviewKey:string;label:string;location?:string;status:z.infer<typeof vaultTransferPlan>["status"]};
