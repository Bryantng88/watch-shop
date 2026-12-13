import {randomUUID} from "node:crypto";
import {prisma} from "@/server/db/client";
type Job={userId:string;taskItemId:string;revision:number;attempts:number;leaseToken:string};
/** Invoked by the request after() fast path AND projection-maintenance recovery. */
export async function processPersonalCalendarSync(limit=4, dependencies: {
  db?: typeof prisma;
  sync?: (userId:string,taskItemId:string)=>Promise<unknown>;
  remove?: (userId:string,taskItemId:string)=>Promise<unknown>;
} = {}) {
  const db=dependencies.db ?? prisma;
  const token=randomUUID();
  const jobs=await db.$queryRaw<Job[]>`
    WITH candidates AS (
      SELECT "userId","taskItemId" FROM "PersonalCalendarSyncDelivery"
      WHERE "attempts"<8 AND "nextAttemptAt"<=CURRENT_TIMESTAMP
        AND ("leaseUntil" IS NULL OR "leaseUntil"<CURRENT_TIMESTAMP)
      ORDER BY "nextAttemptAt" LIMIT ${Math.max(1,Math.min(4,limit))} FOR UPDATE SKIP LOCKED
    ) UPDATE "PersonalCalendarSyncDelivery" d SET "leaseToken"=${token},
      "leaseUntil"=CURRENT_TIMESTAMP+INTERVAL '180 seconds'
      FROM candidates c WHERE d."userId"=c."userId" AND d."taskItemId"=c."taskItemId"
      RETURNING d."userId",d."taskItemId",d."revision",d."attempts",d."leaseToken"
  `;
  let succeeded=0,failed=0;
  // Claim <=4, execute <=2; Google calls are always outside database locks.
  for(let offset=0;offset<jobs.length;offset+=2) await Promise.all(jobs.slice(offset,offset+2).map(async job=>{
    const where={userId:job.userId,taskItemId:job.taskItemId,leaseToken:job.leaseToken};
    try {
      const task=await db.taskItem.findUnique({where:{id:job.taskItemId},select:{status:true,dueAt:true}});
      const google=dependencies.sync && dependencies.remove ? null : await import("./google-calendar.service");
      const sync=dependencies.sync ?? google!.syncPersonalTaskToGoogleIfLinked;
      const remove=dependencies.remove ?? google!.deletePersonalTaskFromGoogle;
      if(!task || task.status==="CANCELLED" || !task.dueAt)await remove(job.userId,job.taskItemId);
      else await sync(job.userId,job.taskItemId);
      await db.personalCalendarSyncDelivery.deleteMany({where:{...where,revision:job.revision}});
      // A newer mutation while Google was running survives and becomes immediately eligible.
      await db.personalCalendarSyncDelivery.updateMany({where,data:{leaseToken:null,leaseUntil:null}});
      succeeded++;
    } catch {
      const attempts=job.attempts+1;
      await db.personalCalendarSyncDelivery.updateMany({where:{...where,revision:job.revision},data:{
        attempts,lastErrorCode:"CALENDAR_SYNC_FAILED",nextAttemptAt:new Date(Date.now()+Math.min(3600,30*2**job.attempts)*1000),leaseToken:null,leaseUntil:null,
      }});
      await db.personalCalendarSyncDelivery.updateMany({where,data:{leaseToken:null,leaseUntil:null}});
      failed++;
    }
  }));
  const dead=await db.personalCalendarSyncDelivery.count({where:{attempts:{gte:8}}});
  if(failed||dead)console.warn("[calendar-sync-outbox]",{failed,dead});
  return {claimed:jobs.length,succeeded,failed,dead};
}
