import type {DB} from "@/server/db/client";

/** Display fallback only: never guesses between multiple active technicians. */
export async function currentInternalTechnician(db:DB){
 const users=await db.user.findMany({where:{isActive:true,roles:{some:{name:"TECHNICIAN"}}},take:2,select:{id:true,name:true,avatarUrl:true}});
 return users.length===1?users[0]:null;
}

/** The authenticated caller is supplied by the owning command boundary. */
export async function operatingTechnicianId(db:DB,actorId?:string|null){
 if(!actorId)return undefined;
 const user=await db.user.findFirst({where:{id:actorId,isActive:true,roles:{some:{name:"TECHNICIAN"}}},select:{id:true}});
 return user?.id;
}
