import {requirePermission} from "@/server/auth/requirePermission";
import SystemWorkspace from "@/domains/system/client/SystemWorkspace";
import {systemEntries} from "@/domains/shared/ui/navigation/section-navigation";
import {systemHealthOverview} from "@/domains/system/server/system-health.service";
import {SystemHealthClient} from "@/domains/system/client/SystemHealthClient";
export default async function SystemHealthPage(){
 const user=await requirePermission("SYSTEM_JOB_VIEW");
 return <SystemWorkspace entries={systemEntries(user)} selected="/admin/system/health"><SystemHealthClient userId={user.id} initialData={await systemHealthOverview(user)}/></SystemWorkspace>;
}
