"use client";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
export default function WorkPdfPreview({
  bytes,
  zoom,
}: {
  bytes: ArrayBuffer;
  zoom: number;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null),
    [page, setPage] = useState(1),
    [width, setWidth] = useState(600),
    [error, setError] = useState(""),
    [rendering, setRendering] = useState(false),
    [pageText, setPageText] = useState("");
  const container = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    let dispose: (() => Promise<void>) | undefined;
    void import("pdfjs-dist")
      .then(async (library) => {
        if (!active) return;
        library.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        const task = library.getDocument({
          data: new Uint8Array(bytes.slice(0)),
          isEvalSupported: false,
          enableXfa: false,
          useSystemFonts: true,
        });
        dispose = () => task.destroy();
        const document = await task.promise;
        if (active) setPdf(document);
      })
      .catch(() => {
        if (active)
          setError(
            "Không đọc được PDF. File có thể có mật khẩu hoặc đã bị lỗi.",
          );
      });
    return () => {
      active = false;
      void dispose?.();
    };
  }, [bytes]);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver((entries) => {
      setWidth(Math.max(200, entries[0].contentRect.width));
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!pdf || !canvas.current) return;
    let active = true;
    let cancel: (() => void) | undefined;
    setRendering(true);
    setPageText("");
    void pdf
      .getPage(page)
      .then(async (document) => {
        if (!active || !canvas.current) return;
        const base = document.getViewport({ scale: 1 }),
          viewport = document.getViewport({
            scale: Math.max(0.2, (width - 24) / base.width) * (zoom / 100),
          });
        const ratio = Math.min(
          window.devicePixelRatio || 1,
          2,
          Math.sqrt(16_000_000 / (viewport.width * viewport.height)),
        );
        const element = canvas.current;
        const context = element.getContext("2d");
        if (!context) throw Error("No canvas");
        element.width = Math.floor(viewport.width * ratio);
        element.height = Math.floor(viewport.height * ratio);
        element.style.width = `${viewport.width}px`;
        element.style.height = `${viewport.height}px`;
        const task = document.render({
          canvasContext: context,
          canvas: element,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        });
        cancel = () => task.cancel();
        await task.promise;
        const text = await document.getTextContent();
        if (active)
          setPageText(
            text.items
              .flatMap((item) => ("str" in item ? [item.str] : []))
              .join(" "),
          );
      })
      .catch(() => {
        if (active) setError("Không hiển thị được trang PDF này.");
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
      cancel?.();
    };
  }, [pdf, page, width, zoom]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3 text-xs">
        <span>{pdf ? `Trang ${page}/${pdf.numPages}` : "Đang đọc PDF…"}</span>
        <div className="flex gap-2">
          <AdminButton
            type="button"
            density="compact"
            disabled={!pdf || page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            Trang trước
          </AdminButton>
          <AdminButton
            type="button"
            density="compact"
            disabled={!pdf || page >= pdf.numPages}
            onClick={() => setPage((value) => value + 1)}
          >
            Trang sau
          </AdminButton>
        </div>
      </div>
      <div
        ref={container}
        role="region"
        aria-label="Nội dung PDF"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto bg-slate-50 p-3"
      >
        {error ? (
          <p role="alert" className="text-sm text-rose-700">
            {error}
          </p>
        ) : (
          <>
            {rendering && (
              <p role="status" className="mb-2 text-xs text-slate-500">
                Đang hiển thị trang…
              </p>
            )}
            <div className="sr-only" aria-label="Văn bản trang PDF">
              {pageText}
            </div>
            <canvas
              ref={canvas}
              aria-label={`Trang PDF ${page}`}
              className="mx-auto bg-white"
            />
          </>
        )}
      </div>
    </div>
  );
}
