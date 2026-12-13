import { hasVendorTechnicalRole } from "./vendor-business-roles";
export const VENDOR_RECONCILIATION_PERMISSION = "VENDOR_RECONCILIATION_ACCESS";
type Role = { permissions: { code: string }[] };
type Account = {
  isActive: boolean;
  reconciliationEnabled?: boolean;
  vendor: { isActive: boolean; role: string; businessRoles?: string[] };
};
export function vendorPortalCapabilities(
  account: Account | null | undefined,
  roles: Role[],
  active = true,
) {
  const enabled = active && !!account?.isActive && !!account.vendor.isActive;
  const permissions = new Set(
    roles.flatMap((role) => role.permissions.map((p) => p.code)),
  );
  return {
    technical:
      enabled &&
      hasVendorTechnicalRole(account!.vendor) &&
      permissions.has("VENDOR_TECHNICAL_ACCESS"),
    reconciliation:
      enabled &&
      account?.reconciliationEnabled === true &&
      permissions.has(VENDOR_RECONCILIATION_PERMISSION),
  };
}
export function vendorPortalHome(access: {
  technical: boolean;
  reconciliation: boolean;
}): "/vendor/technical" | "/vendor/reconciliation" {
  return access.technical ? "/vendor/technical" : "/vendor/reconciliation";
}
