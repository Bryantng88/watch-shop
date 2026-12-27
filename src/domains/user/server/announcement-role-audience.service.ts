import type {DB} from "@/server/db/client";
import {roleDisplayName} from "@/domains/shared/identity/role-presentation";
export async function listAnnouncementRoleGroups(db:DB,userId:string){
 const users=await db.user.findMany({where:{isActive:true,customer:{is:null},vendorTechnicalAccount:{is:null},OR:[{roles:{some:{name:"ADMIN"}}},{roles:{some:{permissions:{some:{code:"TASK_VIEW"}}}}}]},select:{id:true,roles:{select:{name:true}}},take:501});
 if(users.length>500)throw new Error("Danh sách nhân sự quá lớn để chọn nhóm một lần.");
 const groups=new Map<string,string[]>();for(const user of users)for(const role of user.roles){const ids=groups.get(role.name)||[];if(user.id!==userId)ids.push(user.id);groups.set(role.name,ids);}
 return [...groups].map(([name,userIds])=>({key:`ROLE:${name}`,label:roleDisplayName(name,"Vai trò khác"),kind:"ROLE" as const,userIds})).sort((a,b)=>a.label.localeCompare(b.label,"vi")||a.key.localeCompare(b.key));
}
