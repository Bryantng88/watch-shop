"use client";
import type { WorkMediaTarget } from "../shared/work-media";
import { WorkImageAttachments } from "./WorkImageAttachments";
import { WorkDocumentAttachments } from "./WorkDocumentAttachments";

/** One quiet toolbar; the two existing media profiles keep their own state and commands. */
export function WorkAttachments({separated=true,...target}: WorkMediaTarget & {separated?:boolean}) {
  return (
    <section
      aria-label="Đính kèm công việc"
      data-work-attachments
      className={`${separated ? "mt-4" : "mt-5"} grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1 pt-3 ${separated ? "border-t border-slate-100" : ""}`}
    >
      <h3 className="col-start-1 row-start-1 text-sm font-semibold text-slate-900">
        Đính kèm
      </h3>
      <WorkImageAttachments {...target} grouped />
      <WorkDocumentAttachments {...target} grouped />
    </section>
  );
}

