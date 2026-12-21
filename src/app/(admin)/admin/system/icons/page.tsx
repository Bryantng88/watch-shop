import {redirect} from "next/navigation";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import SystemWorkspace from "@/domains/system/client/SystemWorkspace";
import {systemEntries} from "@/domains/shared/ui/navigation/section-navigation";
import {SystemIconLibrary} from "@/domains/shared/ui/icons/SystemIconLibrary";
export default async function SystemIconsPage(){const user=await getCurrentUser();if(!user)redirect("/login");if(!user.roles.includes("ADMIN"))redirect("/admin/system");return <SystemWorkspace entries={systemEntries(user)} selected="/admin/system/icons"><SystemIconLibrary/></SystemWorkspace>;}
