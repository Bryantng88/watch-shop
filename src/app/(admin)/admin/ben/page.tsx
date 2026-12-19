import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { getCurrentUserPermissions } from "@/server/auth/requirePermission";
import { benChatEntry } from "@/domains/shared/ui/navigation/mobile-business-routes";
export const metadata: Metadata = {
  title: "Ben",
  appleWebApp: { capable: true, title: "Ben", statusBarStyle: "default" },
  icons: { icon: "/ben/icon-192.png", apple: "/ben/apple-touch-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content", themeColor: "#4338ca" };
export default async function BenPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const {user}=await getCurrentUserPermissions();
  if(!user)redirect("/login");
  redirect(benChatEntry(await searchParams));
}
