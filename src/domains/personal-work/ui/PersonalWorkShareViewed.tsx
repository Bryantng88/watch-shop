import { Eye } from "lucide-react";

export function PersonalWorkShareViewed({ firstViewedAt }: { firstViewedAt?: string | null }) {
  const date = firstViewedAt && Number.isFinite(Date.parse(firstViewedAt)) ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(firstViewedAt)) : null;
  return <span className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-500" title={date ? `Mở xem lần đầu: ${date}. Không đồng nghĩa đã hoàn thành.` : "Chưa ghi nhận người nhận mở chi tiết công việc."}>{date && <Eye size={12} aria-hidden="true"/>}{date ? "Đã xem" : "Chưa xem"}</span>;
}
