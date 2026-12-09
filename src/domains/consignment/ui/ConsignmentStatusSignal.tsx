import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import { statusLabels } from "../shared/contract";

export function ConsignmentStatusSignal({ status }: { status: keyof typeof statusLabels }) {
  const commercial = ["ACTIVE", "SOLD", "SETTLED"].includes(status);
  return <VisualStatusSignal variant={commercial ? "badge" : "dot"} label={statusLabels[status]} tone={status === "SETTLED" ? "emerald" : status === "SOLD" ? "amber" : status === "ACTIVE" ? "blue" : "slate"} indicator={commercial} />;
}
