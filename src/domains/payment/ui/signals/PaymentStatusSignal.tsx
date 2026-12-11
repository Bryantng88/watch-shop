import {
  VisualStatusSignal,
  type VisualStatusTone,
} from "@/domains/shared/ui/signals/VisualStatusSignal";
import type { PaymentDisplayState } from "../../shared/payment.types";

type Props = {
  /** Lists may opt into quiet dots; badge surfaces retain semantic colors for every state. */
  variant?: "default" | "inline" | "badge" | "dot";
  status?: string | null;
  displayState?: PaymentDisplayState;
  totalAmount?: number | string | null;
  remainingAmount?: number | string | null;
  paidAmount?: number | string | null;
  className?: string;
};

function toNumber(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function PaymentStatusSignal(props: Props) {
  const key = String(props.status ?? "").toUpperCase();
  const cancelled = key === "CANCELLED" || key === "CANCELED";
  const total = Math.max(0, toNumber(props.totalAmount));
  const remaining = Math.max(0, toNumber(props.remainingAmount));
  const paid = Math.max(
    0,
    toNumber(props.paidAmount) || Math.max(0, total - remaining),
  );
  const ratio = total > 0 ? Math.min(1, paid / total) : 0;
  const fullyPaid =
    !cancelled &&
    (["PAID", "FULL_PAID", "FULLY_PAID"].includes(key) ||
      (total > 0 && remaining <= 0));
  const partial = !fullyPaid && ratio > 0;

  const state =
    props.displayState ??
    (cancelled
      ? "cancelled"
      : fullyPaid
        ? "paid"
        : partial
          ? "partial"
          : "unpaid");
  const presentation: Record<
    PaymentDisplayState,
    { label: string; tone: VisualStatusTone }
  > = {
    paid: { label: "Đã thanh toán", tone: "emerald" },
    settled: { label: "Đã quyết toán", tone: "emerald" },
    partial: {
      label:
        ratio > 0
          ? `Đã trả ${Math.round(ratio * 100)}%`
          : "Thanh toán một phần",
      tone: "violet",
    },
    unpaid: { label: "Chưa thanh toán", tone: "orange" },
    cancelled: { label: "Đã hủy", tone: "rose" },
    returned: { label: "Đã trả lại", tone: "slate" },
    draft: { label: "Nháp", tone: "slate" },
    unpriced: { label: "Chưa chốt giá trị", tone: "slate" },
    review: { label: "Cần đối chiếu", tone: "slate" },
    none: { label: "Chưa phát sinh", tone: "slate" },
  };
  return (
    <VisualStatusSignal
      variant={props.variant === "dot" ? "dot" : "badge"}
      completed={props.variant === "dot" && (state === "paid" || state === "settled")}
      indicator={!["none", "draft", "cancelled", "returned"].includes(state)}
      className={props.className}
      {...presentation[state]}
      {...(props.variant === "dot" && ["none", "draft", "cancelled", "returned"].includes(state) ? { tone: "slate" as const } : {})}
    />
  );
}
