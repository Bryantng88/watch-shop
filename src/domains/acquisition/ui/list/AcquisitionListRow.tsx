"use client";

import { AdminListDateTime } from "@/domains/shared/ui/admin-design-contract/AdminListDateTime";
import { useRouter } from "next/navigation";
import { PaymentAmountSummary, PaymentStatusSignal } from "@/domains/payment/ui/signals";
import { AcquisitionStatusSignal } from "@/domains/acquisition/ui/signals";
import {
    BadgeCheck,
    XCircle
} from "lucide-react";
import RowActionMenu from "@/app/(admin)/admin/__components/RowActionMenu";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";
import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import { useAppProgress } from "@/domains/shared/feedback/AppProgressProvider";
import { postAcquisitions } from "@/domains/acquisition/client/list/post-acquisition.action";

import AcquisitionItemsPreview from "./AcquisitionItemsPreview";
import type { AcquisitionListItem } from "./types";
import { useAdHocWorkRowAction } from "@/domains/task/ui/ad-hoc-work/AdHocWorkRowAction";

type Props = {
    item: AcquisitionListItem;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    onOpenEdit?: (id: string) => void;
    canManage?: boolean;
    canViewFinancials?: boolean;
};

export default function AcquisitionListRow({
    item,
    checked,
    onCheckedChange,
    onOpenEdit,
    canManage = false,
    canViewFinancials = false,
}: Props) {
    const router = useRouter();
    const notify = useNotify();
    const dialog = useAppDialog();
    const progress = useAppProgress();
    const adHocWork = useAdHocWorkRowAction<AcquisitionListItem>((row) => ({
        targetType: "ACQUISITION",
        targetId: row.id,
        title: row.refNo || "Phiếu nhập",
        ref: row.refNo,
        imageUrl: row.detailItems[0]?.imageUrl ?? null,
        href: `/admin/acquisitions/${row.id}/edit`,
    }));

    const posted = String(item.approvalStatus).toUpperCase() === "POSTED";
    const draft = String(item.approvalStatus).toUpperCase() === "DRAFT";
    const selectable = !posted;
    async function handleCancel() {
        const accepted = await dialog.confirm({
            title: "Hủy phiếu nhập",
            message:
                "Phiếu DRAFT sau khi hủy sẽ không còn được chỉnh sửa, duyệt phiếu hoặc tạo payment. Bạn có chắc chắn muốn tiếp tục?",
            confirmText: "Hủy phiếu",
            cancelText: "Giữ lại",
            tone: "danger",
        });

        if (!accepted) return;

        progress.show({
            title: "Đang hủy phiếu nhập",
            message: item.refNo || "Vui lòng chờ trong giây lát",
        });

        try {
            const res = await fetch(`/api/admin/acquisitions/${item.id}/cancel`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            });

            const json = await res.json().catch(() => ({}));

            if (!res.ok) {
                throw new Error(json?.error || "Không thể hủy phiếu nhập");
            }

            notify.success({
                title: "Đã hủy phiếu nhập",
                message: "Phiếu nhập đã được chuyển sang trạng thái hủy.",
            });

            router.refresh();
        } catch (error) {
            notify.error({
                title: "Hủy phiếu thất bại",
                message: error instanceof Error ? error.message : "Có lỗi không xác định",
            });
        } finally {
            progress.hide();
        }
    }
    async function handleApprove() {
        const accepted = await dialog.confirm({
            title: "Duyệt phiếu nhập",
            message:
                "Phiếu sau khi duyệt sẽ cập nhật tồn kho và tạo payment đầu vào. Bạn có chắc chắn muốn tiếp tục?",
            confirmText: "Duyệt phiếu",
            cancelText: "Hủy",
            tone: "warning",
        });

        if (!accepted) return;

        progress.show({
            title: "Đang duyệt phiếu",
            message: `${item.refNo || "Phiếu nhập"} · ${item.itemCount} sản phẩm`,
            percent: 10,
            steps: [
                { id: "validate", label: "Kiểm tra phiếu", status: "done" },
                { id: "inventory", label: `Tạo và liên kết ${item.itemCount} sản phẩm`, status: "running" },
                { id: "payment", label: "Cập nhật tồn kho và payment", status: "pending" },
                { id: "finish", label: "Hoàn tất phiếu", status: "pending" },
            ],
        });
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        try {
            const result = await postAcquisitions([item.id]);

            if (result.kind === "success") {
                progress.update({
                    message: "Đã hoàn tất duyệt phiếu",
                    percent: 100,
                    steps: [
                        { id: "validate", label: "Kiểm tra phiếu", status: "done" },
                        { id: "inventory", label: `Tạo và liên kết ${item.itemCount} sản phẩm`, status: "done" },
                        { id: "payment", label: "Cập nhật tồn kho và payment", status: "done" },
                        { id: "finish", label: "Hoàn tất phiếu", status: "done" },
                    ],
                });
                notify.success({
                    title: "Thành công",
                    message: "Duyệt phiếu thành công",
                });
                router.refresh();
                return;
            }

            if (result.kind === "partial") {
                notify.warning({
                    title: "Duyệt phiếu chưa hoàn tất",
                    message: result.message,
                });
                router.refresh();
                return;
            }

            notify.error({
                title: "Duyệt phiếu thất bại",
                message: result.message,
            });
        } catch (error) {
            notify.error({
                title: "Duyệt phiếu thất bại",
                message: error instanceof Error ? error.message : "Có lỗi không xác định",
            });
        } finally {
            progress.hide();
        }
    }


    return (
        <>
        <tr className="align-middle hover:bg-slate-50/40">
            <td className="px-4 py-4">
                <input
                    type="checkbox" aria-label={`Chọn ${item.refNo || item.id}`}
                    checked={checked}
                    disabled={!selectable || !canManage}
                    onChange={(event) => onCheckedChange(event.target.checked)}
                />
            </td>

            <td className="px-3 py-3">
                <AcquisitionItemsPreview row={item} />
            </td>

            <td className="px-4 py-4">
                <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-950">{item.refNo}</div>
                </div>
            </td>
            <td className="px-4 py-4">
                <AcquisitionStatusSignal variant="inline" status={item.approvalStatus} />
            </td>
            <td className={canViewFinancials ? "px-4 py-4" : "hidden"}>
                <div className="flex items-center">
                    <PaymentStatusSignal variant="badge"
                        status={!posted && !draft ? "CANCELLED" : item.paymentStatus ?? "UNPAID"}
                        totalAmount={item.totalAmount}
                        remainingAmount={item.paymentRemainingAmount ?? item.totalAmount}
                        paidAmount={item.paymentPaidAmount ?? 0}
                    />
                </div>
            </td>

            <td className="px-4 py-4">
                <div className="truncate font-semibold text-slate-950">
                    {item.vendorName || "-"}
                </div>
                <div className="mt-1 text-xs text-slate-400">{item.acquisitionType === "PURCHASE" ? "Mua vào" : item.acquisitionType === "TRADE_IN" ? "Thu đổi" : item.acquisitionType === "BUY_BACK" ? (item.customerId ? "Mua lại · Khách cá nhân" : "Mua lại") : item.acquisitionType || "-"}</div>
            </td>

            <td className={canViewFinancials ? "px-4 py-4 text-right whitespace-nowrap" : "hidden"}>
                <PaymentAmountSummary variant="inline" kind="payable"
                    totalAmount={item.totalAmount}
                    remainingAmount={item.paymentRemainingAmount}
                    currency={item.currency}
                    cancelled={!posted && !draft}
                />
            </td>

            <td className="px-4 py-4 whitespace-nowrap">
                <AdminListDateTime value={item.updatedAt} />
            </td>

            <td className="sticky right-0 z-[1] bg-white px-3 py-4 text-right shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                <RowActionMenu quiet
                    actions={[
                        {
                            key: "view",
                            label: "Xem chi tiết",
                            onClick: () => onOpenEdit?.(item.id),
                            icon: "view",
                        },
                        {
                            key: "edit",
                            label: "Chỉnh giá nhập & item",
                            onClick: () => onOpenEdit?.(item.id),
                            icon: "edit",
                            hidden: !draft,
                            ...(canManage ? {} : { hidden: true }),
                        },
                        {
                            key: adHocWork.action.key,
                            label: adHocWork.action.label,
                            onClick: () => adHocWork.action.onClick(item),
                            icon: adHocWork.action.icon,
                        },
                        {
                            key: "approve",
                            label: "Duyệt phiếu",
                            onClick: handleApprove,
                            icon: <BadgeCheck className="h-4 w-4" />,
                            hidden: posted,
                            ...(canManage ? {} : { hidden: true }),
                        },
                        {
                            key: "cancel",
                            label: "Hủy phiếu",
                            onClick: handleCancel,
                            icon: <XCircle className="h-4 w-4" />,
                            hidden: !draft,
                            ...(canManage ? {} : { hidden: true }),
                        },
                    ]}
                />
            </td>
        </tr>
        {adHocWork.modal}
        </>
    );
}


