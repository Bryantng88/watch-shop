"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Brush, Eraser, Eye, Hand, Loader2, Minus, Plus, Undo2 } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { COVER_MASK_LIMITS, paintCoverMaskStroke, replayCoverMask, type CoverMaskPoint, type CoverMaskStroke } from "../../shared/cover-mask";
import styles from "./CoverImageEditorDialog.module.css";

export type CoverMaskTool = "keep" | "erase" | "pan" | null;
type Props = {
  productId: string; sourceStorageKey: string; cutoutStorageKey: string;
  tool: CoverMaskTool; onToolChange: (value: CoverMaskTool) => void;
  strokes: CoverMaskStroke[]; onChange: (value: CoverMaskStroke[]) => void;
  disabled: boolean; onBusy: (value: boolean) => void; onError: (value: string | null) => void;
};
type Resource = { width: number; height: number; pixels: ImageData; base: Uint8Array; original: ImageBitmap; work: HTMLCanvasElement };
type Drag = { id: number; x: number; y: number; panX: number; panY: number; stroke?: CoverMaskStroke; budget: { used: number } };

export function CoverMaskEditor(props: Props) {
  const latest = useRef(props); latest.current = props;
  const frame = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), cursor = useRef<HTMLSpanElement>(null);
  const resource = useRef<Resource | null>(null), drag = useRef<Drag | null>(null);
  const view = useRef({ zoom: 1, x: 0, y: 0 }), guide = useRef(true), brush = useRef(28);
  const [zoom, setZoom] = useState(1), [showGuide, setShowGuide] = useState(true), [size, setSize] = useState(28);
  const [activated, setActivated] = useState(false), [loading, setLoading] = useState(false), [ready, setReady] = useState(false), [retry, setRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const active = props.tool !== null;
  const shouldLoad = active || activated;
  useEffect(() => { if (active) setActivated(true); }, [active]);

  const geometry = useCallback(() => {
    const r = resource.current, box = frame.current?.getBoundingClientRect();
    if (!r || !box || !box.width || !box.height) return null;
    const scale = Math.min((box.width - 24) / r.width, (box.height - 24) / r.height) * view.current.zoom;
    const width = r.width * scale, height = r.height * scale;
    const maxX = Math.max(0, (width - box.width) / 2 + box.width / 4), maxY = Math.max(0, (height - box.height) / 2 + box.height / 4);
    view.current.x = Math.max(-maxX, Math.min(maxX, view.current.x)); view.current.y = Math.max(-maxY, Math.min(maxY, view.current.y));
    return { box, scale, left: (box.width - width) / 2 + view.current.x, top: (box.height - height) / 2 + view.current.y, width, height };
  }, []);
  const draw = useCallback(() => {
    const r = resource.current, g = geometry(), target = canvas.current;
    if (!r || !g || !target) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), width = Math.round(g.box.width * dpr), height = Math.round(g.box.height * dpr);
    if (target.width !== width || target.height !== height) { target.width = width; target.height = height; }
    const ctx = target.getContext("2d"); if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, g.box.width, g.box.height);
    if (guide.current) { ctx.globalAlpha = 0.2; ctx.drawImage(r.original, g.left, g.top, g.width, g.height); ctx.globalAlpha = 1; }
    ctx.drawImage(r.work, g.left, g.top, g.width, g.height);
  }, [geometry]);
  const report = useCallback((message: string | null) => { setError(message); latest.current.onError(message); }, []);
  const rebuild = useCallback(() => {
    const r = resource.current; if (!r) return { used: 0 };
    for (let i = 0; i < r.base.length; i++) r.pixels.data[i * 4 + 3] = r.base[i];
    const budget = replayCoverMask({ data: r.pixels.data, width: r.width, height: r.height, stride: 4, offset: 3 }, latest.current.strokes);
    r.work.getContext("2d")!.putImageData(r.pixels, 0, 0); draw();
    return budget;
  }, [draw]);

  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController(); let original: ImageBitmap | null = null, cutout: ImageBitmap | null = null;
    let live = true, timedOut = false;
    const timer = window.setTimeout(() => { timedOut = true; controller.abort(); setLoading(false); latest.current.onBusy(false); report("Tải ảnh quá lâu. Hãy thử lại."); }, 60000);
    setLoading(true); setReady(false); report(null); latest.current.onBusy(true);
    const url = new URL(`/api/admin/watches/${props.productId}/storefront-image/mask`, window.location.origin);
    url.searchParams.set("sourceStorageKey", props.sourceStorageKey); url.searchParams.set("storageKey", props.cutoutStorageKey);
    const load = async (image: string) => {
      const endpoint = new URL(url); endpoint.searchParams.set("image", image);
      const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body?.error || "Chưa tải được ảnh để chỉnh. Hãy thử lại."); }
      const bytes = await response.blob();
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      return createImageBitmap(bytes);
    };
    void (async () => {
      try {
        // Decode sequentially, keeping peak canvas/bitmap memory bounded on phones.
        original = await load("source"); cutout = await load("cutout");
        if (controller.signal.aborted) return;
        if (original.width !== cutout.width || original.height !== cutout.height || original.width * original.height > COVER_MASK_LIMITS.pixels)
          throw new Error("Ảnh gốc và vùng tách nền không khớp. Hãy xóa phông lại.");
        const work = document.createElement("canvas"); work.width = original.width; work.height = original.height;
        const ctx = work.getContext("2d", { willReadFrequently: true }); if (!ctx) throw new Error("Trình duyệt chưa hỗ trợ cọ chỉnh ảnh.");
        ctx.drawImage(cutout, 0, 0); const alphaPixels = ctx.getImageData(0, 0, work.width, work.height);
        const base = new Uint8Array(work.width * work.height);
        for (let i = 0; i < base.length; i++) base[i] = alphaPixels.data[i * 4 + 3];
        ctx.clearRect(0, 0, work.width, work.height); ctx.drawImage(original, 0, 0);
        resource.current = { width: work.width, height: work.height, pixels: ctx.getImageData(0, 0, work.width, work.height), base, original, work };
        original = null; cutout.close(); cutout = null;
        view.current = { zoom: 1, x: 0, y: 0 }; setZoom(1); rebuild(); setReady(true);
      } catch (cause) { if (live) report(timedOut ? "Tải ảnh quá lâu. Hãy thử lại." : cause instanceof Error && !["TypeError", "AbortError", "InvalidStateError"].includes(cause.name) ? cause.message : "Chưa tải được ảnh để chỉnh. Hãy thử lại."); }
      finally { window.clearTimeout(timer); original?.close(); cutout?.close(); if (live) { setLoading(false); latest.current.onBusy(false); } }
    })();
    return () => { live = false; window.clearTimeout(timer); controller.abort(); drag.current = null; resource.current?.original.close(); if (resource.current) resource.current.work.width = 0; resource.current = null; };
  }, [props.productId, props.sourceStorageKey, props.cutoutStorageKey, shouldLoad, retry, rebuild, report]);

  useEffect(() => { if (ready && !drag.current) { try { rebuild(); } catch (cause) { report(cause instanceof Error ? cause.message : "Chưa vẽ được nét cọ."); } } }, [props.strokes, ready, rebuild, report]);
  useEffect(() => { const el = frame.current; if (!el) return; const observer = new ResizeObserver(draw); observer.observe(el); return () => observer.disconnect(); }, [draw]);
  useEffect(() => { if (props.disabled && drag.current) { drag.current = null; rebuild(); } }, [props.disabled, rebuild]);
  const setViewZoom = (next: number) => { view.current.zoom = Math.max(1, Math.min(8, next)); if (view.current.zoom === 1) { view.current.x = 0; view.current.y = 0; } setZoom(view.current.zoom); draw(); };
  const point = (clientX: number, clientY: number): CoverMaskPoint | null => {
    const r = resource.current, g = geometry(); if (!r || !g) return null;
    return { x: Math.max(0, Math.min(1, (clientX - g.box.left - g.left) / g.scale / r.width)), y: Math.max(0, Math.min(1, (clientY - g.box.top - g.top) / g.scale / r.height)) };
  };
  const paint = (stroke: CoverMaskStroke, budget: { used: number }) => {
    const r = resource.current; if (!r) return;
    const bounds = paintCoverMaskStroke({ data: r.pixels.data, width: r.width, height: r.height, stride: 4, offset: 3 }, stroke, budget);
    r.work.getContext("2d")!.putImageData(r.pixels, 0, 0, bounds.left, bounds.top, bounds.width, bounds.height); draw();
  };
  const cancel = () => { if (!drag.current) return; drag.current = null; rebuild(); };
  const undo = () => { if (resource.current) report(null); if (drag.current) cancel(); else latest.current.onChange(latest.current.strokes.slice(0, -1)); };
  const enabled = ready && !props.disabled;
  return <div className={styles.maskEditor} data-active={active}>
    <div className={styles.maskToolbar} role="toolbar" aria-label="Cọ chỉnh ảnh Cover">
      <div className={styles.maskActions}>
        <AdminButton variant="quiet" density="compact" disabled={props.disabled} aria-pressed={props.tool === "keep"} onClick={() => props.onToolChange(props.tool === "keep" ? null : "keep")}><Brush aria-hidden="true"/>Giữ lại</AdminButton>
        <AdminButton variant="quiet" density="compact" disabled={props.disabled} aria-pressed={props.tool === "erase"} onClick={() => props.onToolChange(props.tool === "erase" ? null : "erase")}><Eraser aria-hidden="true"/>Xóa</AdminButton>
        <AdminButton variant="quiet" density="compact" iconOnly aria-label="Di chuyển ảnh" title="Di chuyển ảnh" disabled={props.disabled} aria-pressed={props.tool === "pan"} onClick={() => props.onToolChange(props.tool === "pan" ? null : "pan")}><Hand/></AdminButton>
        <AdminButton variant="quiet" density="compact" iconOnly aria-label="Hoàn tác nét cọ" title="Hoàn tác nét cọ (Ctrl/Cmd Z)" disabled={props.disabled || !props.strokes.length} onClick={undo}><Undo2/></AdminButton>
      </div>
      {active && <div className={styles.maskSettings}>
        <label>Cỡ cọ<input aria-label="Cỡ cọ" type="range" min={8} max={80} step={2} value={size} disabled={!enabled || props.tool === "pan"} onChange={e => { const next = Number(e.target.value); brush.current = next; setSize(next); }}/></label>
        <AdminButton variant="quiet" density="compact" iconOnly aria-label="Thu nhỏ ảnh" disabled={!enabled || zoom <= 1} onClick={() => setViewZoom(zoom / 1.25)}><Minus/></AdminButton>
        <AdminButton variant="quiet" density="compact" aria-label="Vừa khung" title="Vừa khung" disabled={!enabled} onClick={() => setViewZoom(1)}>{Math.round(zoom * 100)}%</AdminButton>
        <AdminButton variant="quiet" density="compact" iconOnly aria-label="Phóng to ảnh" disabled={!enabled || zoom >= 8} onClick={() => setViewZoom(zoom * 1.25)}><Plus/></AdminButton>
        <AdminButton variant="quiet" density="compact" iconOnly aria-label="Hiện ảnh gốc mờ" title="Hiện ảnh gốc mờ" aria-pressed={showGuide} disabled={!enabled} onClick={() => { guide.current = !guide.current; setShowGuide(guide.current); draw(); }}><Eye/></AdminButton>
      </div>}
    </div>
    <div ref={frame} className={styles.maskStage} hidden={!active} data-tool={props.tool} aria-busy={loading}>
      <canvas ref={canvas} tabIndex={0} aria-label="Vùng chỉnh ảnh bằng cọ" aria-describedby="cover-mask-hint"
        onKeyDown={e => { if (!enabled) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.stopPropagation(); undo(); }
          else if (e.key === "+" || e.key === "=") { e.preventDefault(); setViewZoom(zoom * 1.25); } else if (e.key === "-") { e.preventDefault(); setViewZoom(zoom / 1.25); }
          else if (e.key === "0") { e.preventDefault(); setViewZoom(1); }
          else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) { e.preventDefault(); view.current.x += e.key === "ArrowLeft" ? -30 : e.key === "ArrowRight" ? 30 : 0; view.current.y += e.key === "ArrowUp" ? -30 : e.key === "ArrowDown" ? 30 : 0; draw(); } }}
        onPointerDown={e => {
          if (!enabled || !props.tool || e.button !== 0 || !e.isPrimary) return;
          e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); report(null);
          try {
            const budget = rebuild(), p = point(e.clientX, e.clientY), r = resource.current, g = geometry(); if (!p || !r || !g) return;
            if (props.tool !== "pan" && props.strokes.length >= COVER_MASK_LIMITS.strokes) throw new Error("Tối đa 100 nét cọ mỗi lần áp dụng.");
            const stroke = props.tool === "pan" ? undefined : { mode: props.tool, radius: Math.max(0.0001, Math.min(1, brush.current / 2 / g.scale / Math.min(r.width, r.height))), points: [p] };
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, panX: view.current.x, panY: view.current.y, stroke, budget };
            if (stroke) paint(stroke, budget); e.currentTarget.setPointerCapture(e.pointerId);
          } catch (cause) { cancel(); report(cause instanceof Error ? cause.message : "Chưa vẽ được nét cọ."); }
        }}
        onPointerMove={e => {
          const g = geometry(); if (g && cursor.current) { cursor.current.style.width = cursor.current.style.height = brush.current + "px"; cursor.current.style.transform = `translate(${e.clientX - g.box.left - brush.current / 2}px,${e.clientY - g.box.top - brush.current / 2}px)`; cursor.current.style.display = props.tool && props.tool !== "pan" && enabled ? "block" : "none"; }
          const current = drag.current; if (!current || current.id !== e.pointerId) return;
          try {
            if (!current.stroke) { view.current.x = current.panX + e.clientX - current.x; view.current.y = current.panY + e.clientY - current.y; draw(); return; }
            const p = point(e.clientX, e.clientY), r = resource.current; if (!p || !r || !g) return;
            const previous = current.stroke.points.at(-1)!;
            if (Math.hypot((p.x - previous.x) * r.width * g.scale, (p.y - previous.y) * r.height * g.scale) < 2) return;
            const total = props.strokes.reduce((n, stroke) => n + stroke.points.length, 0);
            if (current.stroke.points.length >= COVER_MASK_LIMITS.pointsPerStroke || total + current.stroke.points.length >= COVER_MASK_LIMITS.points) throw new Error("Nét cọ quá dài. Hãy áp dụng từng đợt nhỏ.");
            current.stroke.points.push(p); paint({ ...current.stroke, points: [previous, p] }, current.budget);
          } catch (cause) { cancel(); report(cause instanceof Error ? cause.message : "Chưa vẽ được nét cọ."); }
        }}
        onPointerUp={e => { const current = drag.current; if (!current || current.id !== e.pointerId) return; drag.current = null; if (current.stroke) props.onChange([...props.strokes, current.stroke]); if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}
        onPointerCancel={cancel} onLostPointerCapture={cancel} onPointerLeave={() => { if (cursor.current) cursor.current.style.display = "none"; }}
      />
      <span ref={cursor} className={styles.maskCursor} aria-hidden="true"/>
      {loading && <div className={styles.processing} role="status"><Loader2 className={styles.spin}/><span>Đang chuẩn bị cọ…</span></div>}
      {error && <div className={styles.maskLoadError} role="alert">{error}<AdminButton variant="secondary" density="compact" onClick={() => { report(null); setRetry(n => n + 1); }}>Thử tải lại ảnh</AdminButton></div>}
    </div>
    {active && <p id="cover-mask-hint" className={styles.previewHint}>Tô lên vùng cần giữ hoặc xóa. Dùng Di chuyển khi phóng to; Ctrl/Cmd Z để hoàn tác. Chọn Kết quả để xem và chỉnh bố cục Cover.</p>}
  </div>;
}
