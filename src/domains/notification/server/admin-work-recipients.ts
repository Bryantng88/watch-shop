import type {DB} from "@/server/db/client";
export async function adminWorkRecipients(db:DB){
 const users=await db.user.findMany({where:{isActive:true,roles:{some:{name:"ADMIN"}}},select:{id:true}});
 return users.map(user=>user.id);
}
