import { z } from "zod";
export const reconciliationQuery = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    view: z.enum(["all", "unpaid", "paid"]).default("all"),
    source: z
      .enum([
        "all",
        "ACQUISITION",
        "CONSIGNMENT",
        "ORDER",
        "TECHNICAL_ISSUE",
        "SERVICE",
      ])
      .default("all"),
    direction: z.enum(["all", "IN", "OUT"]).default("all"),
    q: z.string().trim().max(200).default(""),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((value) => {
        const date = new Date(value + "T00:00:00Z");
        return (
          Number.isFinite(date.getTime()) &&
          date.toISOString().slice(0, 10) === value
        );
      }, "Ngày không hợp lệ.")
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((value) => {
        const date = new Date(value + "T00:00:00Z");
        return (
          Number.isFinite(date.getTime()) &&
          date.toISOString().slice(0, 10) === value
        );
      }, "Ngày không hợp lệ.")
      .optional(),
    documentKind: z
      .enum([
        "ACQUISITION",
        "CONSIGNMENT",
        "ORDER",
        "TECHNICAL_ISSUE",
        "SERVICE",
      ])
      .optional(),
    documentId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,100}$/)
      .optional(),
    paymentPage: z.coerce.number().int().min(1).max(10000).optional(),
  })
  .strict()
  .refine(
    (q) => Boolean(q.documentKind) === Boolean(q.documentId),
    "Thiếu thông tin chứng từ.",
  )
  .refine(
    (q) => !q.from || !q.to || q.from <= q.to,
    "Khoảng ngày không hợp lệ.",
  );
export type ReconciliationQuery = z.infer<typeof reconciliationQuery>;
export type ReconciliationWatch = {
  id: string;
  imageUrl?: string;
  title: string;
  sku: string | null;
  quantity: number;
  unitPrice?: number | null;
  lineTotal?: number | null;
  currency?: string;
};
export type ReconciliationRow = {
  id: string;
  kind: string;
  action: string;
  reference: string;
  date: string;
  direction: "IN" | "OUT";
  currency: string;
  total: number | null;
  paid: number | null;
  remaining: number | null;
  watches: ReconciliationWatch[];
  watchCount: number;
  status?: string;
  description?: string;
};
export type ReconciliationSummary = {
  currency: string;
  direction: "IN" | "OUT";
  remaining: number | null;
  unpriced: number;
  count: number;
  total?: number | null;
  paid?: number | null;
};
export type ReconciliationPage = {
  vendorName: string;
  customerLinked: boolean;
  asOf: string;
  query: ReconciliationQuery;
  pageSize: number;
  total: number;
  summaries: ReconciliationSummary[];
  items: ReconciliationRow[];
  detail?: ReconciliationDetail;
};
export const reconciliationSourceLabel = (kind: string) =>
  ({
    ACQUISITION: "Mua từ NCC",
    ORDER: "Bán cho NCC",
    CONSIGNMENT: "Ký gửi",
    TECHNICAL_ISSUE: "Kỹ thuật",
    SERVICE: "Dịch vụ",
  })[kind] ?? kind;

export const reconciliationImageInput = z
  .object({
    kind: z.enum([
      "ACQUISITION",
      "CONSIGNMENT",
      "ORDER",
      "TECHNICAL_ISSUE",
      "SERVICE",
    ]),
    id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
    itemId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  })
  .strict();
export type ReconciliationImageInput = z.infer<typeof reconciliationImageInput>;
/** Transaction intent is independent of payment direction/status and current stock. */
export function reconciliationActionLabel(action: string, vendorName: string) {
  return (
    {
      BUY_FROM_VENDOR: `Shop mua từ ${vendorName}`,
      SELL_TO_VENDOR: `Shop bán cho ${vendorName}`,
      CONSIGN_TO_VENDOR: `Shop gửi ký gửi cho ${vendorName}`,
      CONSIGN_FROM_VENDOR: `Shop nhận ký gửi từ ${vendorName}`,
      CONSIGNMENT: `Ký gửi với ${vendorName}`,
      TECHNICAL_SERVICE: `Chi phí kỹ thuật với ${vendorName}`,
      SERVICE: `Chi phí dịch vụ với ${vendorName}`,
    }[action] ?? "Giao dịch với vendor"
  );
}

export type ReconciliationReceipt = {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  method: string | null;
  paidAt: string | null;
  createdAt: string;
  counted: boolean;
};
export type ReconciliationDetail = {
  payments: ReconciliationReceipt[];
  paymentTotal: number;
  paymentPage: number;
  paymentPageSize: number;
};
export const reconciliationMethodLabel = (value: string | null) =>
  ({
    CASH: "Tiền mặt",
    BANK_TRANSFER: "Chuyển khoản",
    COD: "Thu hộ COD",
    CARD: "Thẻ",
  })[value || ""] || "Chưa ghi nhận";

export const reconciliationMoney = (
  value: number | null | undefined,
  currency: string,
) =>
  currency === "MIXED"
    ? "Cần đối chiếu"
    : value == null
      ? "Chưa chốt"
      : `${Number(value).toLocaleString("vi-VN")} ${currency}`;
export const reconciliationDate = (value: string | null | undefined) =>
  !value
    ? "Chưa ghi nhận"
    : new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date(value));
export const reconciliationDocumentStatus = (value: string | undefined) =>
  ({
    POSTED: "Đã ghi nhận",
    COMPLETED: "Hoàn tất",
    PAID: "Đã thanh toán",
    PROCESSING: "Đang xử lý",
    SHIPPED: "Đã giao vận",
    RESERVED: "Giữ hàng",
    DONE: "Hoàn tất kỹ thuật",
    SOLD: "Đã chốt bán",
    SETTLED: "Đã quyết toán",
    ACTIVE: "Đang hiệu lực",
  })[value || ""] || "Đang theo dõi";

export function reconciliationPaymentState(row: ReconciliationRow) {
  if (row.currency === "MIXED") return "review" as const;
  if (row.remaining == null) return "unpriced" as const;
  if (row.total === 0 && !row.paid) return "none" as const;
  return row.remaining === 0
    ? ("paid" as const)
    : Number(row.paid) > 0
      ? ("partial" as const)
      : ("unpaid" as const);
}
