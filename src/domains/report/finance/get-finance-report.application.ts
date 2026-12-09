import { ensureProjectionReady,readProjectionSourceFallback } from "@/domains/projection/server/projection-read.service";
import { prisma } from "@/server/db/client";
import {
  FINANCE_REPORT_PROJECTION_KEY,
  buildFinanceReportProjectionData,
  queryFinanceReportProjection,
} from "./finance-report.projection";

export async function getFinanceReportApplication() {
  const readiness = await ensureProjectionReady(prisma, FINANCE_REPORT_PROJECTION_KEY,{bootstrapOnEmpty:false});
  if (!readiness.ready) return readProjectionSourceFallback(prisma,FINANCE_REPORT_PROJECTION_KEY,()=>buildFinanceReportProjectionData(prisma));
  const report = await queryFinanceReportProjection(prisma);
  if (!report) throw new Error("FINANCE_REPORT_PROJECTION_NOT_READY");
  return report;
}
