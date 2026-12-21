import { vendorPortalCapabilities } from "@/domains/vendor/shared/vendor-portal-capabilities";
import { cookies } from "next/headers";
import { cache } from "react";
import {resolveAuthSession} from "./device-session";
import { findUserById } from "@/app/(admin)/admin/auth/_server/auth.repo";

/** Vendor sessions have a different cookie and signature purpose and never enter staff auth helpers. */
export const getVendorCurrentUser = cache(async function getVendorCurrentUser() {
  const session = await resolveAuthSession(await cookies(),"VENDOR");
  if (!session) return null;
  const user = await findUserById(session.userId);
  const account = user?.vendorTechnicalAccount;
  const access = vendorPortalCapabilities(account, user?.roles ?? [], user?.isActive ?? false);
  if (!user || !account || (!access.technical && !access.reconciliation)) return null;
  return { id: user.id, name: user.name, vendorId: account.vendorId, ...access };
});
