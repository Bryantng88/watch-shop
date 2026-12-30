export type UnpaidArea = "order" | "acquisition" | "technical" | "shipment";
export const UNPAID_CASE_SCOPES = {order:"ORDER",acquisition:"ACQUISITION",technical:"SERVICE",shipment:"SHIPMENT"} as const;

export type UnpaidBalance = { currency: string; direction: "IN" | "OUT" | "UNKNOWN"; amount: string; paymentCount: number };
export type UnpaidCase = { id: string; refNo: string | null; title: string; imageUrl: string | null; updatedAt: string; paymentCount: number; balances: UnpaidBalance[] };
export type UnpaidCasePage = { area: UnpaidArea; items: UnpaidCase[]; allCount: number; total: number; page: number; pageSize: number; totalPages: number };
export type UnpaidCasePayment = { id: string; refNo: string | null; label: string | null; counterparty: string | null; amount: string; currency: string; direction: "IN" | "OUT" | "UNKNOWN"; purpose: string; method: string; updatedAt: string };
export type UnpaidCasePaymentsPage = { area: UnpaidArea; caseId: string; items: UnpaidCasePayment[]; total: number; page: number; pageSize: number; totalPages: number };
export type UnpaidCaseQuery = { area: UnpaidArea; q: string; page: number; pageSize: number; caseId?: string; summary: boolean };
export function unpaidPaymentHref(payment: Pick<UnpaidCasePayment,"id"|"direction">) {
  if(payment.direction!=="IN"&&payment.direction!=="OUT")return null;
  const query=new URLSearchParams({flowStage:"payment-review",flowQuery:payment.id});
  query.set("view","payment-collection-flow");query.set("flowPaymentDirection",payment.direction);
  return `/admin/coordination/operation?${query}`;
}
/** Bounded input; unsupported areas never become an unscoped financial query. */
export function parseUnpaidCaseQuery(params: URLSearchParams): UnpaidCaseQuery | null {
  const area = params.get("area");
  if (!["order", "acquisition", "technical", "shipment"].includes(area ?? "")) return null;
  const caseId = params.get("caseId")?.trim();
  if (caseId && (caseId.length > 100 || /[\u0000-\u001f]/.test(caseId))) return null;
  const positive = (value: string | null, fallback: number, max: number) => { const n = Number(value); return Number.isSafeInteger(n) && n > 0 ? Math.min(max, n) : fallback; };
  return { area: area as UnpaidArea, q: (params.get("q") ?? "").trim().slice(0, 120), page: positive(params.get("page"), 1, 100000), pageSize: positive(params.get("pageSize"), 20, 50), caseId, summary: params.get("summary") === "1" };
}
