import {getAdminDashboardService} from "../server";
import { prisma } from "@/server/db/client";
import {
  queryAdminDashboardSummary,
} from "@/domains/projection/server/admin-dashboard-summary.projection";
import { ensureProjectionReady,readProjectionSourceFallback } from "@/domains/projection/server/projection-read.service";

export async function getAdminDashboardApplication() {
  const readiness=await ensureProjectionReady(prisma, "admin-dashboard-summary",{bootstrapOnEmpty:false});
  if(!readiness.ready)return readProjectionSourceFallback(prisma,"admin-dashboard-summary",()=>getAdminDashboardService(prisma));
  const projected = await queryAdminDashboardSummary(prisma);
  if (!projected) throw new Error("ADMIN_DASHBOARD_PROJECTION_NOT_READY");
  return projected;
}
