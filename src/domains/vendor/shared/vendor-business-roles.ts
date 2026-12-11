export const VENDOR_BUSINESS_ROLES = ["TRADE", "TECHNICAL", "STRAP"] as const;
export type VendorBusinessRole = typeof VENDOR_BUSINESS_ROLES[number];
export const VENDOR_BUSINESS_ROLE_LABELS: Record<VendorBusinessRole, string> = {
  TRADE: "Mua bán", TECHNICAL: "Kỹ thuật", STRAP: "Dây",
};

/** Empty arrays come from legacy writers; their scalar role remains a compatible fallback. */
export function vendorBusinessRoles(vendor: { businessRoles?: readonly string[]; role?: string }): VendorBusinessRole[] {
  const explicit = VENDOR_BUSINESS_ROLES.filter(role => vendor.businessRoles?.includes(role));
  if (explicit.length) return explicit;
  return vendor.role === "BOTH" ? ["TRADE", "TECHNICAL"] : vendor.role === "SERVICE" ? ["TECHNICAL"] : ["TRADE"];
}
export function vendorBusinessRoleLabel(vendor: Parameters<typeof vendorBusinessRoles>[0]) {
  return vendorBusinessRoles(vendor).map(role => VENDOR_BUSINESS_ROLE_LABELS[role]).join(" · ");
}
/** Keep older procurement/service consumers compatible without treating STRAP as technical work. */
export function legacyVendorRole(roles: readonly VendorBusinessRole[], previousRole?: string): "SUPPLIER" | "SERVICE" | "BOTH" | "PRIVATE_SELLER" {
  if (!roles.includes("TECHNICAL") && previousRole === "PRIVATE_SELLER") return "PRIVATE_SELLER";
  return roles.includes("TECHNICAL") ? roles.some(role => role !== "TECHNICAL") ? "BOTH" : "SERVICE" : "SUPPLIER";
}

/** Business eligibility is separate from the explicit account grant. */
export function hasVendorTechnicalRole(vendor: Parameters<typeof vendorBusinessRoles>[0]) {
  return vendorBusinessRoles(vendor).includes("TECHNICAL");
}
