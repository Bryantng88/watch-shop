import type { DB } from "@/server/db/client";
import { assertChatStaff, ChatError, type ChatActor } from "./chat-access";

/** Resolve current rights from the database, never from a stale client/worker snapshot. */
export async function chatGroupRights(db: DB, actor: ChatActor) {
  await assertChatStaff(db, actor);
  const user = await db.user.findUniqueOrThrow({where:{id:actor.id},select:{chatGroupManage:true,roles:{select:{name:true}}}});
  const admin = user.roles.some(role=>role.name==="ADMIN");
  return {admin, canCreate:admin || user.chatGroupManage};
}
export function mayManageChatGroup(rights:{admin:boolean;canCreate:boolean}, creatorId:string|null, actorId:string) {
  return rights.admin || (rights.canCreate && creatorId===actorId);
}
export async function assertChatGroupManager(db:DB, actor:ChatActor, creatorId:string|null) {
  const rights=await chatGroupRights(db,actor);
  if(!mayManageChatGroup(rights,creatorId,actor.id))throw new ChatError("Bạn chỉ được quản lý nhóm mình tạo khi được cấp quyền.",403);
  return rights;
}
