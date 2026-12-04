import {redirect} from "next/navigation";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import NotificationCenter from "@/domains/notification/ui/NotificationCenter";
export default async function NotificationsPage(){const user=await getCurrentUser();if(!user)redirect("/login");return <NotificationCenter userId={user.id}/>;}
