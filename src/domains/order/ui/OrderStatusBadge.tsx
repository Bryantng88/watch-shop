import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import { normalizeOrderStatus } from "../shared/order-status";
import { orderStatusMeta } from "./order-ui.helpers";

export default function OrderStatusBadge({ status }: { status?: string | null }) {
  const meta = orderStatusMeta(status);
  const key = normalizeOrderStatus(status);
  const tone = key === "COMPLETED" ? "emerald"
    : key === "CANCELLED" ? "rose"
    : key === "DRAFT" ? "slate"
    : meta.effect === "HOLD" ? "amber" : "slate";
  return <VisualStatusSignal variant={key === "CANCELLED" ? "dot" : "badge"} label={meta.label} tone={tone} indicator={false} />;
}
