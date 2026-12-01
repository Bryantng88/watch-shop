"use client";
/* eslint-disable @next/next/no-img-element -- Bounded in-memory previews and the existing brand SVG. */
import { useRef, type CSSProperties, type PointerEvent } from "react";
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, rectSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { collageCrop, collageGeometry, type CollageCell, type MediaCollage } from "@/domains/media/shared/media-collage";
import { COLLAGE_WORDMARK_SRC } from "@/domains/media/shared/collage-brand";
import type { CollagePreviewImage } from "./useCollageImages";

type Geometry = ReturnType<typeof collageGeometry>;
function Tile({ cell, index, image, error, geometry, active, cropping, disabled, onSelect, onPan }: {
  cell: CollageCell; index: number; image?: CollagePreviewImage; error?: string; geometry: Geometry; active: boolean; cropping: boolean; disabled: boolean;
  onSelect: () => void; onPan: (x: number, y: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: cell.key, disabled: disabled || cropping || !image });
  const pan = useRef<{ id: number; left: number; top: number; x: number; y: number; stepX: number; stepY: number } | null>(null);
  const crop = image ? collageCrop(image.width, image.height, geometry.cellWidth, geometry.cellHeight, cell) : null;
  const startPan = (event: PointerEvent<HTMLButtonElement>) => {
    if (!cropping || !active || disabled || !image || !crop) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    pan.current = { id: event.pointerId, left: event.clientX, top: event.clientY, x: cell.x, y: cell.y,
      stepX: image.width > crop.width ? crop.width / bounds.width / (image.width - crop.width) * 100 : 0,
      stepY: image.height > crop.height ? crop.height / bounds.height / (image.height - crop.height) * 100 : 0 };
  };
  const movePan = (event: PointerEvent<HTMLButtonElement>) => {
    const start = pan.current;
    if (!start || event.pointerId !== start.id) return;
    onPan(Math.max(0, Math.min(100, start.x - (event.clientX - start.left) * start.stepX)), Math.max(0, Math.min(100, start.y - (event.clientY - start.top) * start.stepY)));
  };
  const style: CSSProperties = {
    position: "absolute", left: `${(geometry.margin + index % geometry.columns * (geometry.cellWidth + geometry.gap)) / geometry.width * 100}%`,
    top: `${(geometry.margin + Math.floor(index / geometry.columns) * (geometry.cellHeight + geometry.gap)) / geometry.height * 100}%`,
    width: `${geometry.cellWidth / geometry.width * 100}%`, height: `${geometry.cellHeight / geometry.height * 100}%`,
    transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 2 : 1, opacity: isDragging ? 0.75 : 1,
    touchAction: cropping && active ? "none" : "pan-y", cursor: cropping && active ? "move" : "grab", padding: 0,
  };
  return <AdminButton ref={setNodeRef} variant="contextual" {...attributes} {...(!cropping ? listeners : {})} disabled={disabled} aria-label={`Ảnh ${index + 1}`} aria-pressed={active} title={cropping ? "Kéo bên trong ảnh để căn khung" : "Kéo để đổi thứ tự; bấm để chọn ảnh"}
    data-collage-key={cell.key} style={style} className={`overflow-hidden bg-white text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${active ? "ring-2 ring-blue-500" : ""}`}
    onClick={onSelect} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={() => { pan.current = null; }} onPointerCancel={() => { const start = pan.current; pan.current = null; if (start) onPan(start.x, start.y); }}>
    {image && crop ? <img draggable={false} src={image.url} alt="" style={{ position: "absolute", maxWidth: "none", width: `${image.width / crop.width * 100}%`, height: `${image.height / crop.height * 100}%`, left: `${-crop.left / crop.width * 100}%`, top: `${-crop.top / crop.height * 100}%`, pointerEvents: "none", userSelect: "none" }}/> : <span className="block p-1 text-slate-500">{error ? "Ảnh lỗi" : "Đang tải ảnh…"}</span>}
  </AdminButton>;
}

export function CollagePreview({ recipe, images, errors, active, cropping, disabled, onActive, onCells }: {
  recipe: MediaCollage; images: Map<string, CollagePreviewImage>; errors: Map<string, string>; active: number; cropping: boolean; disabled: boolean;
  onActive: (index: number) => void; onCells: (cells: CollageCell[]) => void;
}) {
  const geometry = collageGeometry(recipe.format, recipe.cells.length);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }));
  function finish({ active: dragged, over }: DragEndEvent) {
    if (!over || cropping || disabled) return;
    const from = recipe.cells.findIndex(cell => cell.key === dragged.id), to = recipe.cells.findIndex(cell => cell.key === over.id);
    if (from >= 0 && to >= 0 && from !== to) { onCells(arrayMove(recipe.cells, from, to)); onActive(to); }
  }
  return <DndContext accessibility={{ screenReaderInstructions: { draggable: "Dùng Tab để chọn ảnh. Dùng nút Đưa ảnh về trước hoặc Đưa ảnh ra sau để đổi thứ tự bằng bàn phím." } }} sensors={sensors} collisionDetection={closestCenter} onDragStart={({ active }) => onActive(recipe.cells.findIndex(cell => cell.key === active.id))} onDragEnd={finish}>
    <SortableContext items={recipe.cells.map(cell => cell.key)} strategy={rectSortingStrategy}>
      <div role="group" aria-label="Bản xem trước ảnh ghép" className="relative mx-auto w-full max-w-sm" style={{ aspectRatio: `${geometry.width} / ${geometry.height}`, background: recipe.background === "light" ? "#eeeeec" : "#ffffff" }}>
        {recipe.cells.map((cell, index) => <Tile key={cell.key} cell={cell} index={index} image={images.get(cell.key)} error={errors.get(cell.key)} geometry={geometry} active={index === active} cropping={cropping} disabled={disabled} onSelect={() => onActive(index)} onPan={(x, y) => onCells(recipe.cells.map((item, i) => i === index ? { ...item, x, y } : item))}/>)}
        <img src={COLLAGE_WORDMARK_SRC} alt="Vintic" draggable={false} className="pointer-events-none absolute" style={{ left: `${(geometry.width - geometry.logoWidth) / 2 / geometry.width * 100}%`, top: `${(geometry.height - geometry.margin - geometry.logoHeight) / geometry.height * 100}%`, width: `${geometry.logoWidth / geometry.width * 100}%`, height: `${geometry.logoHeight / geometry.height * 100}%` }}/>
      </div>
    </SortableContext>
  </DndContext>;
}
