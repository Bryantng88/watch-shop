import { redirect } from "next/navigation";
import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import VendorReconciliationWorkspace from "@/domains/contacts/ui/VendorReconciliationWorkspace";
export const dynamic = "force-dynamic";
export const metadata = { title: "Đối chiếu công nợ đối tác" };
export default async function Page() {
  const user = await getVendorCurrentUser();
  if (!user) redirect("/vendor/login");
  if (!user.reconciliation) redirect("/403");
  return <VendorReconciliationWorkspace />;
}
