import { prisma, type DB } from "@/server/db/client";
import {
  claimProjectionDeliveryByKey,
  claimProjectionDeliveries,
  markProjectionDeliveryFailed,
  markProjectionDeliverySucceeded,
  projectionDeliveryContext,
  type ProjectionEventDeliveryRow,
} from "./projection-delivery.repo";
import { buildProjectionBatch } from "./projection-batch";
import { listProjectionBuildersForEvent } from "./projection.registry";
import { runProjectionBuildersForEvent } from "./projection.runner";


export async function processProjectionDelivery(
  idempotencyKey: string,
  input?: { db?: DB },
) {
  const db = input?.db ?? prisma;
  const row = await claimProjectionDeliveryByKey(db, idempotencyKey);

  if (!row) {
    return { claimed: false as const, result: null };
  }

  // Drain other ready events too, so after-commit delivery benefits from the
  // same summary batching as periodic maintenance. Blocked events are not claimed.
  const additional=await claimProjectionDeliveries(db,{limit:19});
  const results=await processClaimedBatch(db,[row,...additional],4);
  return {claimed:true as const,result:results.find(result=>result.id===row.id)!};
}

async function processClaimedBatch(db:DB,rows:ProjectionEventDeliveryRow[],concurrency:number){
  const failures=await buildProjectionBatch(rows,{
    concurrency,
    summaryKeys:row=>listProjectionBuildersForEvent(row).filter(builder=>builder.batchAcrossEvents).map(builder=>builder.key),
    build:async(row,options)=>{
      const result=await runProjectionBuildersForEvent(db,projectionDeliveryContext(row),options);
      if(!result.ok)throw new Error(result.builders.find(builder=>!builder.ok)?.error??result.reason??"PROJECTION_BUILDERS_FAILED");
    },
  });
  const results: Array<{ok:boolean;id:string;eventKey:string;error?:string}> = [];
  for(const row of rows){
    if(failures.has(row)){
      const error=failures.get(row);
      await markProjectionDeliveryFailed(db,row.idempotencyKey,error);
      results.push({ok:false,id:row.id,eventKey:row.eventKey,error:error instanceof Error?error.message:String(error)});
    }else{
      await markProjectionDeliverySucceeded(db,row.idempotencyKey);
      results.push({ok:true,id:row.id,eventKey:row.eventKey});
    }
  }

  return results;
}

export async function processPendingProjectionDeliveries(input?: {
  db?: DB;
  limit?: number;
  concurrency?: number;
}) {
  const db=input?.db??prisma;
  const rows=await claimProjectionDeliveries(db,{limit:input?.limit??20});
  const concurrency=Math.max(1,Math.min(8,Math.trunc(input?.concurrency??4)));
  const results=await processClaimedBatch(db,rows,concurrency);
  return {
    claimed: rows.length,
    succeeded: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
    results,
  };
}
