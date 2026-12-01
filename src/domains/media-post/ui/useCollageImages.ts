"use client";
import { useEffect, useRef, useState } from "react";
import { resolveMediaPreviewSrc } from "@/lib/media-profile";

export type CollagePreviewImage = { url: string; width: number; height: number };

/** Decode one original at a time; keep only bounded, opaque preview images. */
async function loadImage(key: string, signal: AbortSignal): Promise<CollagePreviewImage> {
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Không tải được ảnh nguồn."));
      signal.addEventListener("abort", () => { image.src = ""; reject(new DOMException("Aborted", "AbortError")); }, { once: true });
      image.src = resolveMediaPreviewSrc(key) ?? "";
    });
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height || width * height > 25_000_000) throw new Error("Ảnh quá lớn hoặc không hợp lệ. Hãy chọn ảnh dưới 25 megapixel.");
    const scale = Math.min(1, 768 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Trình duyệt không hỗ trợ xem trước ảnh.");
    context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Không tạo được ảnh xem trước.")), "image/jpeg", 0.94));
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    return { url: URL.createObjectURL(blob), width, height };
  } finally { image.onload = null; image.onerror = null; image.src = ""; }
}

export function useCollageImages(keys: string[]) {
  const cache = useRef(new Map<string, CollagePreviewImage>());
  const [images, setImages] = useState(new Map<string, CollagePreviewImage>());
  const [errors, setErrors] = useState(new Map<string, string>());
  const [retry, setRetry] = useState(0);
  // Reordering and crop edits must not reload source images.
  const keyToken = JSON.stringify([...new Set(keys)].sort());
  useEffect(() => {
    const controller = new AbortController();
    const wanted: string[] = JSON.parse(keyToken);
    for (const [key, image] of cache.current) if (!wanted.includes(key)) { URL.revokeObjectURL(image.url); cache.current.delete(key); }
    setImages(new Map(cache.current)); setErrors(new Map());
    void (async () => {
      for (const key of wanted) {
        if (controller.signal.aborted) return;
        if (cache.current.has(key)) continue;
        try {
          const image = await loadImage(key, controller.signal);
          if (controller.signal.aborted) { URL.revokeObjectURL(image.url); return; }
          cache.current.set(key, image); setImages(new Map(cache.current));
        } catch (error) {
          if (controller.signal.aborted) return;
          setErrors(current => new Map(current).set(key, error instanceof Error ? error.message : "Không tải được ảnh."));
        }
      }
    })();
    return () => controller.abort();
  }, [keyToken, retry]);
  useEffect(() => () => { for (const image of cache.current.values()) URL.revokeObjectURL(image.url); cache.current.clear(); }, []);
  return { images, errors, retry: () => setRetry(value => value + 1) };
}
