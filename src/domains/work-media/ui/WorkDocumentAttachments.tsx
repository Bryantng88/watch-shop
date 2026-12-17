"use client";
import { workAttachmentsChanged } from "./attachment-events";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { RefreshCw, X, Loader2 } from "lucide-react";
import { WorkDocumentAttachmentIcon as FileText } from "@/domains/shared/ui/icons/MediaIcons";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useAppDialog } from "@/domains/shared/feedback";
import {
  readUiResponse,
  uiFeedbackMessage,
} from "@/domains/shared/feedback/read-ui-response";
import type { WorkMediaTarget } from "../shared/work-media";
import {
  WORK_DOCUMENT_MAX_BYTES,
  workDocumentFormat,
  workDocumentsUrl,
  type WorkDocuments,
} from "../shared/work-documents";
const Viewer = lazy(() => import("./WorkDocumentPreviewDialog"));
type Upload = { id: string; file: File };
const fallback = "Không tải được tài liệu công việc. Vui lòng thử lại.";
export function WorkDocumentAttachments({
  workId,
  entryId,
  compact = false,
  inline = false,
  grouped = false,
  label = "Tài liệu công việc",
}: WorkMediaTarget & {
  compact?: boolean;
  inline?: boolean;
  grouped?: boolean;
  label?: string;
}) {
  const dialog = useAppDialog(),
    input = useRef<HTMLInputElement>(null),
    version = useRef(0),
    endpoint = workDocumentsUrl({ workId, entryId }),
    active = useRef(endpoint);
  const [open, setOpen] = useState(!compact),
    [data, setData] = useState<WorkDocuments | null>(null),
    [loading, setLoading] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState<Upload[] | null>(null),
    [previewId, setPreviewId] = useState<string | null>(null);
  const invalidate = useCallback(() => {
    version.current++;
    active.current = "";
  }, []);
  const load = useCallback(async () => {
    if (active.current !== endpoint) return;
    const id = ++version.current;
    setLoading(true);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const value = await readUiResponse(
        response,
        response.status === 401 || response.redirected
          ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
          : fallback,
      );
      if (
        !Array.isArray(value.items) ||
        typeof value.canEdit !== "boolean" ||
        !Number.isInteger(value.limit) ||
        Number(value.limit) < 1 ||
        value.items.some(
          (item) =>
            !item ||
            typeof item.id !== "string" ||
            typeof item.name !== "string" ||
            !["READY", "PENDING", "FAILED"].includes(item.state) ||
            !["docx", "xlsx", "pdf"].includes(item.format) ||
            !Number.isFinite(item.sizeBytes) ||
            (item.url !== null && typeof item.url !== "string"),
        )
      )
        throw Error(fallback);
      if (id === version.current) {
        setData(value as unknown as WorkDocuments);
        setError("");
      }
    } catch (failure) {
      if (id === version.current) {
        setData(null);
        setError(uiFeedbackMessage(failure, fallback));
      }
    } finally {
      if (id === version.current) setLoading(false);
    }
  }, [endpoint]);
  useEffect(() => {
    active.current = endpoint;
    setData(null);
    setRetry(null);
    setError("");
    setPending(false);
    setPreviewId(null);
    if (open) void load();
    return invalidate;
  }, [endpoint, load, open, invalidate]);
  useEffect(() => {
    if (!open) return;
    const refresh = () => {
      if (document.visibilityState !== "hidden") void load();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [open, load]);
  useEffect(() => {
    if (!open || !data?.items.some((item) => item.state === "PENDING")) return;
    const timer = setTimeout(() => void load(), 3000);
    return () => clearTimeout(timer);
  }, [open, data, load]);
  async function upload(batch: Upload[]) {
    if (pending) return;
    setPending(true);
    setRetry(null);
    setError("");
    for (let i = 0; i < batch.length; i++) {
      try {
        const form = new FormData();
        form.set("file", batch[i].file);
        form.set("uploadId", batch[i].id);
        const response = await fetch(endpoint, { method: "POST", body: form });
        await readUiResponse(
          response,
          response.status === 413
            ? "Tài liệu tối đa 10 MB."
            : "Không đính kèm được tài liệu.",
        );
        if (active.current !== endpoint) return;
        workAttachmentsChanged(workId);
      } catch (failure) {
        if (active.current !== endpoint) return;
        setRetry(batch.slice(i));
        await load();
        setError(uiFeedbackMessage(failure, "Không đính kèm được tài liệu."));
        setPending(false);
        return;
      }
    }
    if (active.current === endpoint) {
      await load();
      setPending(false);
    }
  }
  async function remove(id: string, name: string) {
    if (
      !(await dialog.confirm({
        title: "Gỡ tài liệu khỏi công việc?",
        message: `${name} sẽ được gỡ khỏi công việc và giữ theo chính sách lưu trữ hiện tại.`,
        confirmText: "Gỡ tài liệu",
        cancelText: "Giữ lại",
        tone: "danger",
      }))
    )
      return;
    setPending(true);
    try {
      await readUiResponse(
        await fetch(`/api/admin/personal-work/files/${id}`, {
          method: "DELETE",
        }),
        "Không gỡ được tài liệu.",
      );
      workAttachmentsChanged(workId);
      await load();
    } catch (failure) {
      setError(uiFeedbackMessage(failure, "Không gỡ được tài liệu."));
    } finally {
      setPending(false);
    }
  }
  const preview = data?.items.find(
    (item) => item.id === previewId && item.state === "READY" && item.url,
  );
  return (
    <section
      aria-label={label}
      className={
        grouped || inline
          ? "contents"
          : compact
            ? "basis-full min-w-0 w-full"
            : "mt-4 min-w-0 border-t border-slate-100 pt-4"
      }
    >
      <div
        className={
          grouped || inline
            ? "contents"
            : "flex flex-wrap items-center justify-between gap-2"
        }
      >
        {grouped ? (
          (!data || data.canEdit) && (
            <AdminButton
              type="button"
              variant="quiet"
              density="compact"
              iconOnly
              className="col-start-3 row-start-1"
              aria-label="Thêm file"
              title={`Thêm file · ${data ? `${data.items.length}/${data.limit}` : "Đang tải"} · DOCX/XLSX/PDF, tối đa 10 MB/file`}
              aria-busy={pending || loading}
              disabled={!data || pending || data.items.length >= data.limit}
              onClick={() => input.current?.click()}
            >
              {pending || loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="h-4 w-4" aria-hidden="true" />
              )}
            </AdminButton>
          )
        ) : compact ? (
          <AdminButton
            type="button"
            variant="quiet"
            density="compact"
            iconOnly={inline}
            aria-label={label}
            title={label}
            aria-expanded={open}
            disabled={pending}
            onClick={() => setOpen((value) => !value)}
          >
            <FileText className="h-4 w-4" />
            {!inline && label}
            {data && <span>({data.items.length})</span>}
          </AdminButton>
        ) : (
          <h3 className="text-sm font-semibold">
            {label}
            {data ? ` · ${data.items.length}/${data.limit}` : ""}
          </h3>
        )}
        {!grouped && !inline && open && data?.canEdit && (
          <AdminButton
            type="button"
            variant="quiet"
            density="compact"
            disabled={pending || data.items.length >= data.limit}
            onClick={() => input.current?.click()}
          >
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            Thêm file
          </AdminButton>
        )}
      </div>
      {open && (
        <div
          className={
            grouped
              ? error || data?.items.length
                ? "col-span-full row-start-3 mt-2 min-w-0 space-y-2"
                : "hidden"
              : inline
                ? "col-start-2 -col-end-1 min-w-0 space-y-2 py-2"
                : "mt-2 space-y-2"
          }
        >
          {inline && data?.canEdit && (
            <AdminButton
              type="button"
              variant="quiet"
              density="compact"
              disabled={pending || data.items.length >= data.limit}
              onClick={() => input.current?.click()}
            >
              Thêm file
            </AdminButton>
          )}
          <input
            ref={input}
            type="file"
            multiple
            accept=".docx,.xlsx,.pdf"
            className="hidden"
            aria-label={`Thêm ${label}`}
            disabled={pending || !data?.canEdit}
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = "";
              if (!files.length) return;
              if (
                files.some(
                  (file) =>
                    !workDocumentFormat(file.name) ||
                    !file.size ||
                    file.size > WORK_DOCUMENT_MAX_BYTES,
                )
              ) {
                setError("Chọn DOCX, XLSX hoặc PDF tối đa 10 MB mỗi file.");
                return;
              }
              if (!data || files.length + data.items.length > data.limit) {
                setError(
                  `Tối đa ${data?.limit || 20} tài liệu cho công việc/đầu việc.`,
                );
                return;
              }
              void upload(
                files.map((file) => ({ file, id: crypto.randomUUID() })),
              );
            }}
          />
          {loading && !data && (
            <p role="status" className="text-xs text-slate-500">
              Đang tải tài liệu…
            </p>
          )}
          {error && (
            <div
              role="alert"
              className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-rose-700"
            >
              <span className="min-w-0 break-words">{error}</span>
              <AdminButton
                type="button"
                variant="quiet"
                density="compact"
                disabled={pending}
                onClick={() => (retry ? void upload(retry) : void load())}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Thử lại
              </AdminButton>
            </div>
          )}
          {!grouped && data?.items.length === 0 && (
            <p className="text-xs text-slate-500">Chưa có tài liệu đính kèm.</p>
          )}
          {data && (
            <ul data-admin-rows className="divide-y divide-slate-100">
              {data.items.map((item) => (
                <li
                  key={item.id}
                  className="flex min-w-0 items-center gap-2 py-2"
                >
                  <AdminButton
                    type="button"
                    variant="contextual"
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    aria-label={`Xem ${item.name}`}
                    disabled={item.state !== "READY"}
                    onClick={() => setPreviewId(item.id)}
                  >
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-medium text-blue-700">
                        {item.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {item.format.toUpperCase()} ·{" "}
                        {(item.sizeBytes / 1024).toLocaleString("vi-VN", {
                          maximumFractionDigits: 0,
                        })}{" "}
                        KB
                        {item.state !== "READY"
                          ? item.state === "FAILED"
                            ? " · Tải chưa hoàn tất"
                            : " · Đang tải"
                          : ""}
                      </span>
                    </span>
                  </AdminButton>
                  {data.canEdit && (
                    <AdminButton
                      type="button"
                      variant="quiet"
                      density="compact"
                      iconOnly
                      className="shrink-0"
                      disabled={pending}
                      aria-label={`Gỡ ${item.name}`}
                      title={`Gỡ ${item.name}`}
                      onClick={() => void remove(item.id, item.name)}
                    >
                      <span className="inline-flex" aria-hidden="true"><X className="h-3 w-3" strokeWidth={1.75} /></span>
                    </AdminButton>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!grouped && data?.canEdit && (
            <p className="text-xs text-slate-400">
              DOCX/XLSX/PDF · Tối đa 10 MB/file. File được lưu ngay. Bấm tên để
              xem, không hỗ trợ chỉnh sửa.
            </p>
          )}
        </div>
      )}
      {preview && (
        <Suspense
          fallback={
            <p role="status" className="text-xs text-slate-500">
              Đang mở bản xem…
            </p>
          }
        >
          <Viewer
            key={`${endpoint}:${preview.id}`}
            file={preview}
            onClose={() => setPreviewId(null)}
          />
        </Suspense>
      )}
    </section>
  );
}

