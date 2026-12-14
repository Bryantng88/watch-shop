"use client";
/* eslint-disable @next/next/no-img-element -- Signed/blob Media previews retain exact processor bytes. */

import { AdminButton, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Sparkles, ZoomIn, ZoomOut } from "lucide-react";

import type { PickedMediaItem } from "@/components/media/MediaPickerMulti";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";
import { useSharpLivePreview } from "./useSharpLivePreview";
import { AdminFormDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminImageEditorWorkspace, ADMIN_IMAGE_EDITOR_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminImageEditorWorkspace";
import {DialColorControls,DialColorPreview} from "./DialColorControls";
import type {DialColorAdjustment} from "../shared/dial-color";
import styles from "./SharpMediaDialog.module.css";

type Preset = {
  dialColor?: DialColorAdjustment;
  brightness: number;
  saturation: number;
  contrast: number;
  metalEnhance: number;
  sharpen: number;
  zoom: number;
  rotation: number;
  cropAspect: "original" | "square" | "portrait" | "landscape";
  cropOffsetX: number;
  cropOffsetY: number;
};
type Result = { storageKey: string; sourceStorageKey: string; cached?: boolean };
type ItemState = { status: "idle" | "processing" | "done" | "error"; result?: Result; error?: string };

const DEFAULT_PRESET: Preset = {
  brightness: 0,
  saturation: 100,
  contrast: 0,
  metalEnhance: 6,
  sharpen: 6,
  zoom: 100,
  rotation: 0,
  cropAspect: "original",
  cropOffsetX: 0,
  cropOffsetY: 0,
};

const QUICK_PRESETS = [10, 15, 20] as const;

export default function SharpMediaDialog({
  open,
  processUrl,
  images,
  onClose,
  onApply,
  onBeforeApply,
  title = "Xử lý Sharp cho Gallery",
  description = "Ảnh gốc được giữ trong Media Core. Kết quả chỉ thay vào Gallery sau khi bạn bấm Áp dụng.",
  applyLabel = "Áp dụng vào Gallery",
}: {
  open: boolean;
  processUrl: string;
  images: PickedMediaItem[];
  onClose: () => void;
  onApply: (replacements: Map<string, PickedMediaItem>) => void;
  onBeforeApply?: (replacements: Map<string, PickedMediaItem>) => Promise<void>;
  title?: string;
  description?: string;
  applyLabel?: string;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const [preset, setPreset] = useState<Preset>(DEFAULT_PRESET);
  const [presetsByKey, setPresetsByKey] = useState<Record<string, Preset>>({});
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [presetScope, setPresetScope] = useState<"active" | "selected">("selected");
  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [largePreview, setLargePreview] = useState<{ src: string; name: string } | null>(null);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [showOriginal, setShowOriginal] = useState(false);
  const keys = useMemo(() => images.map((item) => item.key).filter(Boolean), [images]);

  useEffect(() => {
    if (!open) return;
    setSelected(new Set(keys));
    setUnavailable(new Set());
    setStates({});
    setPresetsByKey({});
    setActiveKey(keys[0] ?? null);
    setPreset(DEFAULT_PRESET);
    setRunning(false);
    setLargePreview(null);
    setPreviewZoom(100);
    setShowOriginal(false);
  }, [open, keys]);

  const completed = Object.values(states).filter((state) => state.status === "done").length;
  const activeImage = images.find((item) => item.key === activeKey) ?? null;
  const activeState = activeKey ? states[activeKey] : undefined;
  const activePreviewKey = activeState?.result?.storageKey ?? activeImage?.key;
  const activePreviewSrc = activePreviewKey ? resolveMediaPreviewSrc(activePreviewKey) : null;
  const exactPreviewUrl = processUrl.includes("/watches/") ? `${processUrl}/preview` : null;
  const livePreview = useSharpLivePreview({
    enabled: Boolean(open && activeKey && exactPreviewUrl && !running && !applying),
    url: exactPreviewUrl,
    body: { storageKey: activeKey, preset },
  });
  const renderedPreviewSrc = livePreview.src || activePreviewSrc;

  if (!open) return null;

  const updatePreset = (next: Preset | ((current: Preset) => Preset)) => {
    let value = typeof next === "function" ? next(preset) : next;
    const geometryChanged = (["zoom","rotation","cropAspect","cropOffsetX","cropOffsetY"] as const).some(key=>value[key]!==preset[key]);
    const clearDial=geometryChanged||value===DEFAULT_PRESET;
    if(clearDial)value={...value,dialColor:undefined};
    setPreset(value);
    setShowOriginal(false);
    if (!activeKey) return;
    const targets = presetScope === "selected" ? Array.from(selected) : [activeKey];
    if(!targets.includes(activeKey))targets.push(activeKey);
    setPresetsByKey((presets) => Object.fromEntries([
      ...Object.entries(presets),
      ...targets.map((key) => [key, {...value,dialColor:clearDial?undefined:key===activeKey?value.dialColor:presets[key]?.dialColor}] as const),
    ]));
    setStates((items) => {
      const copy = { ...items };
      targets.forEach((key) => delete copy[key]);
      return copy;
    });
  };

  const updateDialColor=(dialColor:DialColorAdjustment|undefined)=>{
    if(!activeKey)return;
    const value={...preset,dialColor};setPreset(value);setShowOriginal(false);
    setPresetsByKey(current=>({...current,[activeKey]:value}));
    setStates(current=>{const copy={...current};delete copy[activeKey];return copy;});
  };

  const resetPreset = () => {
    updatePreset(DEFAULT_PRESET);
  };

  const processOne = async (key: string, presetSnapshot = presetsByKey[key] ?? (key === activeKey ? preset : DEFAULT_PRESET)) => {
    setStates((current) => ({ ...current, [key]: { status: "processing" } }));
    try {
      const response = await fetch(processUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ storageKey: key, preset: presetSnapshot }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.data?.storageKey) throw new Error(json?.error || "Sharp không trả về ảnh Gallery.");
      setStates((current) => ({ ...current, [key]: { status: "done", result: json.data } }));
    } catch (error) {
      setStates((current) => ({
        ...current,
        [key]: { status: "error", error: error instanceof Error ? error.message : "Xử lý thất bại." },
      }));
    }
  };

  const run = async () => {
    const queue = Array.from(selected).filter((key) => states[key]?.status !== "done");
    if (!queue.length) return;
    setRunning(true);
    const snapshots = Object.fromEntries(queue.map((key) => [key, presetsByKey[key] ?? (key === activeKey ? preset : DEFAULT_PRESET)]));
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        const key = queue[cursor++];
        await processOne(key, snapshots[key]);
      }
    };
    // High-resolution Sharp pipelines can use a large amount of memory. Run
    // one item at a time so two images cannot exhaust the app container.
    await worker();
    setRunning(false);
  };

  const runActivePreview = async () => {
    if (!activeKey || running) return;
    setRunning(true);
    await processOne(activeKey);
    setRunning(false);
  };

  const retryOne = async (key: string) => {
    if (running || applying) return;
    setRunning(true);
    try { await processOne(key); } finally { setRunning(false); }
  };

  const apply = async () => {
    const replacements = new Map<string, PickedMediaItem>();
    for (const [sourceKey, state] of Object.entries(states)) {
      if (state.status !== "done" || !state.result) continue;
      replacements.set(sourceKey, {
        key: state.result.storageKey,
        url: resolveMediaPreviewSrc(state.result.storageKey) || null,
        name: `Sharp - ${sourceKey.split("/").pop() || "gallery.jpg"}`,
      });
    }
    setApplying(true);
    try {
      await onBeforeApply?.(replacements);
      onApply(replacements);
      onClose();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Không thể áp dụng ảnh Sharp.");
    } finally {
      setApplying(false);
    }
  };

  const busy = running || applying;
  const previewSource = showOriginal ? (activeImage ? resolveMediaPreviewSrc(activeImage.key) : null) : renderedPreviewSrc;
  const openLarge = (src: string, name: string) => { setPreviewZoom(100); setLargePreview({ src, name }); };
  const range = (key: Exclude<keyof Preset, "cropAspect" | "dialColor">, label: string, min: number, max: number, suffix = "%") => <label className={styles.range} key={key}>
    <span>{label}<output>{preset[key]}{suffix}</output></span>
    <input aria-label={label} type="range" min={min} max={max} step={1} value={preset[key]} onChange={event => updatePreset(current => ({ ...current, [key]: Number(event.target.value) }))}/>
  </label>;
  return <>
    <AdminFormDialog layout="media" title={title} description={description} busy={busy || Boolean(largePreview)} onClose={onClose}
      footer={<div className={styles.footer} style={ADMIN_IMAGE_EDITOR_STYLE}>
        <span role="status">{running ? "Đang xử lý lần lượt…" : completed ? `${completed} ảnh sẵn sàng áp dụng` : "Ảnh gốc được giữ lại. Tạo preview trước khi áp dụng."}</span>
        <div><AdminButton variant="secondary" onClick={onClose} disabled={busy}>Đóng</AdminButton>
          <AdminButton variant="secondary" onClick={() => void run()} disabled={busy || selected.size === 0}><Sparkles aria-hidden="true"/>{running ? "Đang xử lý…" : `Xử lý ${selected.size} ảnh đã chọn`}</AdminButton>
          <AdminButton variant="primary" onClick={() => void apply()} disabled={busy || completed === 0}>{applying ? "Đang áp dụng…" : applyLabel}</AdminButton></div>
      </div>}>
      <AdminImageEditorWorkspace preview={<section className={styles.previewPane} aria-label="Xem trước Media">
        <div className={styles.previewToolbar}>
          <div className={styles.segment} role="group" aria-label="So sánh ảnh">
            <AdminButton variant="quiet" density="compact" aria-pressed={!showOriginal} onClick={() => setShowOriginal(false)} disabled={busy}>Kết quả</AdminButton>
            <AdminButton variant="quiet" density="compact" aria-pressed={showOriginal} onClick={() => setShowOriginal(true)} disabled={busy}>Trước xử lý</AdminButton>
          </div>
          {previewSource && <AdminButton variant="quiet" density="compact" onClick={() => openLarge(previewSource, activeImage?.name || "Media")}><ZoomIn aria-hidden="true"/>Xem lớn</AdminButton>}
        </div>
        <div className={styles.previewStage}>
          {preset.dialColor && !showOriginal && livePreview.src ? <DialColorPreview src={livePreview.src} alt={activeImage?.name || "Media đang chỉnh"} value={preset.dialColor} onChange={updateDialColor} disabled={busy || livePreview.pending}/> : previewSource ? <img src={previewSource} alt={activeImage?.name || "Media đang chỉnh"} className={styles.previewImage}
            style={!showOriginal && !livePreview.src && activeState?.status !== "done" ? {
              transform: `rotate(${preset.rotation}deg) scale(${preset.zoom / 100}) translate(${preset.cropOffsetX / 4}%, ${preset.cropOffsetY / 4}%)`,
              filter: `brightness(${100 + preset.brightness}%) saturate(${preset.saturation}%) contrast(${100 + preset.contrast}%)`,
            } : undefined}/> : <span>Chọn ảnh để xem trước</span>}
          {livePreview.pending && <span className={styles.previewStatus} role="status">Sharp đang cập nhật…</span>}
        </div>
        <div className={styles.previewCaption}><span title={activeImage?.name || activeImage?.key}>{activeImage?.name || activeImage?.key || "Chưa có ảnh"}</span>
          <AdminButton variant="secondary" density="compact" onClick={() => void runActivePreview()} disabled={busy || !activeImage || unavailable.has(activeImage.key)}><Sparkles aria-hidden="true"/>{activeState?.status === "done" ? "Tạo lại preview ảnh này" : "Tạo preview ảnh này"}</AdminButton>
        </div>
        {livePreview.error && <p className={styles.error} role="alert">{livePreview.error} Bạn có thể tạo preview ảnh này để thử lại.</p>}
        {!exactPreviewUrl && <p className={styles.hint}>Xem trước nhanh là mô phỏng. Tạo preview để kiểm tra crop và kết quả Sharp chính xác.</p>}
        <div className={styles.selectionHeading}><span>Đã chọn {selected.size}/{images.length} ảnh</span>
          <AdminButton variant="quiet" density="compact" disabled={busy} onClick={() => setSelected(selected.size === images.length - unavailable.size ? new Set() : new Set(keys.filter(key => !unavailable.has(key))))}>{selected.size === images.length - unavailable.size ? "Bỏ chọn tất cả" : "Chọn tất cả"}</AdminButton>
        </div>
        <div className={styles.filmstrip} aria-label="Danh sách ảnh Media">
          {images.map((item, index) => {
            const state = states[item.key] ?? { status: "idle" as const };
            const resultKey = state.result?.storageKey;
            const src = resolveMediaPreviewSrc(resultKey || item.key) || undefined;
            const checked = selected.has(item.key);
            return <div key={item.key} className={styles.thumbnail} data-active={activeKey === item.key}>
              <AdminButton variant="contextual" className={styles.thumbnailImage} disabled={busy} aria-label={`Chỉnh ảnh ${index + 1}: ${item.name || item.key}`} aria-pressed={activeKey === item.key}
                onClick={() => { setActiveKey(item.key); setPreset(presetsByKey[item.key] ?? DEFAULT_PRESET); setShowOriginal(false); }}>
                <img src={src} alt={item.name || "Media"} onError={() => {
                  if (resultKey) { setStates(current => ({ ...current, [item.key]: { status: "error", error: "Preview Sharp không còn khả dụng. Hãy tạo preview lại." } })); return; }
                  setUnavailable(current => new Set(current).add(item.key));
                  setSelected(current => { const next = new Set(current); next.delete(item.key); return next; });
                }}/>
                {state.status === "processing" && <Loader2 className={styles.spinner} aria-label="Đang xử lý ảnh"/>}
              </AdminButton>
              <label className={styles.thumbnailSelect}><input type="checkbox" aria-label={`Chọn ảnh ${index + 1}`} checked={checked} disabled={busy || unavailable.has(item.key)} onChange={() => setSelected(current => { const next = new Set(current); if (next.has(item.key)) next.delete(item.key); else next.add(item.key); return next; })}/><span>{index + 1}</span></label>
              {src && <AdminButton iconOnly variant="quiet" density="compact" className={styles.thumbnailZoom} aria-label={`Xem lớn ảnh ${index + 1}`} onClick={() => openLarge(src, item.name || "Media")}><ZoomIn aria-hidden="true"/></AdminButton>}
              <div className={styles.itemStatus}>
                {state.status === "done" ? <span>Đã có preview{state.result?.cached ? " · cache" : ""}</span> : unavailable.has(item.key) ? <span className={styles.error}>Mất ảnh nguồn</span> : state.status === "error" ? <><span className={styles.error} title={state.error}>{state.error}</span><AdminButton variant="quiet" density="compact" disabled={busy} onClick={() => void retryOne(item.key)}>Thử lại</AdminButton></> : <span>{state.status === "processing" ? "Đang xử lý…" : "Chờ xử lý"}</span>}
              </div>
            </div>;
          })}
        </div>
      </section>} tools={<fieldset className={styles.controls} disabled={busy} aria-label="Công cụ Sharp Media">
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h3>Phạm vi chỉnh sửa</h3><AdminButton variant="quiet" density="compact" onClick={resetPreset}>Đặt lại</AdminButton></div>
          <div className={styles.scope} role="group" aria-label="Phạm vi thông số">
            <AdminButton variant="quiet" density="compact" aria-pressed={presetScope === "active"} onClick={() => setPresetScope("active")}>Ảnh đang chỉnh</AdminButton>
            <AdminButton variant="quiet" density="compact" aria-pressed={presetScope === "selected"} onClick={() => setPresetScope("selected")}>{selected.size} ảnh đã chọn</AdminButton>
          </div>
          <p className={styles.hint}>Thông số thay đổi áp dụng cho phạm vi đã chọn.</p>
        </section>
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h3>Ánh sáng & chi tiết</h3></div>
          <div className={styles.quickPresets} role="group" aria-label="Preset tăng sáng">
            {QUICK_PRESETS.map(brightness => <AdminButton variant="quiet" density="compact" key={brightness} aria-label={`Tăng sáng ${brightness}%`} aria-pressed={preset.brightness === brightness && preset.saturation === 92 && preset.contrast === 5} onClick={() => updatePreset(current => ({ ...current, brightness, saturation: 92, contrast: 5 }))}>+{brightness}%</AdminButton>)}
          </div>
          <p className={styles.hint}>Preset: độ bão hòa 92% · tương phản 5%.</p>
          {range("brightness", "Độ sáng toàn ảnh", -20, 40)}
          {range("saturation", "Độ bão hòa", 70, 130)}
          {range("contrast", "Tương phản", -20, 30)}
          {range("metalEnhance", "Chi tiết kim loại", 0, 20)}
          {range("sharpen", "Độ nét", 0, 20)}
        </section>
        {exactPreviewUrl && <DialColorControls value={preset.dialColor} onChange={updateDialColor} disabled={!activeKey}/> }
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h3>Cắt & căn chỉnh</h3></div>
          <label className={styles.select}>Tỉ lệ crop<select value={preset.cropAspect} onChange={event => updatePreset(current => ({ ...current, cropAspect: event.target.value as Preset["cropAspect"] }))}>
            <option value="original">Giữ tỉ lệ ảnh</option><option value="square">Vuông · 1:1</option><option value="portrait">Dọc · 4:5</option><option value="landscape">Ngang · 5:4</option>
          </select></label>
          {range("zoom", "Thu phóng", 100, 250)}{range("rotation", "Xoay", -180, 180, "°")}
          <div className={styles.cropPosition}><span>Vùng crop</span><div className={styles.positionGrid} role="group" aria-label="Căn vùng crop">
            {([-100, 0, 100] as const).flatMap((y, row) => ([-100, 0, 100] as const).map((x, column) => <AdminButton variant="contextual" type="button" key={`${x}-${y}`} aria-label={`Lấy vùng ${["trên", "giữa", "dưới"][row]} ${["trái", "giữa", "phải"][column]}`} aria-pressed={preset.cropOffsetX === x && preset.cropOffsetY === y} onClick={() => updatePreset(current => ({ ...current, cropOffsetX: x, cropOffsetY: y }))}><span/></AdminButton>))}
          </div></div>
          <p className={styles.hint}>Chọn vùng chứa chủ thể để đưa vào giữa ảnh kết quả.</p>
          <details className={styles.details}><AdminDisclosureSummary>Tinh chỉnh vùng crop</AdminDisclosureSummary>{range("cropOffsetX", "Tinh chỉnh vùng crop ngang", -100, 100, "")}{range("cropOffsetY", "Tinh chỉnh vùng crop dọc", -100, 100, "")}</details>
        </section>
      </fieldset>}/>
    </AdminFormDialog>
    {largePreview && <AdminFormDialog layout="media" title={largePreview.name} onClose={() => setLargePreview(null)} footer={<div className={styles.zoomToolbar}>
      <AdminButton iconOnly variant="quiet" aria-label="Thu nhỏ" onClick={() => setPreviewZoom(value => Math.max(50, value - 25))}><ZoomOut aria-hidden="true"/></AdminButton>
      <AdminButton variant="quiet" onClick={() => setPreviewZoom(100)}>{previewZoom}%</AdminButton>
      <AdminButton iconOnly variant="quiet" aria-label="Phóng lớn" onClick={() => setPreviewZoom(value => Math.min(400, value + 25))}><ZoomIn aria-hidden="true"/></AdminButton>
      <AdminButton variant="secondary" onClick={() => setLargePreview(null)}>Đóng xem lớn</AdminButton>
    </div>}><div className={styles.largePreview} style={ADMIN_IMAGE_EDITOR_STYLE}><img src={largePreview.src} alt={largePreview.name} style={{ width: `${previewZoom}%`, maxWidth: "none" }}/></div></AdminFormDialog>}
  </>;
}
