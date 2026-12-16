"use client";
import { useRef, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { detachPersonalChecklistAction } from "../actions/personal-work.actions";
import type {
  PersonalWorkCategory,
  PersonalWorkChecklistItem,
  PersonalWorkItem,
} from "../shared/personal-work.types";
export function DetachChecklistForm({
  work,
  entry,
  categories,
  onClose,
  onCreated,
}: {
  work: PersonalWorkItem;
  entry: PersonalWorkChecklistItem;
  categories: PersonalWorkCategory[];
  onClose: () => void;
  onCreated: (id: string) => Promise<void>;
}) {
  const choices = categories.filter(
    (category) =>
      category.domain !== "MEDIA" &&
      category.domain !== "CODEX_WORK" &&
      category.key !== "WATCHSHOP_MEDIA",
  );
  const [title, setTitle] = useState(entry.title),
    [categoryKey, setCategory] = useState(
      choices.some((c) => c.key === work.workKind?.key)
        ? work.workKind!.key
        : choices.some((c) => c.key === work.category.key)
          ? work.category.key
          : "GENERAL",
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  return (
    <section
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement)
          event.preventDefault();
      }}
      aria-label="Tách đầu việc thành công việc"
      className="col-span-full space-y-3 rounded-lg bg-slate-50 p-3"
    >
      <h4 className="text-sm font-semibold text-slate-900">
        Tách thành công việc
      </h4>
      <label className="block text-xs text-slate-600">
        Tên công việc
        <input
          autoFocus
          maxLength={500}
          value={title}
          disabled={busy}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
        />
      </label>
      <label className="block text-xs text-slate-600">
        Nhóm / loại công việc
        <select
          disabled={busy}
          value={categoryKey}
          onChange={(e) => setCategory(e.target.value)}
          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
        >
          {choices.map((category) => (
            <option key={category.key} value={category.key}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs leading-5 text-slate-500">
        Giữ lịch và người phụ trách hiện tại. Thành viên được chia sẻ đầu việc
        cũng được cấp quyền tương ứng ở công việc mới. Nội dung và đính kèm cũ
        giữ ở đầu việc gốc.
      </p>
      <p className="text-xs leading-5 text-slate-500">
        Hoàn thành công việc mới sẽ hoàn thành đầu việc này; mở lại sẽ mở lại
        đầu việc và công việc cha nếu đã chốt.
      </p>
      {error && (
        <p role="alert" className="text-xs text-rose-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <AdminButton
          type="button"
          variant="quiet"
          density="compact"
          disabled={busy}
          onClick={onClose}
        >
          Bỏ qua
        </AdminButton>
        <AdminButton
          type="button"
          variant="secondary"
          density="compact"
          disabled={busy || !title.trim()}
          onClick={async () => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              const result = await detachPersonalChecklistAction({
                taskItemId: work.id,
                checklistItemId: entry.id,
                title,
                categoryKey,
                expectedUpdatedAt: entry.updatedAt,
              });
              await onCreated(result.id);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Chưa tách được đầu việc.",
              );
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          {busy ? "Đang tách…" : "Tách thành công việc"}
        </AdminButton>
      </div>
    </section>
  );
}
