"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import MediaBrowserDialog from "@/components/media/MediaBrowserDialog";
import { uiFeedbackMessage } from "@/domains/shared/feedback/read-ui-response";
import { setWatchInlineImageAction } from "../proposal/watch-inline-image.actions";

export type WatchInlinePreviewImage = { key: string; url: string };

/** Reuse the canonical INLINE picker and mutation without leaving the watch preview. */
export function WatchInlineImagePicker({ open, productId, title, audienceSegment, currentImage, onClose, onSaved }: {
  open: boolean;
  productId: string;
  title: string;
  audienceSegment?: "MEN" | "WOMEN" | "UNISEX";
  currentImage?: WatchInlinePreviewImage | null;
  onClose: () => void;
  onSaved: (image: WatchInlinePreviewImage) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false), alive = useRef(true), panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  const router = useRouter();
  const selectedKeys = useMemo(() => currentImage?.key ? [currentImage.key] : [], [currentImage?.key]);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const nodes = () => [...panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]') || []].filter(node => node.getClientRects().length);
    nodes()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault(); event.stopImmediatePropagation();
        if (!busy.current) close.current();
      }
      if (event.key === "Tab") {
        const items = nodes(), first = items[0], last = items.at(-1);
        if (!first) return;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", keydown, true);
    return () => { document.removeEventListener("keydown", keydown, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [open]);

  async function save(key: string) {
    if (!key || !productId || busy.current) return;
    busy.current = true; setPending(true); setError("");
    try {
      const result = await setWatchInlineImageAction({ productId, storageKey: key });
      if (!alive.current) return;
      const storageKey = result.storageKey;
      onSaved({ key: storageKey, url: `/api/media/sign?key=${encodeURIComponent(storageKey)}` });
      close.current();
      router.refresh();
    } catch (cause) {
      if (alive.current) setError(uiFeedbackMessage(cause, "Chưa lưu được ảnh INLINE. Hãy thử lại."));
    } finally {
      busy.current = false;
      if (alive.current) setPending(false);
    }
  }

  if (!open || typeof document === "undefined") return null;
  return createPortal(<div ref={panel} className="contents" onClick={event => event.stopPropagation()}>
    <MediaBrowserDialog open profile="inline" audienceSegment={audienceSegment}
      onClose={() => { if (!busy.current) close.current(); }} submitting={pending}
      title="Chọn ảnh INLINE cho Watch" description="Chọn một ảnh làm ảnh đại diện của đồng hồ."
      contextImage={{ src: currentImage?.url, title }}
      selectedKey={currentImage?.key ?? null} selectedKeys={selectedKeys} selectionMode="multiple" maxSelection={1}
      enableRecycle={false} submitLabel={pending ? "Đang lưu…" : "Gắn ảnh INLINE"}
      footerLeadingAction={error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : undefined}
      footerHint={error ? "Bạn có thể thử lại với ảnh đang chọn." : "Chỉ chọn 1 ảnh INLINE."}
      onSubmit={keys => { if (keys[0]) void save(keys[0]); }}/>
  </div>, document.body);
}
