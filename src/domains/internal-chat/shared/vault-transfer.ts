import {z} from "zod";
export const vaultTransferIntent=z.object({sourceMessageId:z.string().uuid(),attachmentIds:z.array(z.string().uuid()).min(1).max(4),destination:z.enum(["INLINE","EDIT","COVER"]),segment:z.enum(["MEN","WOMEN","UNISEX"])}).strict();
export const vaultTransferPlan=vaultTransferIntent.extend({reviewKey:z.string().uuid(),status:z.enum(["PREPARED","APPROVED","SUCCEEDED","FAILED"])}).strict();
export function readVaultTransfer(value:unknown){const parsed=vaultTransferPlan.safeParse(value);return parsed.success?parsed.data:null;}
export type VaultTransferReview={id:string;reviewKey:string;label:string;status:z.infer<typeof vaultTransferPlan>["status"]};
