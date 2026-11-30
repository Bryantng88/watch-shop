"use client";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { Download, Minus, Plus, X } from "lucide-react";
import {
  AdminButton,
  AdminAnchorAction,
} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {
  WORK_DOCUMENT_MAX_BYTES,
  WORK_DOCUMENT_TYPES,
  type WorkDocument,
} from "../shared/work-documents";
const Word = lazy(() => import("./WorkWordPreview")),
  Spreadsheet = lazy(() => import("./WorkSpreadsheetPreview")),
  Pdf = lazy(() => import("./WorkPdfPreview"));
export default function WorkDocumentPreviewDialog({
  file,
  onClose,
}: {
  file: WorkDocument;
  onClose: () => void;
}) {
  const safeUrl =
    file.url &&
    /^\/api\/admin\/personal-work\/files\/[a-zA-Z0-9_-]+$/.test(file.url)
      ? file.url
      : null;
  const ref = useRef<HTMLDialogElement>(null),
    title = useId();
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null),
    [error, setError] = useState(""),
    [zoom, setZoom] = useState(100);
  useEffect(() => {
    const node = ref.current,
      previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node?.showModal();
    return () => {
      node?.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      if (!file.url) throw Error("Tài liệu chưa sẵn sàng.");
      const url = new URL(file.url, location.origin);
      if (
        url.origin !== location.origin ||
        !/^\/api\/admin\/personal-work\/files\/[a-zA-Z0-9_-]+$/.test(
          url.pathname,
        )
      )
        throw Error("Đường dẫn tài liệu không hợp lệ.");
      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (response.status === 401 || response.redirected)
        throw Error(
          "Phiên đăng nhập đã hết hạn. Đóng và đăng nhập lại để xem file.",
        );
      if (response.status === 403)
        throw Error("Bạn không còn quyền xem tài liệu này.");
      if (
        !response.ok ||
        response.headers.get("content-type")?.split(";")[0] !==
          WORK_DOCUMENT_TYPES[file.format]
      )
        throw Error("Không mở được tài liệu. Đóng và mở lại để thử lại.");
      const data = await response.arrayBuffer();
      if (data.byteLength > WORK_DOCUMENT_MAX_BYTES)
        throw Error("Tài liệu quá lớn để xem trên thiết bị này.");
      if (!controller.signal.aborted) setBytes(data);
    })().catch((failure) => {
      if (!controller.signal.aborted)
        setError(
          failure instanceof Error
            ? failure.message
            : "Không mở được tài liệu.",
        );
    });
    return () => controller.abort();
  }, [file.url, file.format]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => event.stopPropagation()}
      className="fixed inset-0 m-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col overflow-hidden border-0 bg-white p-0 text-slate-950 shadow-xl backdrop:bg-slate-950/40 sm:h-[90dvh] sm:max-h-[90dvh] sm:w-[calc(100%_-_48px)] sm:max-w-6xl sm:rounded-xl sm:border sm:border-slate-200"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 id={title} className="break-words text-sm font-semibold">
            {file.name}
          </h2>
          <p className="text-xs text-slate-500">
            Chỉ xem · {file.format.toUpperCase()}
          </p>
        </div>
        <AdminButton
          type="button"
          variant="quiet"
          density="compact"
          iconOnly
          aria-label="Đóng tài liệu"
          title="Đóng tài liệu"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </AdminButton>
      </header>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
        {file.format !== "xlsx" ? (
          <div className="flex items-center gap-2">
            <AdminButton
              type="button"
              variant="quiet"
              density="compact"
              iconOnly
              aria-label="Thu nhỏ"
              disabled={zoom <= 50}
              onClick={() => setZoom((value) => value - 25)}
            >
              <Minus className="h-4 w-4" />
            </AdminButton>
            <span className="text-xs tabular-nums">{zoom}%</span>
            <AdminButton
              type="button"
              variant="quiet"
              density="compact"
              iconOnly
              aria-label="Phóng to"
              disabled={zoom >= 250}
              onClick={() => setZoom((value) => value + 25)}
            >
              <Plus className="h-4 w-4" />
            </AdminButton>
          </div>
        ) : (
          <span className="text-xs text-slate-500">
            Chọn sheet, cuộn ngang để xem các cột
          </span>
        )}
        {safeUrl && (
          <AdminAnchorAction
            variant="quiet"
            density="compact"
            href={`${safeUrl}?download=1`}
            download={file.name}
          >
            <Download className="h-4 w-4" />
            Tải bản gốc
          </AdminAnchorAction>
        )}
      </div>
      {error ? (
        <p role="alert" className="p-4 text-sm text-rose-700">
          {error}
        </p>
      ) : !bytes ? (
        <p role="status" className="p-4 text-sm text-slate-500">
          Đang mở tài liệu…
        </p>
      ) : (
        <Suspense
          fallback={
            <p role="status" className="p-4 text-sm text-slate-500">
              Đang chuẩn bị bản xem…
            </p>
          }
        >
          {file.format === "docx" ? (
            <Word bytes={bytes} zoom={zoom} />
          ) : file.format === "xlsx" ? (
            <Spreadsheet bytes={bytes} />
          ) : (
            <Pdf bytes={bytes} zoom={zoom} />
          )}
        </Suspense>
      )}
    </dialog>
  );
}
