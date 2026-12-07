import { redirect } from "next/navigation";
import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import { prisma } from "@/server/db/client";
import { requireVendorPortalAccount, VendorPortalError } from "@/domains/service/server/vendor-portal/vendor-portal-access";
import { AdminButtonProvider } from "@/domains/shared/ui/admin-design-contract/AdminButton";

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const user = await getVendorCurrentUser();
  if (!user) redirect("/login");
  try { await requireVendorPortalAccount(prisma, user.id); }
  catch (error) { if (error instanceof VendorPortalError) redirect("/403"); throw error; }
  return <AdminButtonProvider>{children}</AdminButtonProvider>;
}
