import { redirect } from "next/navigation";
import { purchaseRequestWorkId } from "@/domains/personal-work/shared/purchase-request-work";
import OperationCoordinationWorkspace from "@/domains/coordination/ui/OperationCoordinationWorkspace";
import { getCoordinationDashboard } from "@/domains/coordination/server/coordination-dashboard.service";
import { requirePermission } from "@/server/auth/requirePermission";
import { prisma } from "@/server/db/client";
import { perfLog, perfNow, perfStep } from "@/lib/server-perf";
import { getSpaceViewConfig } from "@/domains/space-management/server/space-view.config";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OperationCoordinationPage(props: PageProps) {
  const totalStartedAt = perfNow();
  const searchParams = (await props.searchParams) ?? {};

  const auth = await perfStep("coordination-operation-page", "requirePermission", () =>
    requirePermission("TASK_VIEW"),
  );
  if(first(searchParams.view)==="purchase-request-operation-flow") {
    const reference=first(searchParams.flowQuery)?.trim();
    const source=reference?await prisma.purchaseRequest.findUnique({where:{reference},select:{id:true}}):null;
    redirect(source?`/admin/personal-work?item=${purchaseRequestWorkId(source.id)}`:"/admin/personal-work?view=list");
  }
  const modeKey = first(searchParams.view) ?? null;
  const viewConfig = getSpaceViewConfig("OPERATION");
  const effectiveModeKey = viewConfig.modes.some((mode) => mode.key === modeKey)
    ? modeKey
    : viewConfig.defaultModeKey;
  const effectiveMode = viewConfig.modes.find((mode) => mode.key === effectiveModeKey);
  const serverIncludesFlowItems =
    Boolean(effectiveMode?.coreFlowKey) &&
    effectiveModeKey !== "technical-issue-flow" &&
    effectiveModeKey !== "media-production-flow";

  const data = await perfStep(
      "coordination-operation-page",
      "getCoordinationDashboard",
      () => getCoordinationDashboard({
        context: "OPERATION",
        db: prisma,
        date: first(searchParams.date) ?? null,
        modeKey: effectiveModeKey,
        flowStageKey: first(searchParams.flowStage) ?? null,
        flowPage: Number(first(searchParams.flowPage) ?? 1),
        flowPageSize: Number(first(searchParams.flowPageSize) ?? 20),
        flowQuery: first(searchParams.flowQuery) ?? null,
        flowStatus: first(searchParams.flowStatus) ?? null,
        flowPaymentStatus: first(searchParams.flowPaymentStatus) ?? null,
        flowPaymentType: first(searchParams.flowPaymentType) ?? null,
        flowPaymentDirection: first(searchParams.flowPaymentDirection) ?? null,
        flowSort: first(searchParams.flowSort) ?? null,
        includeDashboardDetails: false,
        includeManagementDetails: false,
        // The technical list/board owns its row/count requests. Do not block
        // page entry on workspace aggregate reads or read-model repairs.
        includeWorkspaceSummaries: effectiveModeKey !== "technical-issue-flow",
        // The TI board has its own paginated client request. Keeping it out of
        // the page payload avoids blocking the entire route on the heaviest query.
        includeTechnicalBoard: false,
        includeFlowItems: serverIncludesFlowItems,
        auth,
      }),
    );

  perfLog("coordination-operation-page", "totalBeforeRender", totalStartedAt);

  return (
    <OperationCoordinationWorkspace
      data={data}
      serverIncludesFlowItems={serverIncludesFlowItems}
    />
  );
}

