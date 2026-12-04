"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Crop, Download, Grid3X3, ImagePlus, RotateCcw } from "lucide-react";
import MediaBrowserDialog from "@/components/media/MediaBrowserDialog";
import type { PickedMediaItem } from "@/components/media/MediaPickerMulti";
import { collageSourceCandidates } from "../shared/collage-post-selection";
import { CollagePreview } from "./CollagePreview";
import { useCollageImages } from "./useCollageImages";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";
import { AdminContentDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract/admin-ui.tokens";
import { collageLayout, type CollageCell, type MediaCollage } from "@/domains/media/shared/media-collage";

const cell = (key: string): CollageCell => ({ key, zoom: 1, x: 50, y: 50 });
export default function MediaCollageDialog({ postId, images, canAdd, onAdd, onClose }: { postId: string; images: PickedMediaItem[]; canAdd: boolean | ((sourceKeys: string[]) => boolean); onAdd: (item: PickedMediaItem, sources: PickedMediaItem[]) => void; onClose: () => void }) {
  const [cells, setCells] = useState<CollageCell[]>(() => collageSourceCandidates(images).map(item => cell(item.key)));
  const [active, setActive] = useState(0);
  const [format, setFormat] = useState<MediaCollage["format"]>("portrait");
  const [background, setBackground] = useState<MediaCollage["background"]>("light");
  const [browser, setBrowser] = useState(false);
  const [cropping, setCropping] = useState(false);
  const sources = useCollageImages(cells.map(cell => cell.key));
  const ready = cells.every(cell => sources.images.has(cell.key));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const layout = collageLayout(cells.length);
  const canIncludeSources = typeof canAdd === "function" ? canAdd(cells.map(cell => cell.key)) : canAdd;
  const recipe: MediaCollage = { cells, format, background };
  const url = `/api/admin/media-posts/${encodeURIComponent(postId)}/images/collage`;

  function adjust(field: "zoom" | "x" | "y", value: number) {
    setCells(current => current.map((item, index) => index === active ? { ...item, [field]: value } : item));
  }
  function move(delta: number) {
    const next = active + delta;
    if (next < 0 || next >= cells.length) return;
    setCells(current => { const copy = [...current]; [copy[active], copy[next]] = [copy[next], copy[active]]; return copy; }); setActive(next);
  }
  async function exportImage(mode: "download" | "save") {
    if (locked.current || !layout || !ready || (mode === "save" && !canIncludeSources)) return;
    locked.current = true; setPending(true); setError("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ recipe, mode }) });
      if (!response.ok) throw new Error("Không thể tạo ảnh. Kiểm tra ảnh nguồn và thử lại.");
      if (mode === "save") {
        if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.");
        const data = await response.json();
        if (!data.storageKey) throw new Error("Không nhận được ảnh ghép.");
        if (mounted.current) onAdd({ key: data.storageKey, name: `Vintic · Ghép ${layout?.label}`, url: resolveMediaPreviewSrc(data.storageKey) }, cells.map(cell => images.find(image => image.key === cell.key) ?? { key: cell.key, name: cell.key.split("/").pop(), url: resolveMediaPreviewSrc(cell.key) }));
      } else {
        if (!response.headers.get("content-type")?.includes("image/jpeg")) throw new Error("Không nhận được ảnh ghép.");
        const objectUrl = URL.createObjectURL(await response.blob());
        const anchor = document.createElement("a"); anchor.href = objectUrl; anchor.download = `vintic-collage-${layout?.columns}x${layout?.rows}.jpg`; anchor.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      }
    } catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : "Không thể tạo ảnh ghép."); }
    finally { locked.current = false; if (mounted.current) setPending(false); }
  }
  return <AdminContentDialog title="Ghép ảnh" onClose={() => { if (locked.current) return; if (browser) setBrowser(false); else onClose(); }} footer={<>
    <AdminButton variant="quiet" onClick={onClose} disabled={pending}>Đóng</AdminButton>
    <AdminButton variant="secondary" disabled={pending || !layout || !ready} onClick={() => void exportImage("download")}><Download size={16}/>Tải ảnh</AdminButton>
    <AdminButton variant="primary" disabled={pending || !layout || !ready || !canIncludeSources} onClick={() => void exportImage("save")}>{pending ? "Đang tạo…" : "Thêm vào bài"}</AdminButton>
  </>}>
    <div className={`${ADMIN_UI.toolbar} flex flex-wrap items-end gap-3`}>
      <AdminButton variant="secondary" disabled={pending} onClick={() => setBrowser(true)}><ImagePlus size={16}/>Chọn ảnh từ kho · {cells.length} ảnh</AdminButton>
      <label className="text-xs text-slate-600">Khổ ảnh<select aria-label="Khổ ảnh" className={`${ADMIN_UI.input} ml-2 p-2`} value={format} disabled={pending} onChange={event => setFormat(event.target.value as MediaCollage["format"])}><option value="portrait">Dọc 4:5</option><option value="square">Vuông 1:1</option></select></label>
      <label className="text-xs text-slate-600">Nền<select aria-label="Nền ảnh" className={`${ADMIN_UI.input} ml-2 p-2`} value={background} disabled={pending} onChange={event => setBackground(event.target.value as MediaCollage["background"])}><option value="light">Xám nhạt</option><option value="white">Trắng</option></select></label>
    </div>
    <p className={ADMIN_UI.metadata} role="status">{layout ? `${cells.length} ảnh · ${layout.columns} cột × ${layout.rows} hàng` : "Bố cục tự động: 4 ảnh → 2×2 · 6 ảnh → 3×2 · 9 ảnh → 3×3"}</p>
    {layout ? <CollagePreview recipe={recipe} images={sources.images} errors={sources.errors} active={active} cropping={cropping} disabled={pending} onActive={setActive} onCells={setCells}/> : <p className={ADMIN_UI.metadata}>Chọn 4, 6 hoặc 9 ảnh để xem trước.</p>}
    {sources.errors.size > 0 && <div role="alert" className="text-sm text-rose-700">{[...new Set(sources.errors.values())].join(" ")}<AdminButton variant="quiet" disabled={pending} onClick={sources.retry}>Thử tải ảnh lại</AdminButton></div>}
    {error && <div role="alert" className="text-sm text-rose-700">{error}<AdminButton variant="quiet" disabled={pending} onClick={() => setError("")}>Đóng thông báo</AdminButton></div>}
    <p className={ADMIN_UI.metadata}>{cropping ? "Kéo bên trong ảnh đã chọn để căn khung. Bấm Xong để quay lại sắp xếp." : "Kéo ảnh để đổi thứ tự. Trên điện thoại, nhấn giữ ảnh rồi kéo; bấm ảnh và chọn Căn ảnh để chỉnh khung."}</p>
    {cells[active] && <fieldset disabled={pending} className={`${ADMIN_UI.toolbar} space-y-3`}>
      <legend className="px-1 text-xs font-semibold">Ảnh {active + 1}</legend>
      <div className="flex flex-wrap items-center gap-2"><AdminButton variant="secondary" disabled={!ready || pending} onClick={() => setCropping(value => !value)}>{cropping ? <Check size={16}/> : <Crop size={16}/ >}{cropping ? "Xong" : "Căn ảnh"}</AdminButton><AdminButton variant="quiet" iconOnly aria-label="Đưa ảnh về trước" title="Đưa ảnh về trước" disabled={pending || active === 0} onClick={() => move(-1)}><ArrowLeft size={16}/></AdminButton><AdminButton variant="quiet" iconOnly aria-label="Đưa ảnh ra sau" title="Đưa ảnh ra sau" disabled={pending || active === cells.length - 1} onClick={() => move(1)}><ArrowRight size={16}/></AdminButton><AdminButton variant="quiet" onClick={() => setCells(current => current.map((item, index) => index === active ? cell(item.key) : item))}><RotateCcw size={14}/>Đặt lại</AdminButton></div>
      {cropping && ([ ["zoom", "Phóng ảnh", 1, 3, 0.05], ["x", "Trái / phải", 0, 100, 1], ["y", "Trên / dưới", 0, 100, 1] ] as const).map(([field, label, min, max, step]) => <label key={field} className="flex items-center gap-3 text-xs text-slate-600"><span className="w-24 shrink-0">{label}</span><input aria-label={label} type="range" min={min} max={max} step={step} value={cells[active][field]} onChange={event => adjust(field, Number(event.target.value))} className="min-w-0 flex-1"/></label>)}
    </fieldset>}
    <p className={ADMIN_UI.metadata}><Grid3X3 size={12} className="mr-1 inline"/>Ảnh tổng hợp đứng đầu, tiếp theo là từng ảnh gốc theo thứ tự đã xếp. Bấm Lưu hình ảnh để xác nhận.</p>
    {!canIncludeSources && <p className={ADMIN_UI.metadata}>Thêm ảnh tổng hợp và các ảnh gốc sẽ vượt quá 20 ảnh. Hãy bỏ bớt ảnh trong bài; bạn vẫn có thể tải ảnh tổng hợp.</p>}
    {browser && <MediaBrowserDialog open onClose={() => setBrowser(false)} profile="media-post" selectionMode="multiple" maxSelection={9} selectedKeys={cells.map(item => item.key)} submitLabel="Dùng ảnh đã chọn" enableRecycle={false} onSubmit={keys => { setCells(keys.slice(0, 9).map(key => cells.find(item => item.key === key) ?? cell(key))); setActive(0); setCropping(false); setBrowser(false); }}/ >}
  </AdminContentDialog>;
}
