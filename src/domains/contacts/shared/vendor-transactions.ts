import { z } from "zod";
import type { VendorTransaction } from "./contact-directory";
import type { PaymentDisplayState } from "@/domains/payment/shared/payment.types";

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
export function vendorPaymentState(
  row: VendorTransaction,
): PaymentDisplayState {
  if (row.cancelled)
    return row.status === "RETURNED" ? "returned" : "cancelled";
  if (row.status === "DRAFT") return "draft";
  if (row.currency === "MIXED") return "review";
  if (row.total === null) return "unpriced";
  if (row.settled)
    return row.kind === "CONSIGNMENT" && row.status === "SETTLED"
      ? "settled"
      : "paid";
  if (row.total === 0) return "none";
  return (row.paidAmount ?? 0) > 0 ? "partial" : "unpaid";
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
