"use client";
import { useRef, useState } from "react";
import { Copy, Loader2, ExternalLink } from "lucide-react";
import {
  AdminButton,
  AdminAnchorAction,
} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";

/** Independent command: never calls gallery selection, save, review or disposal callbacks. */
export function CopyWatchImageToWebsite({
  productId,
  storageKey,
}: {
  productId: string;
  storageKey: string;
}) {
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const lock = useRef(false);
  const notify = useNotify();
  return (
    <span
      className="inline-flex items-center gap-1"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {!copied && (
        <AdminButton
          variant="secondary"
          density="compact"
          iconOnly
          type="button"
          disabled={pending}
          aria-label={
            copied
              ? "Ảnh đã có trong thư viện website"
              : "Sao chép ảnh sang thư viện website"
          }
          title={
            copied
              ? "Đã sao chép sang thư viện website"
              : "Sao chép nguyên ảnh sang thư viện website"
          }
          className="!min-h-8 !h-8 !w-8 !p-1 !rounded-md"
          onClick={async () => {
            if (lock.current) return;
            lock.current = true;
            setPending(true);
            try {
              const response = await fetch(
                `/api/admin/watches/${encodeURIComponent(productId)}/website-image`,
                {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ storageKey }),
                },
              );
              const data = await response.json().catch(() => null);
              if (!response.ok || !data?.item)
                throw new Error(data?.error || "Chưa sao chép được ảnh.");
              setCopied(true);
              notify.success({
                title: data.item.alreadyCopied
                  ? "Ảnh đã có trong thư viện website"
                  : "Đã sao chép sang thư viện website",
                message:
                  data.item.qualityNotice ||
                  `Giữ nguyên ảnh ${data.item.width} × ${data.item.height}px. Thư viện: Ảnh nội dung website.`,
              });
            } catch (error) {
              notify.error({
                title: "Chưa sao chép được ảnh",
                message:
                  error instanceof Error ? error.message : "Vui lòng thử lại.",
              });
            } finally {
              lock.current = false;
              setPending(false);
            }
          }}
        >
          {pending ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
        </AdminButton>
      )}
      {copied && (
        <AdminAnchorAction
          href="/admin/storefront/media"
          target="_blank"
          rel="noreferrer"
          variant="secondary"
          density="compact"
          iconOnly
          className="!min-h-8 !h-8 !w-8 !p-1 !rounded-md"
          aria-label="Mở thư viện ảnh website"
          title="Đã sao chép · Mở thư viện website"
        >
          <ExternalLink size={12} aria-hidden="true" />
        </AdminAnchorAction>
      )}
    </span>
  );
}
