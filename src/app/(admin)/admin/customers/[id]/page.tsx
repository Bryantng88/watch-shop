import { resolveAcquisitionListScope } from "@/domains/acquisition/server/acquisition-access.service";
import { notFound } from "next/navigation";
import { requirePermission } from "@/server/auth/requirePermission";
import { PERMISSIONS } from "@/constants/permissions";
import { contactAccess, customerOrdersAccess } from "@/domains/contacts/shared/contact-access";
import { getCustomerDetail } from "@/domains/contacts/server/customer-detail.service";
import CustomerDetail from "@/domains/contacts/client/CustomerDetail";

export const metadata = {title: "Chi tiết khách hàng · Danh bạ"};
export default async function CustomerDetailPage({params}: {params: Promise<{id: string}>}) {
  const user = await requirePermission(PERMISSIONS.CUSTOMER_VIEW);
  const {id} = await params;
  if (!id.trim() || id.length > 100) notFound();
  const canReadOrders = customerOrdersAccess(user);
  const customer = await getCustomerDetail(id, canReadOrders);
  if (!customer) notFound();
  return <CustomerDetail canReadAcquisitions={Boolean(user.roles?.includes("ADMIN") || resolveAcquisitionListScope(user.permissions)!=="NONE")} customer={customer} canUpdate={contactAccess(user,"customers").update} canReadOrders={canReadOrders}/>;
}
