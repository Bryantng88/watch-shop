import { VisualStatusSignal, type VisualStatusIcon, type VisualStatusTone } from "@/domains/shared/ui/signals";

type BadgeTone = VisualStatusTone;
const upper = (value?: string | null) => String(value ?? "").toUpperCase();

export default function WatchSaleStatusBadge({
    label = "",
    status,
    preserveLabel = false,
}: {
    label?: string;
    status?: string | null;
    preserveLabel?: boolean;
}) {
    const normalized = upper(status);
    const config = (() => {
        switch (normalized) {
            case "READY":
                return {
                    icon: "sale" as VisualStatusIcon,
                    tone: "slate" as BadgeTone,
                    detail: "Sẵn sàng bán",
                };
            case "HOLD":
                return {
                    icon: "reserved" as VisualStatusIcon,
                    tone: "amber" as BadgeTone,
                    detail: "Đang giữ hàng",
                };
            case "SOLD":
                return {
                    icon: "success" as VisualStatusIcon,
                    tone: "emerald" as BadgeTone,
                    detail: "Đã hoàn tất bán",
                };
            case "CONSIGNED":
            case "CONSIGNED_TO":
                return {
                    icon: "consignment" as VisualStatusIcon,
                    tone: "blue" as BadgeTone,
                    detail: "Đang ký gửi",
                };
            case "PROCESSING":
                return {
                    icon: "waiting" as VisualStatusIcon,
                    tone: "slate" as BadgeTone,
                    detail: "Đang chuẩn bị bán",
                };
            default:
                return {
                    icon: "neutral" as VisualStatusIcon,
                    tone: "slate" as BadgeTone,
                    detail: "Chưa sẵn sàng bán",
                };
        }
    })();

    return (
        <VisualStatusSignal
            variant="badge"
            label={preserveLabel && label ? label : ({ READY: "Chưa bán", SOLD: "Đã bán", HOLD: "Giữ hàng", PROCESSING: "Chưa bán · Đang chuẩn bị", CONSIGNED: "Đang ký gửi", CONSIGNED_TO: "Đang ký gửi" } as Record<string, string>)[normalized] ?? (label || "Chưa rõ trạng thái bán")}
            detail={config.detail}
            tone={config.tone}
            icon={config.icon}
            singleLine
        />
    );
}
