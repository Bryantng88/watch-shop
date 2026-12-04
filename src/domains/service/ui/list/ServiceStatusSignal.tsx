import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";

export function ServiceStatusSignal({ status }: { status?: string | null }) {
  const value = String(status || "").toUpperCase();
  const done = ["DONE", "COMPLETED", "DELIVERED"].includes(value);
  const active = ["IN_PROGRESS", "DIAGNOSING", "WAIT_APPROVAL"].includes(value);
  const cancelled = ["CANCELED", "CANCELLED"].includes(value);
  return <VisualStatusSignal variant="dot" label={done ? "Hoàn tất" : active ? "Đang xử lý" : cancelled ? "Đã hủy" : "Draft"} tone={done ? "emerald" : active ? "blue" : "slate"} indicator={done || active} />;
}
