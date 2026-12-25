import TechnicianWorkspace from "@/domains/service/client/technician/TechnicianWorkspace";
import { getTechnicianWorkspace } from "@/domains/service/server/technician/technician-workspace.query";
import { technicianSearch } from "@/domains/service/shared/technician-workspace";
import { requirePermission } from "@/server/auth/requirePermission";
import TechnicalCaseWorkspace from "@/domains/service/client/technician/TechnicalCaseWorkspace";
import { technicalCaseSearch } from "@/domains/service/shared/technical-case-search";
export default async function TechnicianPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  // Keep explicit canceled-history links available; the working list shares SR grouping with desktop.
  if (technicianSearch(search).view === "CANCELED") {
    const data = await getTechnicianWorkspace(technicianSearch(search));
    return <TechnicianWorkspace data={data} />;
  }
  await requirePermission("SERVICE_VIEW");
  const initial = technicalCaseSearch(search);
  return <TechnicalCaseWorkspace key={JSON.stringify(initial)} initial={initial} />;
}
