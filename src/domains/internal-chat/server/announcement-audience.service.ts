import type {DB} from "@/server/db/client";
import {staffWhere} from "./chat-access";
/** Only groups the sender currently belongs to; no messages or group history. */
export async function listAnnouncementChatGroups(db:DB,userId:string){
 const rows=await db.internalChatConversation.findMany({where:{kind:"COMMON",memberships:{some:{userId,leftAt:null}}},select:{id:true,name:true,memberships:{where:{leftAt:null},select:{userId:true}}},orderBy:[{name:"asc"},{id:"asc"}],take:501});
 if(rows.length>500)throw new Error("Có quá nhiều nhóm để tải một lần.");
 const users=await db.user.findMany({where:{...staffWhere,OR:[{roles:{some:{name:"ADMIN"}}},{roles:{some:{permissions:{some:{code:"TASK_VIEW"}}}}}]},select:{id:true}}),eligible=new Set(users.map(user=>user.id));
 return rows.map(row=>({key:`CHAT:${row.id}`,label:row.name||"Nhóm trao đổi",kind:"CHAT" as const,userIds:[...new Set(row.memberships.map(member=>member.userId).filter(id=>eligible.has(id)&&id!==userId))]}));
}
