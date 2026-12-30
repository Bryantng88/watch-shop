export const ALL_OPERATION_STAGE = "ALL";
const AGGREGATE_FLOWS = ["media-production-flow", "shipment-operation-core-flow", "payment-collection-core-flow"];
export function supportsOperationAllView(flowKey?: string | null) {
  return AGGREGATE_FLOWS.includes(flowKey ?? "");
}
/** All is a read filter, never a workflow state or permission. Legacy spaces retain their defaults. */
export function isOperationAllView(context: string, flowKey: string | null | undefined, requested?: string | null) {
  return context === "OPERATION" && supportsOperationAllView(flowKey) && ["", ALL_OPERATION_STAGE].includes((requested ?? "").trim().toUpperCase());
}
export function isOperationPaymentReview(context: string, flowKey: string | null | undefined, requested?: string | null) {
  return context === "OPERATION" && flowKey === "payment-collection-core-flow" && !isOperationAllView(context, flowKey, requested) && !(requested ?? "").trim().toUpperCase().includes("SETTLED");
}
export function operationNavigationStages(context: string, flowKey: string | null | undefined, stages: { key: string; label: string; count?: number | string }[], counts: Record<string, number>, board: boolean) {
  if (board) return [{ key: ALL_OPERATION_STAGE, label: "Tất cả" }];
  if (context !== "OPERATION" || !supportsOperationAllView(flowKey)) return stages;
  return [{ key: ALL_OPERATION_STAGE, label: "Tất cả", count: counts.ALL ?? "—" }, ...stages.filter(stage => stage.key !== ALL_OPERATION_STAGE)];
}
export function operationFlowStatusMatches(status: string, filter: string, feedbackCount: number) {
  return !filter || filter === "ALL" || (filter === "OPEN" ? status !== "DONE" : filter === "FEEDBACK" ? feedbackCount > 0 : status === filter);
}
export function operationAllPaymentStage(workStatus: string, paymentStatus: string): "REVIEW" | "SETTLED" | "EMPTY" | undefined {
  if (workStatus === "FEEDBACK" || paymentStatus === "NONE" || (workStatus === "OPEN" && paymentStatus === "PAID") || (workStatus === "DONE" && paymentStatus === "UNPAID")) return "EMPTY";
  return workStatus === "OPEN" ? "REVIEW" : workStatus === "DONE" ? "SETTLED" : undefined;
}
