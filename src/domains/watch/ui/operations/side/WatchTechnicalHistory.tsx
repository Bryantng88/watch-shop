"use client";
import { ChevronRight } from "lucide-react";
import {
  AdminButton,
  AdminDisclosureSummary,
} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import { ADMIN_UI_FOUNDATION as f } from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";
import type { WatchServiceProjection } from "@/domains/watch/shared/watch-detail.projection";
import {
  watchTechnicalHistory,
  technicalHistoryDate,
  technicalHistoryStatus,
} from "@/domains/watch/shared/watch-service-history";
import type { CSSProperties } from "react";
import s from "./WatchTechnicalHistory.module.css";

type Request = WatchServiceProjection["requests"][number];
type Issue = Request["issues"][number];
const style = {
  "--history-text": f.colors.text,
  "--history-body": f.colors.body,
  "--history-muted": f.colors.muted,
  "--history-line": f.colors.divider,
  "--history-soft": f.colors.softSurface,
  "--history-ring": f.colors.focusRing,
} as CSSProperties;
export function WatchTechnicalHistory({
  projection,
  onIssuePreview,
  onRequestPreview,
}: {
  projection: WatchServiceProjection;
  onIssuePreview?: (issue: Issue) => void;
  onRequestPreview?: (request: Request) => void;
}) {
  const rows = watchTechnicalHistory(projection);
  return (
    <div style={style} className={s.root}>
      <ol className={s.list} aria-label="Lịch sử các hạng mục kỹ thuật">
        {rows.map(({ issue, request }) => (
          <li className={s.item} key={issue.id}>
            <div className={s.heading}>
              {onIssuePreview ? (
                <AdminButton
                  type="button"
                  variant="contextual"
                  density="compact"
                  className={s.issueTitle}
                  onClick={() => onIssuePreview(issue)}
                >
                  <span>{issue.summary || "Hạng mục kỹ thuật"}</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </AdminButton>
              ) : (
                <h4 className={s.title}>
                  {issue.summary || "Hạng mục kỹ thuật"}
                </h4>
              )}
              <VisualStatusSignal
                variant="dot"
                label={technicalHistoryStatus(issue.status)}
                tone={
                  issue.status === "IN_PROGRESS"
                    ? "blue"
                    : issue.status === "DONE"
                      ? "emerald"
                      : "slate"
                }
              />
            </div>
            <div className={s.metadata}>
              {issue.handlerName && <span>{issue.handlerName}</span>}
              <span>{issue.isConfirmed ? "Đã xác nhận" : "Chưa xác nhận"}</span>
            </div>
            <dl className={s.dates}>
              <div>
                <dt>Ngày tạo</dt>
                <dd>
                  <time dateTime={issue.createdAt || undefined}>
                    {technicalHistoryDate(issue.createdAt)}
                  </time>
                </dd>
              </div>
              <div>
                <dt>Ngày hoàn tất</dt>
                <dd>
                  {issue.status === "DONE" ? (
                    <time dateTime={issue.completedAt || undefined}>
                      {technicalHistoryDate(issue.completedAt)}
                    </time>
                  ) : issue.status === "CANCELED" ? (
                    "—"
                  ) : (
                    "Chưa hoàn tất"
                  )}
                </dd>
              </div>
            </dl>
            <details className={s.details}>
              <AdminDisclosureSummary>
                Chi tiết phiếu dịch vụ
              </AdminDisclosureSummary>
              <div className={s.request}>
                {onRequestPreview ? (
                  <AdminButton
                    type="button"
                    variant="quiet"
                    density="compact"
                    onClick={() => onRequestPreview(request)}
                  >
                    {request.refNo}
                    <ChevronRight size={14} aria-hidden="true" />
                  </AdminButton>
                ) : (
                  <span>{request.refNo}</span>
                )}
                <span>
                  {(
                    {
                      COMPLETED: "Đã hoàn tất",
                      DELIVERED: "Đã bàn giao",
                      CANCELED: "Đã hủy",
                      IN_PROGRESS: "Đang xử lý",
                      OPEN: "Đang mở",
                      PENDING: "Chờ xử lý",
                    } as Record<string, string>
                  )[request.status] || "Xem trong phiếu"}
                </span>
                {request.note && <p>{request.note}</p>}
              </div>
            </details>
          </li>
        ))}
      </ol>
      {!rows.length && <p className={s.empty}>Chưa có hạng mục kỹ thuật.</p>}
      {!rows.length && projection.requests.length > 0 && (
        <details className={s.details}>
          <AdminDisclosureSummary>
            Phiếu dịch vụ ({projection.requests.length})
          </AdminDisclosureSummary>
          <div className={s.request}>
            {projection.requests.map((request) =>
              onRequestPreview ? (
                <AdminButton
                  type="button"
                  key={request.id}
                  variant="quiet"
                  density="compact"
                  onClick={() => onRequestPreview(request)}
                >
                  {request.refNo}
                </AdminButton>
              ) : (
                <span key={request.id}>{request.refNo}</span>
              ),
            )}
          </div>
        </details>
      )}
    </div>
  );
}
