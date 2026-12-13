import { z } from "zod";
export const reconciliationQuery = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    view: z.enum(["all", "unpaid", "paid"]).default("unpaid"),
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
  })
  .strict();
export type ReconciliationQuery = z.infer<typeof reconciliationQuery>;
export type ReconciliationWatch = {
  id: string;
  imageUrl?: string;
  title: string;
  sku: string | null;
  quantity: number;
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
};
export type ReconciliationSummary = {
  currency: string;
  direction: "IN" | "OUT";
  remaining: number | null;
  unpriced: number;
  count: number;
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
};
export const reconciliationSourceLabel = (kind: string) =>
  ({
    ACQUISITION: "Mua từ vendor",
    ORDER: "Bán cho vendor",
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
