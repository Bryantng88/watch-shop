import { hasVendorTechnicalRole } from "@/domains/vendor/shared/vendor-business-roles";
import { cookies } from "next/headers";
import { cache } from "react";
import { verifyVendorAuthToken } from "./auth-token";
import { findUserById } from "@/app/(admin)/admin/auth/_server/auth.repo";

/** Vendor sessions have a different cookie and signature purpose and never enter staff auth helpers. */
export const getVendorCurrentUser = cache(async function getVendorCurrentUser() {
  const session = verifyVendorAuthToken((await cookies()).get("vendor_auth_token")?.value);
  if (!session) return null;
  const user = await findUserById(session.userId);
  const account = user?.vendorTechnicalAccount;
  if (!user?.isActive || !account?.isActive || !account.vendor.isActive || !hasVendorTechnicalRole(account.vendor)
    || !user.roles.some(role => role.permissions.some(permission => permission.code === "VENDOR_TECHNICAL_ACCESS"))) return null;
  return { id: user.id, name: user.name, vendorId: account.vendorId };
});
