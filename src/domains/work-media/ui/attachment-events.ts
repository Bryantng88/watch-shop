export const WORK_ATTACHMENTS_CHANGED = "work-attachments-changed";
export function workAttachmentsChanged(workId: string) {
  window.dispatchEvent(new CustomEvent(WORK_ATTACHMENTS_CHANGED, { detail: { workId } }));
}
