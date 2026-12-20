import {z} from "zod";
import {prisma} from "@/server/db/client";
import {assertChatAdmin,type ChatActor} from "./chat-access";
export const collaborationPolicyInput=z.object({manageGroups:z.boolean(),quotaMb:z.number().int().min(0).max(1048576)}).strict();
export async function userCollaborationChanges(raw:unknown,actor:ChatActor) {
 if(raw===undefined)return {};
 await assertChatAdmin(prisma,actor);
 const input=collaborationPolicyInput.parse(raw);
 return {chatGroupManage:input.manageGroups,personalStorageQuotaBytes:BigInt(input.quotaMb)*BigInt(1024*1024)};
}
