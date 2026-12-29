"use client";

import { useEffect, useRef, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { ADMIN_UI_FOUNDATION as foundation } from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";
import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import { readStorefrontPublication, writeStorefrontPublication } from "../../client/media-work/storefront-publication.client";

export type MediaStorefrontDecision = { productId: string; title: string; enable: boolean };
type Issue = MediaStorefrontDecision & { error: string };

/** Review remains independent; publication requires an explicit unchecked opt-in. */
export function useMediaStorefrontApproval(onVisibilityChange?: (productId: string, published: boolean) => void) {
  const dialog = useAppDialog();
  const preparing = useRef(false), retrying = useRef(false), mounted = useRef(true);
  const [issues, setIssues] = useState<Record<string, Issue>>({}), [retryPending, setRetryPending] = useState<string | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  function observeVisibility(productId: string, published: boolean) {
    if (!mounted.current) return;
    onVisibilityChange?.(productId, published);
    if (published) setIssues(previous => {
      if (!previous[productId]) return previous;
      const next = { ...previous }; delete next[productId]; return next;
    });
  }

  async function prepare(input: { productId: string; title: string }): Promise<MediaStorefrontDecision | null> {
    if (preparing.current) return null;
    preparing.current = true;
    try {
      let published = false, hasCover = false, readError = "";
      try {
        const current = await readStorefrontPublication(input.productId);
        published = current.published; hasCover = current.hasCover;
        observeVisibility(input.productId, published);
      } catch (error) {
        readError = error instanceof Error ? error.message : "Chưa kiểm tra được trạng thái hiển thị storefront.";
      }
      if (!mounted.current) return null;
      if (published) return { ...input, enable: false };
      let enable = false;
      const accepted = await dialog.confirm({
        title: readError ? "Duyệt media" : "Chưa bật hiển thị storefront",
        message: <div className="space-y-3">
          <p className="font-medium text-slate-900">{input.title}</p>
          <p>{readError ? "Chưa kiểm tra được trạng thái hiển thị storefront. Bạn vẫn có thể chỉ duyệt media." : "Sản phẩm đang ẩn với khách trên storefront. Bạn có muốn bật hiển thị sau khi duyệt media?"}</p>
          <label className="flex min-h-11 cursor-pointer items-start gap-2 py-2">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" disabled={Boolean(readError) || !hasCover} defaultChecked={false} onChange={event => { enable = event.target.checked; }}/>
            <span>Bật hiển thị sản phẩm trên storefront sau khi duyệt</span>
          </label>
          {readError ? <p className="text-xs text-slate-500">{readError}</p> : !hasCover ? <p className="text-xs text-slate-500">Chưa có Cover đã xác nhận. Bổ sung Cover trước khi bật hiển thị.</p> : null}
          <p className="text-xs text-slate-500">Không chọn: chỉ duyệt media, giữ nguyên trạng thái hiển thị.</p>
        </div>,
        confirmText: "Duyệt media", cancelText: "Hủy", tone: "warning",
      });
      return accepted && mounted.current ? { ...input, enable: enable && !readError && hasCover } : null;
    } finally { preparing.current = false; }
  }

  async function publishAfterApproval(decision: MediaStorefrontDecision): Promise<boolean> {
    if (!decision.enable) return true;
    try {
      // Read first also reconciles an earlier request whose response was lost.
      const current = await readStorefrontPublication(decision.productId);
      if (!current.published) await writeStorefrontPublication(decision.productId, true);
      observeVisibility(decision.productId, true);
      return true;
    } catch (error) {
      if (mounted.current) setIssues(previous => ({ ...previous, [decision.productId]: { ...decision, error: error instanceof Error ? error.message : "Chưa xác nhận được việc bật hiển thị storefront." } }));
      return false;
    }
  }

  async function retry(issue: Issue) {
    if (retrying.current) return;
    retrying.current = true; setRetryPending(issue.productId);
    try { await publishAfterApproval(issue); }
    finally { retrying.current = false; if (mounted.current) setRetryPending(null); }
  }

  const notice = Object.values(issues).map(issue => <div key={issue.productId} role="alert" className="my-3 space-y-2 rounded-lg border p-3 text-sm" style={{ color: foundation.colors.attention, background: foundation.colors.attentionSurface, borderColor: foundation.colors.attentionBorder }}>
    <p className="font-semibold">Media đã duyệt · Chưa xác nhận bật storefront</p>
    <p>{issue.title}: {issue.error}</p>
    <AdminButton type="button" variant="secondary" density="compact" aria-label={`Thử bật storefront cho ${issue.title}`} disabled={Boolean(retryPending)} onClick={() => void retry(issue)}>{retryPending === issue.productId ? "Đang kiểm tra…" : "Thử bật storefront"}</AdminButton>
  </div>);
  return { prepare, publishAfterApproval, observeVisibility, notice };
}
