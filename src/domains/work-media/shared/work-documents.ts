import type { WorkMediaTarget } from "./work-media";
export const WORK_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const WORK_DOCUMENT_LIMIT = 20;
export const WORK_DOCUMENT_TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;
export type WorkDocumentFormat = keyof typeof WORK_DOCUMENT_TYPES;
export type WorkDocument = {
  id: string;
  name: string;
  state: "READY" | "PENDING" | "FAILED";
  url: string | null;
  format: WorkDocumentFormat;
  sizeBytes: number;
};
export type WorkDocuments = {
  items: WorkDocument[];
  canEdit: boolean;
  limit: number;
};
export function workDocumentsUrl(target: WorkMediaTarget) {
  const q = new URLSearchParams({ workId: target.workId });
  if (target.entryId) q.set("entryId", target.entryId);
  return `/api/admin/personal-work/files?${q}`;
}
export function workDocumentFormat(name: string): WorkDocumentFormat | null {
  const ext = name.split(".").pop()?.toLowerCase();
  return ext && Object.hasOwn(WORK_DOCUMENT_TYPES, ext)
    ? (ext as WorkDocumentFormat)
    : null;
}
