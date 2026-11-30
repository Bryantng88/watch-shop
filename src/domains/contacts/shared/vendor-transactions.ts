import { z } from "zod";
import type { VendorTransaction } from "./contact-directory";

export const vendorTransactionQuery = z.object({
  mode: z.enum(["preview", "detail"]).default("preview"),
  source: z
    .enum(["all", "ACQUISITION", "TECHNICAL_ISSUE", "CONSIGNMENT", "SERVICE"])
    .default("all"),
  direction: z.enum(["all", "IN", "OUT"]).default("all"),
  q: z.string().trim().max(200).default(""),
});
export type VendorTransactionQuery = z.infer<typeof vendorTransactionQuery>;
export type VendorDirectionSummary = {
  direction: "IN" | "OUT";
  currency: string;
  total: number | null;
  paid: number | null;
  remaining: number | null;
  count: number;
  unpriced: number;
  drafts: number;
};
export const vendorSourceLabel = (kind: VendorTransaction["kind"]) =>
  ({
    ACQUISITION: "Phiếu nhập",
    TECHNICAL_ISSUE: "TI",
    CONSIGNMENT: "Ký gửi",
    SERVICE: "Dịch vụ",
  })[kind];
export function vendorPaymentState(row: VendorTransaction): {
  label: string;
  tone: "muted" | "warning" | "success";
} {
  if (row.cancelled)
    return {
      label: row.status === "RETURNED" ? "Đã trả lại" : "Đã hủy",
      tone: "muted",
    };
  if (row.status === "DRAFT") return { label: "Nháp", tone: "muted" };
  if (row.currency === "MIXED")
    return { label: "Cần đối chiếu", tone: "muted" };
  if (row.total === null) return { label: "Chưa chốt giá trị", tone: "muted" };
  if (row.settled)
    return {
      label:
        row.kind === "CONSIGNMENT" && row.status === "SETTLED"
          ? "Đã quyết toán"
          : "Đã thanh toán",
      tone: "success",
    };
  if (row.total === 0) return { label: "Chưa phát sinh", tone: "muted" };
  return {
    label:
      (row.paidAmount ?? 0) > 0 ? "Thanh toán một phần" : "Chưa thanh toán",
    tone: "warning",
  };
}
export const vendorBusinessState = (row: VendorTransaction) =>
  ({
    DRAFT: "Nháp",
    POSTED: "Đã ghi nhận",
    SENT: "Đã gửi",
    OPEN: "Đang mở",
    CONFIRMED: "Sẵn sàng xử lý",
    IN_PROGRESS: "Đang xử lý",
    DONE: "Hoàn tất kỹ thuật",
    COMPLETED: "Hoàn tất",
    CANCELED: "Đã hủy",
    CANCELLED: "Đã hủy",
    ACTIVE: "Đang ký gửi",
    SOLD: "Đã bán · Chờ quyết toán",
    SETTLED: "Đã quyết toán",
    RETURNED: "Đã trả lại",
    DELIVERED: "Đã giao",
  })[row.status] || row.status;
export function vendorMoney(
  value: number | null | undefined,
  currency: string,
) {
  return currency === "MIXED"
    ? "Nhiều loại tiền"
    : value == null
      ? "Chưa xác định"
      : `${value.toLocaleString("vi-VN")} ${currency}`;
}
