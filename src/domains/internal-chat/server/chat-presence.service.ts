import type {DB} from "@/server/db/client";
import {assertChatStaff,type ChatActor} from "./chat-access";
export async function recordChatActivity(db:DB,actor:ChatActor,now=new Date()) {
  await assertChatStaff(db,actor);
  // One write per user/minute across devices and tabs; timestamps come from the server.
  await db.user.updateMany({where:{id:actor.id,isActive:true,OR:[{lastActiveAt:null},{lastActiveAt:{lt:new Date(now.getTime()-60000)}}]},data:{lastActiveAt:now}});
}
