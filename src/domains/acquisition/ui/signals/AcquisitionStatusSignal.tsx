import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";

type Props = {
  variant?: "default" | "inline" | "dot" | "badge";
  status?: string | null;
  className?: string;
};

export default function AcquisitionStatusSignal({ status, className, variant }: Props) {
  const key = String(status ?? "").toUpperCase();
  const posted = key === "POSTED" || key === "APPROVED";
  const cancelled = key === "CANCELLED" || key === "CANCELED";
  return <VisualStatusSignal variant={variant === "dot" ? "dot" : "badge"}
    className={className}
    label={posted ? "Đã nhập kho" : cancelled ? "Đã hủy" : "Bản nháp"}
    tone={posted ? "emerald" : cancelled ? "rose" : "slate"}
    indicator={posted} />;
}
