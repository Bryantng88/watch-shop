import { isContinuousWork } from "./continuous-work";
import { isPersonalEvent } from "./personal-event";
import { personalDayBucket } from "./personal-work-day";
import type { PersonalWorkItem } from "./personal-work.types";

export const WORK_LIST_VIEWS = ["OPEN", "TODAY", "OVERDUE", "UPCOMING", "ALL", "EVENTS", "DONE", "CANCELLED"] as const;
export type WorkListView = typeof WORK_LIST_VIEWS[number];
export type WorkListQuery = { view: WorkListView; scope: "ALL" | "MINE" | "SHARED"; domain: string; day: string; q?: string };
export const WORK_PAGE_SIZE = 30;
export function matchesWorkList(item: PersonalWorkItem, query: WorkListQuery) {
  if(query.q && !item.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(query.q.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())) return false;
  if (query.scope === "MINE" && item.access !== "OWNER" && !item.assignedToMe && !item.checklistOnly) return false;
  if (query.scope === "SHARED" && item.access === "OWNER") return false;
  if (query.domain !== "ALL" && item.category.key !== query.domain && item.workKind?.key !== query.domain) return false;
  if (query.view === "CANCELLED") return item.status === "CANCELLED";
  if (item.status === "CANCELLED") return false;
  if (query.view === "OPEN") return !isContinuousWork(item.workType) && !isPersonalEvent(item.workType) && item.status !== "DONE";
  if (isContinuousWork(item.workType)) return query.view === "TODAY" || query.view === "ALL";
  const event = isPersonalEvent(item.workType);
  if (query.view === "EVENTS") return event;
  if (query.view === "DONE") return !event && item.status === "DONE";
  if (item.status === "DONE") return false;
  const start = Date.parse(query.day + "T00:00:00+07:00"), end = start + 86400000;
  if (query.view === "TODAY" || query.view === "OVERDUE") return personalDayBucket({dueAt: item.dueAt ? new Date(item.dueAt) : null, scheduledEndAt: item.scheduledEndAt ? new Date(item.scheduledEndAt) : null, estimatedDays: item.estimatedDays, workTypeId: item.workType}, start, end) === query.view;
  if (query.view === "UPCOMING") return Boolean(item.dueAt && Date.parse(item.dueAt) >= end);
  return true;
}
function workCreationTime(item: PersonalWorkItem) {
  const created = Date.parse(item.createdAt || "");
  if (Number.isFinite(created)) return created;
  // Older projected rows may not include createdAt. Editing a normal row must
  // never promote it above a newly created work item.
  const legacy = Date.parse(item.updatedAt || "");
  return Number.isFinite(legacy) ? legacy : 0;
}
export function compareWorkList(a: PersonalWorkItem, b: PersonalWorkItem) {
  return workCreationTime(b) - workCreationTime(a) || a.id.localeCompare(b.id);
}
export function workViewCounts(items: PersonalWorkItem[], query: Omit<WorkListQuery, "view">): Record<WorkListView, number> {
  return Object.fromEntries(WORK_LIST_VIEWS.map(view => [view, items.filter(item => matchesWorkList(item, {...query, view})).length])) as Record<WorkListView, number>;
}
