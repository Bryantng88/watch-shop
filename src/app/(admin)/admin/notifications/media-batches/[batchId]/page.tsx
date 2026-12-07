import Link from "next/link";
import { notFound } from "next/navigation";
import { PERMISSIONS } from "@/constants/permissions";
import { requirePermission } from "@/server/auth/requirePermission";
import { getMediaInboxBatch } from "@/domains/notification/server/media-batch-detail.service";
import { AdminPageCanvas, AdminPageHeader, AdminAnchorAction, ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";

export const dynamic = "force-dynamic";

export default async function MediaInboxBatchPage({ params }: { params: Promise<{ batchId: string }> }) {
  const user = await requirePermission(PERMISSIONS.MEDIA_VIEW);
  const { batchId } = await params;
  const watches = await getMediaInboxBatch(user.id, batchId);
  if (!watches.length) notFound();
  return <AdminPageCanvas>
    <AdminPageHeader title="Watch trong đợt Media" description={`${watches.length} watch liên quan đến thông báo của bạn. Danh sách được bổ sung khi đợt xử lý tiếp tục.`} meta={<AdminAnchorAction variant="secondary" density="compact" href={`/admin/notifications/media-batches/${encodeURIComponent(batchId)}`}>Tải lại</AdminAnchorAction>} />
    <ul className="m-0 list-none divide-y divide-slate-100 p-0">
      {watches.map(watch => <li key={watch.id} className="py-3">
        <Link href={`/admin/watches/${encodeURIComponent(watch.productId)}`} className="text-sm font-semibold text-blue-700">{watch.product.title}</Link>
        <p className={ADMIN_UI.metadata}>{watch.product.sku || "Chưa có SKU"}</p>
      </li>)}
    </ul>
  </AdminPageCanvas>;
}
