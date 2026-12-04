import type { DB } from "@/server/db/client";
import { WORK_DOCUMENT_TYPES } from "../shared/work-documents";

export type VisibleWorkAttachmentScope = { workId: string; parentVisible: boolean; entryIds: string[] };

/** Read composition only: caller supplies already-authorized parent/entry scopes.
 * Any authorized child grants the parent common attachments by default.
 * One aggregate query for the bounded list page; no filenames, bytes or URLs. */
export async function visibleWorkAttachmentCounts(db: DB, scopes: VisibleWorkAttachmentScope[]) {
  const parents = scopes.filter(scope => scope.parentVisible || scope.entryIds.length > 0).map(scope => scope.workId);
  const entries = scopes.flatMap(scope => scope.entryIds);
  const result = new Map<string, number>();
  if (!parents.length && !entries.length) return result;
  const counts = await db.mediaBinding.groupBy({
    by: ["ownerType", "ownerId"],
    where: {
      lifecycle: "ATTACHED",
      mediaObject: { availability: "AVAILABLE", storageKey: { startsWith: "media/work/" }, mimeType: { in: ["image/webp", ...Object.values(WORK_DOCUMENT_TYPES)] } },
      OR: [{ ownerType: "TASK_ITEM", ownerId: { in: parents } }, { ownerType: "TASK_CHECKLIST", ownerId: { in: entries } }],
    },
    _count: { _all: true },
  });
  const totals = new Map(counts.map(row => [`${row.ownerType}:${row.ownerId}`, row._count._all]));
  for (const scope of scopes) result.set(scope.workId,
    ((scope.parentVisible || scope.entryIds.length > 0) ? totals.get(`TASK_ITEM:${scope.workId}`) || 0 : 0) + scope.entryIds.reduce((sum, id) => sum + (totals.get(`TASK_CHECKLIST:${id}`) || 0), 0));
  return result;
}
