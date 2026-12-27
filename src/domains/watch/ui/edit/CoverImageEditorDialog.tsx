"use client";
/* eslint-disable @next/next/no-img-element -- Signed and blob previews must retain exact PNG bytes. */

import { useEffect, useState } from "react";
import { AlignCenter, FlipHorizontal2, Loader2, RotateCcw, RotateCw, Sparkles } from "lucide-react";
import { AdminButton, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminImageEditorWorkspace, ADMIN_IMAGE_EDITOR_STYLE as editorStyle } from "@/domains/shared/ui/admin-design-contract/AdminImageEditorWorkspace";
import { AdminFormDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { useSharpLivePreview } from "@/domains/media/client/useSharpLivePreview";
import { type CoverImageAdjustment } from "../../shared/cover-image-adjustment";
import styles from "./CoverImageEditorDialog.module.css";
import { CoverMaskEditor, type CoverMaskTool } from "./CoverMaskEditor";
import type { CoverMaskEdit, CoverMaskStroke } from "../../shared/cover-mask";
import { COVER_TONE_CONTROLS, DEFAULT_COVER_IMAGE_TONE, normalizeCoverImageTone } from "../../shared/cover-image-tone";
import { sharpShadowControls, SHADOW_CONTROL_LIMITS } from "../../shared/sharp-shadow";

type Props = {
  productId: string; title: string; sourceKey: string | null; previewSrc: string | null;
  originalPreviewSrc: string | null; originalSourceKey?: string | null; baseAdjustment: CoverImageAdjustment | null;
  initialValue: CoverImageAdjustment; hasCutout: boolean; canRemoveBackground: boolean;
  removingBackground: boolean; saving: boolean; error?: string | null;
  onClose: () => void; onRemoveBackground: () => void; onAdjustmentChange: (value: CoverImageAdjustment) => void; onApply: (value: CoverImageAdjustment, mask?: CoverMaskEdit) => void;
};

function RangeControl({ label, value, min, max, unit = "%", step = 1, disabled = false, onChange }: {
  label: string; value: number; min: number; max: number; unit?: string; step?: number; disabled?: boolean; onChange: (value: number) => void;
}) {
  return <label className={styles.range}><span>{label}<output>{Number(value.toFixed(1))}{unit}</output></span>
    <input aria-label={label} type="range" min={min} max={max} step={step} disabled={disabled} value={value} onChange={event => onChange(Number(event.target.value))}/>
  </label>;
}

export default function CoverImageEditorDialog(props: Props) {
  const [value, setValue] = useState(props.initialValue);
  const [showOriginal, setShowOriginal] = useState(false);
  const [previewRetry, setPreviewRetry] = useState(0);
  const [maskTool, setMaskTool] = useState<CoverMaskTool>(null);
  const [maskStrokes, setMaskStrokes] = useState<CoverMaskStroke[]>([]);
  const [maskBusy, setMaskBusy] = useState(false), [maskError, setMaskError] = useState<string | null>(null);
  useEffect(() => { setMaskStrokes([]); setMaskTool(null); setMaskError(null); }, [props.originalSourceKey]);
  const maskAvailable = props.hasCutout && Boolean(props.originalSourceKey && props.sourceKey);
  const hasMaskEdits = maskAvailable && maskStrokes.length > 0;
  useEffect(() => { setValue({ ...props.initialValue, shadowMode: props.hasCutout ? props.initialValue.shadowMode : "none" }); }, [props.initialValue, props.hasCutout]);
  const busy = props.removingBackground || props.saving;
  const shadow = sharpShadowControls(value);
  const tone = normalizeCoverImageTone(value.tone);
  const preview = useSharpLivePreview({
    enabled: Boolean(props.sourceKey && props.baseAdjustment && !busy && !maskTool && !showOriginal),
    url: hasMaskEdits ? `/api/admin/watches/${props.productId}/storefront-image/mask?retry=${previewRetry}` : `/api/admin/watches/${props.productId}/storefront-image/sharp/preview?retry=${previewRetry}`,
    body: hasMaskEdits ? { action: "preview", storageKey: props.sourceKey, sourceStorageKey: props.originalSourceKey, strokes: maskStrokes, adjustment: value } : { storageKey: props.sourceKey, adjustment: value, baseAdjustment: props.baseAdjustment }, delay: 450,
  });
  const change = (next: CoverImageAdjustment) => {
    setShowOriginal(false); setValue(next); props.onAdjustmentChange(next);
  };
  const update = <K extends keyof CoverImageAdjustment>(key: K, next: CoverImageAdjustment[K]) => change({ ...value, [key]: next });
  const reset = () => change({ ...value, horizontalAlignment: "center", verticalAlignment: "center", horizontalOffsetPercent: 0, verticalOffsetPercent: 0, orientationDegrees: 0, rotationDegrees: 0, flipHorizontal: false, zoomPercent: props.hasCutout ? 80 : 100 });
  const previewSrc = showOriginal ? props.originalPreviewSrc : preview.src || props.previewSrc;
  const error = props.error || (maskTool ? maskError : preview.error);
  return <AdminFormDialog layout="media" title="Xử lý ảnh Cover" description={props.title} busy={busy} onClose={props.onClose}
    footer={<div className={styles.footer} style={editorStyle}>
      <span>Áp dụng tạo ảnh chờ xác nhận Cover.</span>
      <div><AdminButton variant="secondary" onClick={props.onClose} disabled={busy}>Đóng</AdminButton>
        <AdminButton variant="primary" onClick={() => props.onApply(value, hasMaskEdits ? { sourceStorageKey: props.originalSourceKey!, strokes: maskStrokes } : undefined)} disabled={busy || (!maskTool && preview.pending) || (Boolean(maskTool) && maskBusy) || Boolean(maskTool ? maskError : preview.error) || !props.sourceKey}>
          {props.saving && <Loader2 className={styles.spin} aria-hidden="true"/>}{props.saving ? "Đang áp dụng…" : "Áp dụng ảnh"}
        </AdminButton></div>
    </div>}>
    <AdminImageEditorWorkspace preview={
      <section className={styles.previewPane} aria-label="Xem trước ảnh">
        <div className={styles.previewToolbar}>
          <div role="group" aria-label="So sánh ảnh" className={styles.segment}>
            <AdminButton variant="contextual" density="compact" aria-pressed={!showOriginal && !maskTool} onClick={() => { setShowOriginal(false); setMaskTool(null); setMaskError(null); }}>Kết quả</AdminButton>
            <AdminButton variant="contextual" density="compact" aria-pressed={showOriginal && !maskTool} onClick={() => { setShowOriginal(true); setMaskTool(null); }}>Trước xử lý</AdminButton>
          </div>
          <span className={styles.previewStatus} role="status">{props.removingBackground ? "Đang xóa phông…" : props.saving ? "Đang áp dụng…" : !maskTool && !showOriginal && preview.pending ? "Đang cập nhật…" : ""}</span>
        </div>
        {maskAvailable && <CoverMaskEditor productId={props.productId} sourceStorageKey={props.originalSourceKey!} cutoutStorageKey={props.sourceKey!}
          tool={maskTool} onToolChange={tool => { setMaskTool(tool); setShowOriginal(false); }} strokes={maskStrokes} onChange={setMaskStrokes}
          disabled={busy} onBusy={setMaskBusy} onError={setMaskError}/>}
        {props.hasCutout && !maskAvailable && <p className={styles.previewHint}>Chọn lại ảnh gốc và xóa phông để dùng cọ Giữ lại / Xóa.</p>}
        <div className={styles.previewStage} hidden={Boolean(maskTool)} data-admin-preserve-colors data-transparent={!showOriginal && value.backgroundMode === "transparent"}>
          {previewSrc ? /* PNG/blob preview must not be optimized or re-encoded. */ <img src={previewSrc} alt={showOriginal ? "Ảnh trước xử lý" : "Ảnh Cover sau xử lý"} className={styles.previewImage}/> : <span>Chưa có ảnh xem trước</span>}
          {props.removingBackground && <div className={styles.processing}><Loader2 className={styles.spin} aria-hidden="true"/><span>Đang tách đồng hồ khỏi nền</span></div>}
        </div>
        <p className={styles.previewHint}>Ảnh gốc được giữ lại. Xem kỹ viền đồng hồ trước khi áp dụng.</p>
      </section>} tools={<fieldset className={styles.controls} disabled={busy || Boolean(maskTool)} aria-label="Công cụ xử lý ảnh">
        {error && <div className={styles.error} role="alert">{error}{!props.error && preview.error && <AdminButton variant="quiet" density="compact" onClick={() => setPreviewRetry(current => current + 1)}>Thử lại preview</AdminButton>}</div>}
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h3>Nền & bóng</h3>{props.hasCutout && <span>Đã xóa phông</span>}</div>
          <AdminButton variant="secondary" className={styles.removeButton} onClick={() => { setShowOriginal(false); props.onRemoveBackground(); }} disabled={!props.canRemoveBackground || !props.sourceKey || busy}>
            {props.removingBackground ? <Loader2 className={styles.spin} aria-hidden="true"/> : <Sparkles className={styles.accent} aria-hidden="true"/>}
            {props.removingBackground ? "Đang xóa phông…" : props.hasCutout ? "Xóa phông lại" : "Xóa phông"}
          </AdminButton>
          {!props.canRemoveBackground && <p className={styles.hint}>Xóa phông chưa sẵn sàng. Bạn vẫn có thể căn chỉnh ảnh.</p>}
          <label className={styles.select}>Nền<select value={value.backgroundMode} disabled={!props.hasCutout} onChange={event => update("backgroundMode", event.target.value as CoverImageAdjustment["backgroundMode"])}><option value="white">Trắng</option><option value="transparent">Trong suốt</option></select></label>
          <label className={styles.select}>Bóng<select value={value.shadowMode} disabled={!props.hasCutout} onChange={event => change({ ...value, shadowMode: event.target.value as CoverImageAdjustment["shadowMode"], shadowDistance: undefined, shadowBlur: undefined, shadowOpacity: undefined })}><option value="none">Không bóng</option><option value="soft">Mềm, nhẹ</option><option value="hard">Rõ nét</option><option value="floating">Nổi</option></select></label>
          <RangeControl label="Khoảng cách bóng" value={shadow.distance} {...SHADOW_CONTROL_LIMITS.distance} step={0.5} unit=" px" disabled={!props.hasCutout || value.shadowMode === "none"} onChange={next => update("shadowDistance", next)}/>
          <RangeControl label="Độ mờ viền" value={shadow.blur} {...SHADOW_CONTROL_LIMITS.blur} step={0.5} unit=" px" disabled={!props.hasCutout || value.shadowMode === "none"} onChange={next => update("shadowBlur", next)}/>
          <RangeControl label="Độ đậm" value={shadow.opacity} {...SHADOW_CONTROL_LIMITS.opacity} step={0.5} disabled={!props.hasCutout || value.shadowMode === "none"} onChange={next => update("shadowOpacity", next)}/>
          {props.hasCutout && <p className={styles.hint}>Bóng được dựng từ viền đồng hồ sau khi tách nền.</p>}
          {!props.hasCutout && <p className={styles.hint}>Xóa phông để thay nền và dựng bóng mới.</p>}
        </section>
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h3>Ánh sáng & chi tiết</h3><AdminButton variant="quiet" density="compact" onClick={() => update("tone", { ...DEFAULT_COVER_IMAGE_TONE })}>Đặt lại</AdminButton></div>
          {COVER_TONE_CONTROLS.map(control => <RangeControl key={control.key} label={control.label} value={tone[control.key]} min={control.min} max={control.max} onChange={next => update("tone", { ...tone, [control.key]: next })}/>)}
          <p className={styles.hint}>Nâng vùng tối cho ảnh thiếu sáng; tăng nhẹ chi tiết kim loại và độ nét để giữ bề mặt tự nhiên.</p>
        </section>
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h3>Căn chỉnh</h3><AdminButton variant="quiet" density="compact" onClick={reset}>Đặt lại</AdminButton></div>
          <RangeControl label="Thu phóng" value={value.zoomPercent} min={40} max={200} onChange={next => update("zoomPercent", next)}/>
          <div className={styles.positionRow}><span>Vị trí đồng hồ</span><div className={styles.positionGrid} role="group" aria-label="Căn vị trí đồng hồ">
            {(["top", "center", "bottom"] as const).flatMap((vertical, row) => (["left", "center", "right"] as const).map((horizontal, column) => <AdminButton variant="contextual" type="button" key={`${vertical}-${horizontal}`}
              aria-label={`Căn ${["trên", "giữa", "dưới"][row]} ${["trái", "giữa", "phải"][column]}`}
              aria-pressed={value.horizontalAlignment === horizontal && value.verticalAlignment === vertical}
              onClick={() => change({ ...value, horizontalAlignment: horizontal, verticalAlignment: vertical, horizontalOffsetPercent: 0, verticalOffsetPercent: 0 })}><span/></AdminButton>))}
          </div></div>
          <div className={styles.iconActions}>
            <AdminButton variant="secondary" density="compact" onClick={() => update("orientationDegrees", value.orientationDegrees === 180 ? 90 : value.orientationDegrees === 90 ? 0 : value.orientationDegrees === 0 ? -90 : 180)}><RotateCcw aria-hidden="true"/>Xoay trái</AdminButton>
            <AdminButton variant="secondary" density="compact" onClick={() => update("orientationDegrees", value.orientationDegrees === -90 ? 0 : value.orientationDegrees === 0 ? 90 : value.orientationDegrees === 90 ? 180 : -90)}><RotateCw aria-hidden="true"/>Xoay phải</AdminButton>
            <AdminButton variant="secondary" density="compact" aria-pressed={value.flipHorizontal} onClick={() => update("flipHorizontal", !value.flipHorizontal)}><FlipHorizontal2 aria-hidden="true"/>Lật ngang</AdminButton>
          </div>
          <details className={styles.details}><AdminDisclosureSummary><AlignCenter className={styles.accent} aria-hidden="true"/>Tinh chỉnh vị trí</AdminDisclosureSummary><div>
            <RangeControl label="Dịch ngang" value={value.horizontalOffsetPercent} min={-20} max={20} onChange={next => update("horizontalOffsetPercent", next)}/>
            <RangeControl label="Dịch dọc" value={value.verticalOffsetPercent} min={-20} max={20} onChange={next => update("verticalOffsetPercent", next)}/>
            <RangeControl label="Độ nghiêng" value={value.rotationDegrees} min={-15} max={15} unit="°" onChange={next => update("rotationDegrees", next)}/>
          </div></details>
        </section>
      </fieldset>}/>
  </AdminFormDialog>;
}
