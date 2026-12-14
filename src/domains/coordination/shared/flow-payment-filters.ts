type PaymentFilters = { status?: string | null; type?: string | null; direction?: string | null };

/** Projection-backed operational flows have no payment fields to filter. */
export function scopedFlowPaymentFilters(context: string, flowKey: string | null | undefined, filters: PaymentFilters) {
  const applies = context !== "MEDIA" && context !== "TECHNICAL"
    && !["media-production-flow", "technical-issue-flow", "shipment-operation-core-flow"].includes(flowKey ?? "");
  return {
    status: applies ? filters.status ?? "ALL" : "ALL",
    type: applies ? filters.type ?? "ALL" : "ALL",
    direction: applies ? filters.direction ?? "ALL" : "ALL",
  };
}
