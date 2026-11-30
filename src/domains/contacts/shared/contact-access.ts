import { PERMISSIONS as P } from "@/constants/permissions";
import type { ContactKind } from "./contact-directory";
import type { VendorReadScope } from "./contact-directory";
export const VENDOR_READ_PERMISSIONS = [P.SERVICE_VIEW, P.ACQUISITION_VIEW_ALL, P.WATCH_ACQUISITION_VIEW, P.ACCESSORY_ACQUISITION_VIEW, P.PRODUCT_VIEW] as const;
type User = { roles?: string[]; permissions: string[] };
export function contactAccess(user: User, kind: ContactKind) {
  const admin = user.roles?.includes("ADMIN") ?? false;
  return {
    read: admin || (kind === "customers" ? user.permissions.includes(P.CUSTOMER_VIEW) : VENDOR_READ_PERMISSIONS.some(p => user.permissions.includes(p))),
    // No vendor-management permission exists yet. Do not turn acquisition/product
    // read access into permission to edit the canonical vendor directory.
    create: admin || (kind === "customers" && user.permissions.includes(P.CUSTOMER_CREATE)),
    update: admin || (kind === "customers" && user.permissions.includes(P.CUSTOMER_UPDATE)),
  };
}

/** Contact visibility does not grant visibility of sales records. */
export function customerOrdersAccess(user: User) {
  return contactAccess(user, "customers").read && (Boolean(user.roles?.includes("ADMIN")) || user.permissions.includes(P.ORDER_VIEW));
}

/** Financial reads preserve both the existing owner scope and PAYMENT_VIEW. */
export function vendorTransactionsAccess(user: User): VendorReadScope | null {
  const admin=Boolean(user.roles?.includes("ADMIN"));
  const acqFinance=admin||user.permissions.includes(P.PAYMENT_VIEW_ALL)||user.permissions.includes(P.ACQUISITION_PAYMENT_VIEW);
  const watch=user.permissions.includes(P.WATCH_ACQUISITION_VIEW),accessory=user.permissions.includes(P.ACCESSORY_ACQUISITION_VIEW);
  const acquisitions=!acqFinance?"none":admin||user.permissions.includes(P.ACQUISITION_VIEW_ALL)?"all":watch&&accessory?"inventory":watch?"watch":accessory?"accessory":"none";
  const services=admin||((user.permissions.includes(P.PAYMENT_VIEW_ALL)||user.permissions.includes(P.SERVICE_PAYMENT_VIEW))&&user.permissions.includes(P.SERVICE_VIEW));
  return acquisitions!=="none"||services ? {acquisitions,services} : null;
}
