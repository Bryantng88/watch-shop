import VendorTechnicalAccountPanel from "@/domains/service/ui/vendor-portal/VendorTechnicalAccountPanel";
import { notFound } from "next/navigation";
import { requireAnyPermission } from "@/server/auth/requirePermission";
import { contactAccess, vendorTransactionsAccess, VENDOR_READ_PERMISSIONS } from "@/domains/contacts/shared/contact-access";
import { getVendorDetail } from "@/domains/contacts/server/vendor-transactions.service";
import CustomerDetail from "@/domains/contacts/client/CustomerDetail";
export const metadata={title:"Chi tiết nhà cung cấp · Danh bạ"};
export default async function VendorDetailPage({params}:{params:Promise<{id:string}>}) {
  const user=await requireAnyPermission(VENDOR_READ_PERMISSIONS);
  const {id}=await params;
  if(!id.trim()||id.length>100)notFound();
  const canReadOrders=Boolean(vendorTransactionsAccess(user)),canUpdate=contactAccess(user,"vendors").update;
  const vendor=await getVendorDetail(id,canReadOrders,canUpdate);
  if(!vendor)notFound();
  const canManageTechnicalAccount=user.roles.includes("ADMIN") || user.permissions.includes("USER_MANAGE") && user.permissions.includes("SERVICE_UPDATE");
  return <CustomerDetail customer={vendor} kind="vendors" canUpdate={canUpdate} canReadOrders={canReadOrders} technicalAccount={canManageTechnicalAccount?<VendorTechnicalAccountPanel vendorId={id}/>:undefined}/>;
}
