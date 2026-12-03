import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import { statusLabels } from "../shared/contract";

export function ConsignmentStatusSignal({ status }: { status: keyof typeof statusLabels }) {
  return <VisualStatusSignal variant="dot" label={statusLabels[status]} tone={status === "SETTLED" ? "emerald" : status === "SOLD" ? "amber" : status === "ACTIVE" ? "blue" : "slate"} indicator={["ACTIVE", "SOLD", "SETTLED"].includes(status)} />;
}
