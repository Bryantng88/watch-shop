import { requirePermission } from "@/server/auth/requirePermission";
import { getStaffVendorReport } from "@/domains/service/server/vendor-portal/vendor-review.service";
import VendorReportReview from "@/domains/service/ui/vendor-portal/VendorReportReview";
import { AdminPageCanvas, AdminPageHeader } from "@/domains/shared/ui/admin-design-contract";

export const dynamic = "force-dynamic";
export default async function VendorReportReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("SERVICE_UPDATE");
  const { id } = await params;
  const data = await getStaffVendorReport(user.id, id);
  return <AdminPageCanvas><AdminPageHeader title="Nghiệm thu kết quả vendor" description={data.title} /><VendorReportReview issueId={id} /></AdminPageCanvas>;
}
