import type { WatchServiceProjection } from "./watch-detail.projection";
export function watchTechnicalHistory(projection: WatchServiceProjection) {
  const time = (value?: string | null) => {
    const n = Date.parse(value || "");
    return Number.isFinite(n) ? n : 0;
  };
  return projection.requests
    .flatMap((request) => request.issues.map((issue) => ({ issue, request })))
    .sort(
      (a, b) =>
        time(b.issue.createdAt) - time(a.issue.createdAt) ||
        a.issue.id.localeCompare(b.issue.id),
    );
}
export function technicalHistoryStatus(status: string) {
  return (
    (
      {
        OPEN: "Chờ kiểm tra",
        IN_PROGRESS: "Đang xử lý",
        DONE: "Hoàn tất",
        CANCELED: "Đã hủy",
      } as Record<string, string>
    )[status] || "Chưa rõ trạng thái"
  );
}
export function technicalHistoryDate(value?: string | null) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(date)
    : "Chưa ghi nhận";
}
