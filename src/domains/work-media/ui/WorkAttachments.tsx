"use client";
import type { WorkMediaTarget } from "../shared/work-media";
import { WorkImageAttachments } from "./WorkImageAttachments";
import { WorkDocumentAttachments } from "./WorkDocumentAttachments";

/** One quiet toolbar; the two existing media profiles keep their own state and commands. */
export function WorkAttachments(target: WorkMediaTarget) {
  return (
    <section
      aria-label="Đính kèm công việc"
      data-work-attachments
      className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1 border-t border-slate-100 pt-3"
    >
      <h3 className="col-start-1 row-start-1 text-sm font-semibold text-slate-900">
        Đính kèm
      </h3>
      <WorkImageAttachments {...target} grouped />
      <WorkDocumentAttachments {...target} grouped />
    </section>
  );
}
