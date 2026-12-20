import { NextResponse } from "next/server";
import { getCurrentUserPermissions } from "@/server/auth/requirePermission";
import { prisma } from "@/server/db/client";
import { personalWorkListAccessWhere } from "@/domains/personal-work/server/personal-work-access";
import { technicianStageWhere } from "@/domains/service/server/technician/technician-workspace.query";
import { ensureProjectionReady } from "@/domains/projection/server/projection-read.service";
import { queryMediaOperationBoardProjection } from "@/domains/projection/server/media-operation-board.projection";
export const runtime = "nodejs";
const headers = {"Cache-Control":"private, no-store",Vary:"Cookie"};
export async function GET() {
  const {user,permissions} = await getCurrentUserPermissions();
  if (!user) return NextResponse.json({error:"UNAUTHENTICATED"},{status:401,headers});
  const allowed = (code:string) => user.roles.includes("ADMIN") || permissions.includes(code);
  const work = async () => prisma.taskItem.count({where:{AND:[personalWorkListAccessWhere(user.id),{status:"TODO",isDone:false,OR:[{workTypeId:null},{workTypeId:{not:"EVENT"}}]}]}});
  const technical = async () => prisma.technicalIssue.count({where:{AND:[technicianStageWhere("ACTIVE"),{expectedCompletionAt:{lt:new Date()}}]}});
  const media = async () => {
    const projection = await ensureProjectionReady(prisma,"media-operation-board");
    if (!projection.ready) throw new Error("MEDIA_WORKSPACE_UNAVAILABLE");
    const result = await queryMediaOperationBoardProjection(prisma,{page:1,pageSize:1,doneRetentionDays:null});
    return (["PHOTOGRAPHY","MEDIA_PROCESSING","PUBLISH"] as const).reduce((sum,key)=>sum+(result.totals.get(key)||0),0);
  };
  // Each count uses its workspace's existing visibility policy. A failed source
  // stays unknown; it must not masquerade as a cleared queue or block other tabs.
  const sources = [["work",allowed("TASK_VIEW"),work],["technical",allowed("SERVICE_VIEW"),technical],["media",allowed("TASK_VIEW"),media]] as const;
  const results = await Promise.allSettled(sources.map(([,canRead,read])=>canRead?read():Promise.resolve(null)));
  const counts = Object.fromEntries(sources.map(([key],index)=>{const result=results[index];return [key,result.status==="fulfilled"?result.value:null];}));
  return NextResponse.json({counts},{headers});
}
