import {redirect} from "next/navigation";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import SystemWorkspace from "@/domains/system/client/SystemWorkspace";
import {systemEntries} from "@/domains/shared/ui/navigation/section-navigation";
import {policyConsole} from "@/domains/notification/server/policy.service";
import {NotificationPolicyConsole} from "@/domains/notification/ui/NotificationPolicyConsole";
export default async function SystemChannelsPage(){const user=await getCurrentUser();if(!user)redirect("/login");if(!user.roles.includes("ADMIN"))redirect("/admin/system/channels/zalo");return <SystemWorkspace entries={systemEntries(user)} selected="/admin/system/channels"><NotificationPolicyConsole embedded initialData={await policyConsole(user.id)}/></SystemWorkspace>;}
