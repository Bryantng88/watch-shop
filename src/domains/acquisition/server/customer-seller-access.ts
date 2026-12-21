import { PERMISSIONS as P } from "@/constants/permissions";
export function customerSellerAccess(
  user: { roles?: string[]; permissions: string[] },
  input: { customerId?: unknown; newCustomer?: unknown },
) {
  if (!input.customerId && !input.newCustomer) return true;
  return (
    Boolean(user.roles?.includes("ADMIN")) ||
    (user.permissions.includes(P.CUSTOMER_VIEW) &&
      (!input.newCustomer || user.permissions.includes(P.CUSTOMER_CREATE)))
  );
}
