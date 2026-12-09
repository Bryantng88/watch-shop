import { redirect } from "next/navigation";
import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import { prisma } from "@/server/db/client";
import { requireVendorPortalAccount, VendorPortalError } from "@/domains/service/server/vendor-portal/vendor-portal-access";

export default async function VendorTechnicalLayout({ children }: { children: React.ReactNode }) {
  const user = await getVendorCurrentUser();
  if (!user) redirect("/vendor/login");
  try { await requireVendorPortalAccount(prisma, user.id); }
  catch (error) { if (error instanceof VendorPortalError) redirect("/403"); throw error; }
  return children;
}
