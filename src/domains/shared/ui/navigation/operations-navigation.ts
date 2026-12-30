import { PERMISSIONS as P } from "@/constants/permissions";
import { TRADING_READ_PERMISSIONS, TRADING_ROUTES, tradingEntries } from "@/domains/trading/shared/trading-navigation";
import {UNPAID_CASE_SCOPES,type UnpaidArea} from "@/domains/payment/shared/unpaid-cases";
export type {UnpaidArea} from "@/domains/payment/shared/unpaid-cases";

export type OperationsActor = { roles?: readonly string[]; permissions: readonly string[] };
export type OperationsArea = "order" | "acquisition" | "consignment" | "technical" | "media" | "shipment" | "payment";
export type OperationsEntry = { key: OperationsArea; label: string; href: string };
export const OPERATIONS_ROOT = "/admin/coordination/operation";
export const OPERATIONS_ROUTES = [...TRADING_ROUTES, "/admin/coordination", "/admin/services", "/admin/shipments", "/admin/payments", "/admin/media-posts"];
export const OPERATIONS_READ_PERMISSIONS = [...TRADING_READ_PERMISSIONS, P.TASK_VIEW];
export const OPERATIONS_ENTRIES: readonly OperationsEntry[] = [
  { key: "order", label: "Đơn hàng", href: "/admin/orders" },
  { key: "acquisition", label: "Phiếu nhập", href: "/admin/acquisitions" },
  { key: "consignment", label: "Ký gửi", href: "/admin/consignments" },
  { key: "technical", label: "Kỹ thuật", href: `${OPERATIONS_ROOT}?view=technical-issue-flow` },
  { key: "media", label: "Media", href: `${OPERATIONS_ROOT}?view=media-production-flow` },
  { key: "shipment", label: "Vận chuyển", href: `${OPERATIONS_ROOT}?view=shipment-operation-flow` },
  { key: "payment", label: "Thanh toán", href: `${OPERATIONS_ROOT}?view=payment-collection-flow` },
];
export const UNPAID_AREAS = {
  order: { scope: UNPAID_CASE_SCOPES.order, label: "Đơn hàng", unpaidLabel: "Chưa thu đủ", permission: P.ORDER_PAYMENT_VIEW },
  acquisition: { scope: UNPAID_CASE_SCOPES.acquisition, label: "Phiếu nhập", unpaidLabel: "Chưa thanh toán", permission: P.ACQUISITION_PAYMENT_VIEW },
  technical: { scope: UNPAID_CASE_SCOPES.technical, label: "Kỹ thuật", unpaidLabel: "Chưa thanh toán", permission: P.SERVICE_PAYMENT_VIEW },
  shipment: { scope: UNPAID_CASE_SCOPES.shipment, label: "Vận chuyển", unpaidLabel: "Chưa thanh toán", permission: P.SHIPMENT_PAYMENT_VIEW },
} as const;
export const TRADING_OPERATION_STATUSES = {
  acquisition: [["", "Tất cả"], ["DRAFT", "Nháp"], ["POSTED", "Đã nhập kho"], ["CANCELLED", "Đã hủy"]],
  order: [["all", "Tất cả"], ["pending", "Chờ xác minh"], ["need_action", "Cần xử lý"], ["processing", "Đang xử lý"], ["returning", "Đang hoàn"], ["completed", "Hoàn tất"], ["returned", "Đã hoàn"], ["cancelled", "Đã hủy"]],
  consignment: [["", "Tất cả trạng thái"], ["DRAFT", "Nháp"], ["ACTIVE", "Đang ký gửi"], ["SOLD", "Chờ quyết toán"], ["SETTLED", "Đã quyết toán"], ["RETURNED", "Đã trả / nhận lại"], ["CANCELLED", "Đã hủy"]],
} as const;
export function operationsStageLinks(area: UnpaidArea) {
  const entry=OPERATIONS_ENTRIES.find(candidate=>candidate.key===area)!;
  if(area==="order"||area==="acquisition")return TRADING_OPERATION_STATUSES[area].map(([value,label])=>({label,href:entry.href+(value&&value!=="all"?`?${area==="order"?"view":"status"}=${value}`:"")}));
  if(area==="technical")return [["ALL","Tất cả"],["INSPECT","Kiểm tra phân loại"],["PROCESSING","Đang xử lý"],["DONE","Đã xong"]].map(([scope,label])=>({label,href:`${entry.href}&tiLayout=list&tiCaseScope=${scope}`}));
  return [["ALL","Tất cả"],["shipment-waiting","Chờ xử lý"],["shipment-processing","Đang xử lý"],["shipment-done","Xong"]].map(([stage,label])=>({label,href:`${entry.href}&flowStage=${stage}`}));
}
export function isUnpaidArea(value: unknown): value is UnpaidArea { return typeof value === "string" && Object.hasOwn(UNPAID_AREAS, value); }
export function canReadUnpaidArea(actor: OperationsActor, area: UnpaidArea) {
  return !!actor.roles?.includes("ADMIN") || actor.permissions.includes(P.PAYMENT_VIEW_ALL) || actor.permissions.includes(UNPAID_AREAS[area].permission);
}
export function operationsEntries(actor: OperationsActor): OperationsEntry[] {
  const trading = new Set(tradingEntries({ roles: [...(actor.roles ?? [])], permissions: [...actor.permissions] }).map(entry => entry.href));
  const operational = !!actor.roles?.includes("ADMIN") || actor.permissions.includes(P.TASK_VIEW);
  return OPERATIONS_ENTRIES.filter(entry => ["order", "acquisition", "consignment"].includes(entry.key) ? trading.has(entry.href) : operational);
}
export function operationsDestination(actor: OperationsActor) {
  if (actor.roles?.includes("ADMIN") || actor.permissions.includes(P.TASK_VIEW)) return OPERATIONS_ROOT;
  return operationsEntries(actor)[0]?.href ?? OPERATIONS_ROOT;
}
export function unpaidAreaHref(area: UnpaidArea) { return `/admin/coordination/unpaid?area=${area}`; }
export function operationAreaForMode(key: string): OperationsArea | undefined {
  if (key === "technical-issue-flow") return "technical";
  if (key === "media-production-flow") return "media";
  if (["shipment-operation-flow", "shipment-operation-core-flow"].includes(key)) return "shipment";
  if (["payment-collection-flow", "payment-collection-core-flow"].includes(key)) return "payment";
}
export function operationAreaForPath(path: string): OperationsArea | undefined {
  return OPERATIONS_ENTRIES.find(entry => !entry.href.includes("?") && (path === entry.href || path.startsWith(entry.href + "/")))?.key;
}
