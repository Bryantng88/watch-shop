"use client";
import detailStyles from "./PersonalWorkDetail.module.css";
import {PersonalEventComposer} from "./PersonalEventComposer";
import {PersonalEventDetail} from "./PersonalEventDetail";
import {MobileQuickCreate} from "@/domains/shared/ui/navigation/MobileQuickCreate";
import {AdminWorkspaceCreate} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";

import {MobileBusinessShortcut} from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import { Badge } from "@/domains/shared/ui/badge/Badge";
import {ADMIN_PANEL} from "@/domains/shared/ui/admin-design-contract/AdminPanel";
import { AdminFormFields } from "@/domains/shared/ui/admin-design-contract/AdminFormSection";
import { personalWorkEditPatch, sharesChanged } from "../shared/edit-patch";
import {PersonalWorkKindSelect} from "./PersonalWorkKindSelect";
import {PersonalWorkActivityCard} from "./PersonalWorkActivityCard";
import PurchaseRequestWorkPanel from "@/domains/purchase-request/ui/PurchaseRequestWorkPanel";
import {PersonalWorkViewedReceipt} from "./PersonalWorkViewedReceipt";
import {PersonalWorkShareViews} from "./PersonalWorkShareViews";
import {checklistMomentLabel} from "../shared/checklist-schedule";
import { AdminPendingDetailDialog } from "@/domains/shared/ui/admin-design-contract/AdminPendingDetailDialog";
import {loadPersonalWorkDetailAction} from "../actions/personal-work.actions";
import {matchesWorkList, compareWorkList, workViewCounts, type WorkListQuery} from "../shared/work-list-query";
import {useWorkListPage} from "./use-work-list-page";
import { PersonalWorkLifecycleActions } from "./PersonalWorkLifecycleActions";
import { isContinuousWork } from "../shared/continuous-work";

import { PersonalMediaMerge } from "./PersonalMediaMerge";
import {AdminEmbeddedWorkspaceDialog} from "@/domains/shared/ui/media/AdminEmbeddedWorkspaceDialog";
import { WorkAttachments } from "@/domains/work-media/ui/WorkAttachments";
import { DetachChecklistForm } from "./DetachChecklistForm";
import { WorkObjectThumbnail } from "@/domains/shared/ui/work-object/WorkObjectThumbnail";
import { PersonalWorkWorkspace } from "./PersonalWorkWorkspace";

import { AdminButton, AdminDisclosureSummary } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { personalWorkSavedMessage, personalWorkActionFailure, type CalendarSaveResult } from "../shared/calendar-save-result";
import {PersonalWorkListRow} from "./PersonalWorkListRow";
import { PersonalWorkFloatingPanel } from "./PersonalWorkFloatingPanel";
import {PersonalWorkListToolbar} from "./PersonalWorkListToolbar";

import listStyles from "./PersonalWorkList.module.css";
import { personalWorkCode } from "../shared/personal-work-code";
import {PersonalChecklistShare} from "./PersonalChecklistShare";
import {PersonalChecklistUpdates} from "./PersonalChecklistUpdates";
import {PersonalChecklistEditor} from "./PersonalChecklistEditor";

import {isPersonalEvent,personalEventLabel,personalItemScheduleInput,personalEventTiming} from "../shared/personal-event";

import PersonalWorkTagsField, { parsePersonalWorkTags } from "./PersonalWorkTagsField";


import createStyles from "./PersonalWorkCreate.module.css";

import { PersonalWorkScheduleFields } from "./PersonalWorkScheduleFields";

import { scheduleDate, scheduleTime } from "../shared/personal-work-schedule";
import { calendarShareLabel } from "../shared/personal-calendar";
import { PersonalWorkCategoryManager } from "./PersonalWorkCategoryManager";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Plus, Check, ChevronRight, Circle, ExternalLink, Loader2, Share2, X } from "lucide-react";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";
import { useAppDialog } from "@/domains/shared/feedback";
import { AsyncActionButton, useUiMutation } from "@/domains/shared/ui/mutation";
import {
  ProgressMetric,
  AdminUserAvatar,
  AdminUserAvatarStack,
  AdminViewTabs,
} from "@/domains/shared/ui/admin-design-contract";
import { replacePersonalChecklistSharesAction, addPersonalWorkChecklistItemAction, createPersonalWorkAction, deletePersonalWorkChecklistItemAction, completePersonalWorkAction, replacePersonalWorkSharesAction, searchPersonalWorkTargetsAction, syncPersonalWorkCalendarAction, togglePersonalWorkChecklistItemAction, updatePersonalWorkAction } from "../actions/personal-work.actions";
import { PERSONAL_WORK_TYPES, type PersonalWorkDomain, type PersonalWorkItem, type PersonalWorkPageData, type PersonalWorkTarget, type PersonalWorkTargetType } from "../shared/personal-work.types";
import { PersonalWorkShareEditor } from "./PersonalWorkShareEditor";



const quickCategoryKeys = new Set(["GENERAL", "WORK", "WATCHSHOP"]);

const domainTargets: Record<PersonalWorkDomain, { type: PersonalWorkTargetType; label: string }[]> = {
  WATCHSHOP: [],
  CODEX_WORK: [],
  GENERAL: [],
  WORK: [],
  MEDIA: [{ type: "WATCH", label: "Watch" }],
  TECHNICAL: [
    { type: "WATCH", label: "Watch" },
    { type: "SERVICE_REQUEST", label: "Yêu cầu kỹ thuật" },
  ],
  SALES: [
    { type: "WATCH", label: "Watch" },
    { type: "PURCHASE_REQUEST", label: "Yêu cầu mua hàng" },
  ],
  ORDER: [{ type: "ORDER", label: "Đơn hàng" }],
  ACQUISITION: [{ type: "ACQUISITION", label: "Phiếu nhập" }],
};

function localInputDate(date: Date) {
  return localDayKey(date);
}

function isPastDueDate(value: string | null, now: Date) {
  if (!value) return false;
  return localDayKey(new Date(value)) < localDayKey(now);
}

function dueLabel(value: string | null, timed = false) {
  if (!value) return "Chưa có lịch";
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Bangkok",
    ...(timed ? { hour: "2-digit" as const, minute: "2-digit" as const } : {}),
  }).format(new Date(value));
}



function localDayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}







export function PersonalWorkClient({ data, embedded = false }: { data: PersonalWorkPageData; embedded?: boolean }) {
  const router = useRouter();
  const searchParams=useSearchParams();
  const [detachingEntryId,setDetachingEntryId]=useState<string|null>(null);
  const requestedItem=searchParams.get("item");
  const listOnly=searchParams.get("view")==="list";
  const [compactCreateOpen,setCompactCreateOpen]=useState(false);
  const [eventCreating,setEventCreating]=useState(false);
  const compactCreateTrigger=useRef<HTMLButtonElement>(null),quickCreateTitle=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(compactCreateOpen)quickCreateTitle.current?.focus({preventScroll:true});},[listOnly,compactCreateOpen]);
  const openedItem=useRef<string|null>(null);
  const appDialog = useAppDialog();
  const notify = useNotify();
  const completionMutation = useUiMutation();
  const checklistMutation = useUiMutation();
  
  const calendarSyncMutation = useUiMutation();
  
  
  const [calendarSyncFailures, setCalendarSyncFailures] = useState<Record<string, {id:string;title:string}>>({});
  const [pending, startTransition] = useTransition();
  const [view, setView] = useState<WorkListQuery["view"]>(listOnly ? "ALL" : "TODAY");
  const [scope, setScope] = useState<"MINE" | "SHARED" | "ALL">("ALL");
  const [workSearch,setWorkSearch]=useState("");
  const [workSearchDraft,setWorkSearchDraft]=useState("");
  const [domain, setDomain] = useState<string>("ALL");
  const [quickScheduleOpen,setQuickScheduleOpen] = useState(false);
  const [newCategoryKey, setNewCategoryKey] = useState("GENERAL");
  const [editCategoryKey, setEditCategoryKey] = useState("GENERAL");
  
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const reminderMinutes = 60;
  const [newTags, setNewTags] = useState("");
  const [editTags, setEditTags] = useState("");
  
  const [newDomain, setNewDomain] = useState<PersonalWorkDomain>("GENERAL");
  const [workType, setWorkType] = useState<string>(PERSONAL_WORK_TYPES.GENERAL[0].key);
  const creatingEvent = isPersonalEvent(workType);
  const creatingContinuous = isContinuousWork(workType);
  const [targetType, setTargetType] = useState<PersonalWorkTargetType | "">("");
  const [targetQuery, setTargetQuery] = useState("");
  const [targetResults, setTargetResults] = useState<PersonalWorkTarget[]>([]);
  const [selectedTargets, setSelectedTargets] = useState<PersonalWorkTarget[]>([]);
  const [dueAt, setDueAt] = useState(localInputDate(new Date()));
  const [quickStartTime, setQuickStartTime] = useState("09:00");
  const [quickEndTime, setQuickEndTime] = useState("10:00");
  const [estimatedDays, setEstimatedDays] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [quickTimingOpen,setQuickTimingOpen]=useState(false);
  const [quickTimingError,setQuickTimingError]=useState<string|null>(null);
  const quickTimingTrigger=useRef<HTMLButtonElement>(null);
  const quickTimingId=useId();
  const closeQuickTiming=useCallback(()=>setQuickTimingOpen(false),[]);
  const today=localInputDate(new Date());
  const tomorrow=localInputDate(new Date(Date.now()+86400000));
  const quickDayLabel=dueAt===today?"Hôm nay":dueAt===tomorrow?"Ngày mai":dueAt.split("-").reverse().join("/");
  const quickTimingLabel=!dueAt?"Chưa có lịch":`${quickDayLabel} · ${!quickStartTime&&!quickEndTime?"Cả ngày":quickStartTime+(quickEndTime?`–${quickEndTime}`:"")}${estimatedDays>1?` · ${estimatedDays} ngày`:""}`;
  
  
  
  
  
  
  
  
  
  
  
  
  
  
  
  const [completedOverrides, setCompletedOverrides] = useState<Record<string, PersonalWorkItem>>({});
  const [recentCompletions, setRecentCompletions] = useState<Record<string, boolean>>({});
  const completionTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => completionTimers.current.forEach(clearTimeout), []);
  useEffect(() => {
    setCompletedOverrides(current => {
      const confirmed = Object.keys(current).filter(id => data.items.some(item => item.id === id && item.status === current[id].status));
      if (!confirmed.length) return current;
      const next = {...current}; confirmed.forEach(id => delete next[id]); return next;
    });
  }, [data.items]);
  const workItems = useMemo(() => data.items.map(item => completedOverrides[item.id] || item), [data.items, completedOverrides]);
  const editingSource = useRef(workItems);
  const itemMap = useMemo(() => new Map(workItems.map(item => [item.id, item])), [workItems]);
  
  const [checklistMedia,setChecklistMedia]=useState<{href:string;title:string}|null>(null);
  const checklistConfirming=useRef(false);
  const [editingItem, setEditingItem] = useState<PersonalWorkItem | null>(null);
  const activeEditingId = useRef<string | null>(null);
  activeEditingId.current = editingItem?.id ?? null;
  const [editingChecklistTitleId, setEditingChecklistTitleId] = useState<string | null>(null);
  useEffect(()=>setEditingChecklistTitleId(null),[editingItem?.id]);
  const editingItemId = editingItem?.id;
  const editCategories = editingItem?.access === "OWNER"
    ? data.categories
    : [...data.categories.filter(c => c.isDefault), ...(editingItem && !editingItem.category.isDefault ? [editingItem.category] : []), ...(editingItem?.workKind ? [editingItem.workKind] : [])];
  const filterCategories = [...new Map(
    [...data.categories, ...workItems.map(item => item.category), ...workItems.flatMap(item=>item.workKind?[item.workKind]:[])].map(c => [c.key, c]),
  ).values()];
  useEffect(() => {
    if (!data.categories.some(c => c.key === newCategoryKey)) {
      setNewCategoryKey("GENERAL");
      setNewDomain("GENERAL");
      setWorkType("REMINDER");
      setSelectedTargets([]);
    }

  }, [data.categories, newCategoryKey]);
  useEffect(() => {
    if (domain !== "ALL" && !data.categories.some(c => c.key === domain) && !workItems.some(item => (item.category.key === domain || item.workKind?.key === domain))) setDomain("ALL");
  }, [data.categories, workItems, domain]);
  const [editTitle, setEditTitle] = useState("");
  const [editReminder,setEditReminder]=useState<number|null>(60);
  const [editNote, setEditNote] = useState("");
  const [editUpdateBody, setEditUpdateBody] = useState("");
  const [editDomain, setEditDomain] = useState<PersonalWorkDomain>("GENERAL");
  const [editDueAt, setEditDueAt] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editWorkType, setEditWorkType] = useState("");
  const [editScheduleError, setEditScheduleError] = useState<string | null>(null);
  const [editEstimatedDays, setEditEstimatedDays] = useState(1);
  const [editTargets, setEditTargets] = useState<PersonalWorkTarget[]>([]);
  const [editTargetType, setEditTargetType] = useState<PersonalWorkTargetType | "">("");
  const [editTargetQuery, setEditTargetQuery] = useState("");
  const [editTargetResults, setEditTargetResults] = useState<PersonalWorkTarget[]>([]);
  const [editShares, setEditShares] = useState<PersonalWorkItem["sharedWith"]>([]);
  const [newChecklistTitle, setNewChecklistTitle] = useState("");
  const [addingChecklist, setAddingChecklist] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(true);
  const [editingTitle, setEditingTitle] = useState(false);
  const [scheduleExpanded, setScheduleExpanded] = useState(false);
  
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>{if(document.visibilityState==="visible")setNow(new Date());},60000);return()=>clearInterval(timer);},[]);
  const listQuery = useMemo<WorkListQuery>(()=>({view,scope,domain,day:scheduleDate(now),q:workSearch}),[view,scope,domain,now,workSearch]);
  const matchingItems = useMemo(()=>workItems.filter(item=>matchesWorkList(item,listQuery)||Boolean(recentCompletions[item.id])&&view!=="DONE"&&item.status==="DONE"&&matchesWorkList({...item,status:"TODO"},listQuery)).sort(compareWorkList),[workItems,listQuery,recentCompletions,view]);
  const viewCounts = useMemo(()=>workViewCounts(workItems,listQuery),[workItems,listQuery]);
  const paged = useWorkListPage(Boolean(data.pagination),listQuery,data.items,data.initialList,data.items);
  const matchingIds = new Set(matchingItems.map(item=>item.id));
  const items = data.pagination ? paged.items.map(item=>completedOverrides[item.id]||item).filter(item=>matchingIds.has(item.id)) : matchingItems;
  const [openingDetail,setOpeningDetail] = useState<{item: PersonalWorkItem; error?: string} | null>(null);
  const detailRequest = useRef(0);
  useEffect(() => () => { ++detailRequest.current; }, []);
  const openCount = viewCounts.OPEN;
  const overdue = viewCounts.OVERDUE;
  const continuousItems=workItems.filter(item=>isContinuousWork(item.workType)&&matchesWorkList(item,{...listQuery,view:"ALL"}));
  
  
  

  useEffect(() => {
    if (!message || messageIsError) return;
    const timeoutId = window.setTimeout(() => setMessage(null), 5000);
    return () => window.clearTimeout(timeoutId);
  }, [message, messageIsError]);

  useEffect(() => {
    if (!editingItemId || editingSource.current === workItems) return;
    editingSource.current = workItems;
    const refreshed = workItems.find((item) => item.id === editingItemId);
    if(!refreshed&&editingItemId!==requestedItem){setEditingItem(null);return;}
    if(refreshed&&refreshed.detailsLoaded!==false){setEditingItem(refreshed);return;}
    let cancelled=false;
    void loadPersonalWorkDetailAction(editingItemId).then(item=>{if(!cancelled)setEditingItem(item);}).catch(()=>{if(!cancelled){setEditingItem(null);setMessageIsError(true);setMessage("Công việc không còn khả dụng hoặc quyền xem đã thay đổi.");}});
    return()=>{cancelled=true;};
  }, [workItems, editingItemId, requestedItem]);

  function run<T>(action: () => Promise<T>, success?: string | ((result: T) => string), onSuccess?: () => void, refresh = false) {
    setMessage(null);
    setMessageIsError(false);
    startTransition(async () => {
      try {
        const result = await action();
        onSuccess?.();
        if (success) setMessage(typeof success === "function" ? success(result) : success);
        if (refresh) router.refresh();
      } catch (error) {
        setMessageIsError(true);
        setMessage(personalWorkActionFailure(error));
      }
    });
  }

  function rememberCalendarSave(task: {id:string;title:string}, result: CalendarSaveResult) {
    setCalendarSyncFailures(current => {
      const next = {...current};
      if (result.calendarSync === "FAILED") next[task.id] = task;
      else delete next[task.id];
      return next;
    });
  }

  async function completeWork(item: PersonalWorkItem, finalize = false) {
    if (item.checklistOnly || item.access === "VIEWER" || item.status === "CANCELLED" || isContinuousWork(item.workType) || isPersonalEvent(item.workType)) return;
    const done = item.status !== "DONE";
    if(checklistConfirming.current)return;checklistConfirming.current=true;
    let accepted=false;
    try{accepted=await appDialog.confirm({title:done?"Hoàn thành công việc?":"Mở lại công việc?",message:finalize?`Xác nhận hoàn thành “${item.title}”? Danh sách đầu việc sẽ được khóa sau bước này.`:`${done?"Đánh dấu hoàn thành":"Mở lại"} “${item.title}”?`,confirmText:done?"Hoàn thành công việc":"Mở lại công việc",cancelText:"Bỏ qua",tone:done?"success":"default"});}finally{checklistConfirming.current=false;}
    if(!accepted)return;
    void completionMutation.run({
      key: `complete:${item.id}`,
      action: async () => {
        const result = await completePersonalWorkAction({id:item.id, status:done ? "DONE" : "TODO", finalizeChecklist:finalize});
        if (!result.ok) throw new Error(result.error);
        rememberCalendarSave(item, result);
        return result;
      },
      onSuccess: result => {
        const updated: PersonalWorkItem = {...item, status:done ? "DONE" : "TODO", progressPercent:done ? 100 : item.progressPercent,
          completedAt:done ? new Date().toISOString() : null, ...(!done?{checklistLockedAt:null}:{}), ...(finalize ? {checklistLockedAt:new Date().toISOString()} : {})};
        setCompletedOverrides(current => ({...current, [item.id]:updated}));
        setEditingItem(current => current?.id === item.id ? {...current, ...updated} : current);
        if (done) {
          setRecentCompletions(current => ({...current, [item.id]:true}));
          completionTimers.current.push(setTimeout(() => setRecentCompletions(current => {const next={...current};delete next[item.id];return next;}), 1000));
        }
        const message = done ? "Đã hoàn thành công việc" : "Đã mở lại công việc";
        if (result.calendarSync === "FAILED") notify.warning({message:`${message}. Chưa đồng bộ Google Calendar.`, density:"compact"});
        else notify.success({message, density:"compact"});
        router.refresh();
      },
      errorMessage: personalWorkActionFailure,
    });
  }

  function changeDomain(nextDomain: PersonalWorkDomain) {
    setNewDomain(nextDomain);
    setWorkType(previous=>isContinuousWork(previous)?"CONTINUOUS":isPersonalEvent(previous)?"EVENT":PERSONAL_WORK_TYPES[nextDomain][0]?.key || "");
    setTargetType(domainTargets[nextDomain][0]?.type || "");
    setTargetQuery("");
    setTargetResults([]);
    setSelectedTargets([]);
  }

  function searchTargets() {
    if (!targetType) return;
    run(async () => {
      const result = await searchPersonalWorkTargetsAction({ type: targetType, query: targetQuery });
      setTargetResults(result.items);
    }, undefined, undefined, false);
  }

  function searchEditTargets() {
    if (!editTargetType) return;
    run(async () => {
      const result = await searchPersonalWorkTargetsAction({
        type: editTargetType,
        query: editTargetQuery,
      });
      setEditTargetResults(result.items);
    }, undefined, undefined, false);
  }

  

  function syncCreatedCalendarTask(task: {id:string;title:string}) {
    void calendarSyncMutation.run({
      key: `calendar-sync:${task.id}`,
      action: () => syncPersonalWorkCalendarAction(task.id),
      onSuccess: () => {
        setCalendarSyncFailures(current => {
          const remaining = {...current};
          delete remaining[task.id];
          return remaining;
        });
        router.refresh();
      },
      onError: () => {
        setCalendarSyncFailures(current => ({...current, [task.id]:task}));
        router.refresh();
      },
      errorMessage: `Công việc “${task.title}” đã được lưu, nhưng chưa đồng bộ Google Calendar. Bạn có thể thử đồng bộ lại.`,
    });
  }

  

  const openTaskEdit = useCallback(async (selected: PersonalWorkItem) => {
    const version=++detailRequest.current;
    let item=selected;
    if(item.detailsLoaded===false){
      setOpeningDetail({item:selected});
      try{item=await loadPersonalWorkDetailAction(item.id);}catch{if(version===detailRequest.current)setOpeningDetail({item:selected,error:"Không mở được công việc. Vui lòng thử lại."});return;}
      if(version!==detailRequest.current)return;
    }
    setOpeningDetail(null);
    setMessage(null);
    setMessageIsError(false);
    setEditingTitle(false);
    setScheduleExpanded(false);
    setHistoryExpanded(!window.matchMedia("(max-width: 760px)").matches);
    editingSource.current = workItems;
    setEditingItem(item);
    setEditTitle(item.title);
    setEditReminder(item.reminderMinutes === undefined ? 60 : item.reminderMinutes);
    setEditTags(item.tags.join(", "));
    setEditNote(item.note || "");
    setEditUpdateBody("");

    setEditDomain(item.domain);
    setEditCategoryKey(item.workKind && !item.mediaWork && !item.targets.some(target=>target.type==="PURCHASE_REQUEST") ? item.workKind.key : item.category.key);
    setEditDueAt(item.dueAt ? scheduleDate(item.dueAt) : "");
    setEditStartTime(personalEventTiming(item).timed && item.dueAt ? scheduleTime(item.dueAt) : "");
    setEditEndTime(item.scheduledEndAt ? scheduleTime(item.scheduledEndAt) : "");
    setEditWorkType(item.workType || PERSONAL_WORK_TYPES[item.domain][0].key);
    setEditScheduleError(null);
    setEditEstimatedDays(item.scheduledEndAt && item.dueAt
      ? Math.round((Date.parse(`${scheduleDate(item.scheduledEndAt)}T00:00:00Z`) - Date.parse(`${scheduleDate(item.dueAt)}T00:00:00Z`)) / 86400000) + 1
      : item.estimatedDays || 1);
    setEditTargets(item.targets);
    setEditTargetType(domainTargets[item.domain][0]?.type || "");
    setEditTargetQuery("");
    setEditTargetResults([]);
    setEditShares(item.sharedWith);
    setNewChecklistTitle("");
    setAddingChecklist(false);
  }, [workItems]);
  const openedWork = useRef<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("work");
    const item = id && workItems.find(candidate => candidate.id === id);
    if (item && openedWork.current !== id) { openedWork.current = id; openTaskEdit(item); }
  }, [workItems, openTaskEdit]);

  const editingCategory = editCategories.find(category => category.key === editCategoryKey) ?? editingItem?.category;

  const originalEditValues = editingItem ? [
    editingItem.title, editingItem.note || "", editingItem.domain,
    editingItem.workKind && !editingItem.mediaWork && !editingItem.targets.some(target => target.type === "PURCHASE_REQUEST")
      ? editingItem.workKind.key : editingItem.category.key,
    editingItem.workType || PERSONAL_WORK_TYPES[editingItem.domain][0].key,
    editingItem.reminderMinutes === undefined ? 60 : editingItem.reminderMinutes,
    [...editingItem.tags].sort(), editingItem.targets.map(target => `${target.type}:${target.id}`).sort(),
    editingItem.dueAt ? scheduleDate(editingItem.dueAt) : "",
    personalEventTiming(editingItem).timed && editingItem.dueAt ? scheduleTime(editingItem.dueAt) : "",
    editingItem.scheduledEndAt ? scheduleTime(editingItem.scheduledEndAt) : "",
    editingItem.scheduledEndAt && editingItem.dueAt
      ? Math.round((Date.parse(`${scheduleDate(editingItem.scheduledEndAt)}T00:00:00Z`) - Date.parse(`${scheduleDate(editingItem.dueAt)}T00:00:00Z`)) / 86400000) + 1
      : editingItem.estimatedDays || 1,
  ] : [];
  const currentEditValues = [
    editTitle.trim(), editNote, editDomain, editCategoryKey, editWorkType, editReminder,
    parsePersonalWorkTags(editTags).sort(), editTargets.map(target => `${target.type}:${target.id}`).sort(),
    editDueAt, editStartTime, editEndTime, editEstimatedDays,
  ];
  const editHasChanges = editingItem && (
    JSON.stringify(currentEditValues) !== JSON.stringify(originalEditValues) ||
    Boolean(editUpdateBody.trim()) || sharesChanged(editingItem.sharedWith, editShares)
  );

  function addChecklistItem() {
    if (!editingItem || pending || completionMutation.hasPending || checklistMutation.hasPending || editingItem.checklistLockedAt || editingItem.access === "VIEWER" || editingItem.status === "DONE" || editingItem.status === "CANCELLED") return;
    const title = newChecklistTitle.trim();
    if (!title) return;
    const snapshot = editingItem;
    const temporaryId = `optimistic-${Date.now()}`;
    void checklistMutation.run({
      key: "checklist:add",
      optimistic: () => {
        setOptimisticChecklist([
          ...editingItem.checklist,
          { id: temporaryId, title, isDone: false },
        ]);
        setNewChecklistTitle("");
        return snapshot;
      },
      action: () => addPersonalWorkChecklistItemAction({ taskItemId: editingItem.id, title }),
      rollback: (previous) => {
        setEditingItem(previous);
        setNewChecklistTitle(title);
      },
      onSuccess: (result) => {
        setAddingChecklist(false);
        setEditingItem((current) => current ? {
          ...current,
          checklist: current.checklist.map((item) => item.id === temporaryId ? result.item : item),
        } : current);
        router.refresh();
      },
    });
  }

  function setOptimisticChecklist(checklist: PersonalWorkItem["checklist"]) {
    setEditingItem((current) => {
      if (!current) return current;
      const done = checklist.filter((item) => item.isDone).length;
      return {
        ...current,
        checklist,
        progressMode: "CHECKLIST",
        progressPercent: checklist.length ? Math.round((done / checklist.length) * 100) : 0,
      };
    });
  }

  useEffect(()=>{
    if(!requestedItem||openedItem.current===requestedItem||!/^[\w:-]{1,160}$/.test(requestedItem))return;
    const id=data.mergedWorkRedirects?.[requestedItem]||requestedItem,item=itemMap.get(id);openedItem.current=requestedItem;
    if(item){void openTaskEdit(item);return;}
    let cancelled=false;
    void loadPersonalWorkDetailAction(id).then(detail=>{if(!cancelled)void openTaskEdit(detail);}).catch(()=>{if(!cancelled){setMessageIsError(true);setMessage("Công việc không còn khả dụng hoặc bạn không có quyền xem.");}});
    return()=>{cancelled=true;if(openedItem.current===requestedItem)openedItem.current=null;};
  },[requestedItem,itemMap,openTaskEdit,data.mergedWorkRedirects]);
  const workSummary = <div className={listStyles.summary}><MobileBusinessShortcut active={view==="OPEN"} onClick={()=>setView("OPEN")}><b className="tabular-nums">{openCount}</b> đang mở</MobileBusinessShortcut>{continuousItems.length>0&&<span>{continuousItems.length} duy trì</span>}<MobileBusinessShortcut active={view==="OVERDUE"} onClick={()=>setView("OVERDUE")}><b className="tabular-nums">{overdue}</b> quá hạn</MobileBusinessShortcut></div>;
  const mediaMergeAction = <PersonalMediaMerge items={data.items} onMerged={id=>{const url=new URL(window.location.href);url.searchParams.set("item",id);router.replace(url.pathname+url.search);router.refresh();}}/>;
  return (
    <PersonalWorkWorkspace embedded={embedded} search={<form className={listStyles.mobileWorkSearch} role="search" aria-label="Tìm công việc" onSubmit={event=>{event.preventDefault();setWorkSearch(workSearchDraft.trim());event.currentTarget.querySelector<HTMLInputElement>('input')?.blur();}}><input type="search" maxLength={120} aria-label="Tìm tên công việc" placeholder="Tìm tên công việc…" value={workSearchDraft} onChange={event=>setWorkSearchDraft(event.target.value)}/><AdminButton type="submit" variant="quiet">Tìm</AdminButton></form>} mobilePrimaryAction={<MobileQuickCreate label="Tạo việc nhanh" disabled={pending||eventCreating} expanded={compactCreateOpen} controls="personal-work-quick-create" onClick={()=>{setCompactCreateOpen(open=>!open);setQuickTimingOpen(false);}}/>} userId={data.currentUserId} compact={listOnly} primaryAction={<AdminWorkspaceCreate anchorRef={compactCreateTrigger} reveal><AdminButton ref={compactCreateTrigger} type="button" variant={compactCreateOpen?"quiet":"primary"} density="compact" disabled={pending||eventCreating} aria-expanded={compactCreateOpen} aria-controls="personal-work-quick-create" onClick={()=>{setCompactCreateOpen(open=>!open);setQuickTimingOpen(false);}}>{compactCreateOpen?<X className="h-4 w-4"/>:<Plus className="h-4 w-4"/>}{compactCreateOpen?"Thu gọn tạo việc":"Tạo việc"}</AdminButton></AdminWorkspaceCreate>} view={view} onView={setView} counts={viewCounts} summary={workSummary} tools={<>{!listOnly && <PersonalWorkListToolbar summary={workSummary} inline hideViews view={view} onView={setView} counts={viewCounts} scope={scope} onScope={setScope} domain={domain} onDomain={setDomain} categories={filterCategories} onManage={() => setCategoryManagerOpen(true)} />}{!listOnly && mediaMergeAction}</>}>
      
      {categoryManagerOpen && <PersonalWorkCategoryManager categories={data.categories.filter(category=>category.key!=="CODEX_WORK")} canManageDefaults={data.canManageDefaultCategories} onClose={() => setCategoryManagerOpen(false)} />}

      <section id="personal-work-quick-create" aria-label={creatingEvent?"Tạo sự kiện thông báo":"Tạo công việc"} hidden={!compactCreateOpen} className={!compactCreateOpen ? "hidden" : "border-b border-slate-100 pb-4"}>
        <form
          className="flex min-w-0 flex-col px-1 pt-3"
          onKeyDown={event=>{if(event.key==="Escape"&&!pending&&!eventCreating){event.preventDefault();event.stopPropagation();if(quickTimingOpen){setQuickTimingOpen(false);quickTimingTrigger.current?.focus();return;}setCompactCreateOpen(false);compactCreateTrigger.current?.focus();}}}
          onSubmit={(event) => {
            event.preventDefault();
            if(creatingEvent)return;
            const nextTitle = title.trim();
            if (!nextTitle) {
              setMessageIsError(true);
                setMessage("Vui lòng nhập nội dung công việc cần làm");
              return;
            }
            let schedule: {dueAt:string|null;scheduledEndAt:string|null};
            try {
              if(creatingEvent&&!dueAt)throw new Error("Sự kiện cần ngày diễn ra");
              if(quickTimingError)throw new Error(quickTimingError);
              schedule=!creatingContinuous&&dueAt?personalItemScheduleInput(dueAt,quickStartTime,quickEndTime,estimatedDays,creatingEvent):{dueAt:null,scheduledEndAt:null};
            } catch(error) {
              setQuickTimingError(error instanceof Error?error.message:"Kiểm tra lịch thực hiện.");setQuickScheduleOpen(true);setQuickTimingOpen(true);return;
            }
            run(
              async () => {
                const created = await createPersonalWorkAction({
                  title: nextTitle,
                  reminderMinutes:creatingContinuous?null:reminderMinutes,
                    tags: creatingContinuous ? [] : parsePersonalWorkTags(newTags),
                  domain: creatingEvent ? "GENERAL" : newDomain,
                  categoryKey: creatingEvent ? "GENERAL" : newCategoryKey,
                  workType,
                  targets: creatingEvent ? [] : selectedTargets,
                  ...schedule,
                  estimatedDays:creatingContinuous?1:estimatedDays,
                });
                if (data.calendar.connected&&!creatingContinuous) syncCreatedCalendarTask({id:created.id,title:nextTitle});
              },
              isPersonalEvent(workType) ? "Đã thêm sự kiện" : "Đã thêm công việc",
              () => {
                setTitle("");
                setQuickTimingOpen(false);setQuickTimingError(null);
                setCompactCreateOpen(false);compactCreateTrigger.current?.focus();
                setEstimatedDays(1);
                setNewTags("");
                setTargetQuery("");
                setTargetResults([]);
                setSelectedTargets([]);
              },
            );
          }}
        >
          <AdminViewTabs
            label="Kiểu mục"
            value={creatingContinuous?"CONTINUOUS":creatingEvent ? "EVENT" : "TASK"}
            items={[{ value: "TASK", label: "Công việc" }, { value: "EVENT", label: "Sự kiện" },{value:"CONTINUOUS",label:"Duy trì"}]}
            onValueChange={value => {if(eventCreating)return;setQuickTimingOpen(false);setWorkType(value === "CONTINUOUS"?"CONTINUOUS":value === "EVENT" ? "EVENT" : PERSONAL_WORK_TYPES[newDomain][0].key);}}
            className="mb-2 max-w-sm"
          />
          {creatingEvent ? <PersonalEventComposer onBusyChange={setEventCreating} onCreated={()=>{setCompactCreateOpen(false);setView("EVENTS");setDomain("ALL");setScope("ALL");setWorkSearch("");setWorkSearchDraft("");router.refresh();}}/> : <>
          <div className={createStyles.toolbar} data-has-kind={!creatingEvent&&!creatingContinuous&&newDomain==="WATCHSHOP"} data-expanded={quickScheduleOpen} data-kind={creatingContinuous?"CONTINUOUS":creatingEvent?"EVENT":"TASK"}>
            <input
              ref={quickCreateTitle}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label={creatingContinuous?"Tên việc duy trì":creatingEvent ? "Tên sự kiện" : "Tên công việc"}
              placeholder={creatingContinuous?"Việc cần duy trì...":creatingEvent?"Tên sự kiện...":"Việc cần làm..."}
              className="h-11 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
            <AdminButton variant="contextual" className={createStyles.mobileSummary} type="button" aria-label="Lịch và phân loại" aria-expanded={quickScheduleOpen} onClick={()=>setQuickScheduleOpen(value=>!value)}><span>{creatingEvent?"Sự kiện":data.categories.find(category=>category.key===newCategoryKey)?.label || "Cá nhân"}{!creatingContinuous && ` · ${dueAt ? dueAt.split("-").reverse().slice(0,2).join("/") : "Chưa có lịch"}`}</span><ChevronRight size={14} aria-hidden="true"/></AdminButton>
            {!creatingEvent && (
            <select
              aria-label="Nhóm công việc"
              value={data.categories.find(category=>category.key===newCategoryKey)?.parentKey || newCategoryKey}
              onChange={(e) => { setNewCategoryKey(e.target.value); changeDomain(data.categories.find(c => c.key === e.target.value)?.domain || "GENERAL"); }}
              className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              {data.categories.filter(item=>!item.parentKey&&(!item.isDefault||quickCategoryKeys.has(item.key))).map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
            )}
            {!creatingEvent&&!creatingContinuous&&newDomain==="WATCHSHOP"&&<div className={createStyles.kind}><PersonalWorkKindSelect compact categories={data.categories} categoryKey={newCategoryKey} onChange={key=>{setNewCategoryKey(key);changeDomain("WATCHSHOP");}}/></div>}
            {!creatingContinuous&&<AdminButton ref={quickTimingTrigger} type="button" variant="secondary" density="compact" className={createStyles.scheduleSummary} title={quickTimingLabel} aria-label={`Lịch thực hiện: ${quickTimingLabel}`} aria-expanded={quickTimingOpen} aria-controls={quickTimingId} onClick={()=>setQuickTimingOpen(open=>!open)}><CalendarDays className="h-4 w-4"/><span>{quickTimingLabel}</span>{(estimatedDays!==1||newTags.trim())&&<span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" aria-label="Đã chỉnh tùy chọn"/>}</AdminButton>}

            <AdminButton variant="primary"
              type="submit"
              disabled={pending}
              className="h-11 rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {creatingContinuous?"Thêm việc duy trì":creatingEvent?"Thêm sự kiện":"Thêm việc"}
            </AdminButton>
          </div>
          {quickTimingOpen&&!creatingContinuous&&<PersonalWorkFloatingPanel id={quickTimingId} anchor={quickTimingTrigger.current} onClose={closeQuickTiming} label="Lịch thực hiện" className={`${createStyles.scheduleEditor} max-h-[calc(100dvh_-_24px)] space-y-3 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white p-3 shadow-lg`}>
            <h3 className="text-sm font-semibold text-slate-950">Lịch & tùy chọn</h3>
            {quickTimingError&&<p role="alert" className="text-xs text-rose-700">{quickTimingError}</p>}
            <PersonalWorkScheduleFields date={dueAt} days={estimatedDays} start={quickStartTime} end={quickEndTime} onValidityChange={setQuickTimingError} onChange={(date,days,start,end)=>{setDueAt(date);setEstimatedDays(days);setQuickStartTime(start);setQuickEndTime(end);}}/>
            <div className="space-y-3">
              <PersonalWorkTagsField value={newTags} onChange={setNewTags} />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">{!creatingEvent?<AdminButton type="button" variant="quiet" density="compact" onClick={()=>{setDueAt("");setQuickStartTime("");setQuickEndTime("");setQuickTimingError(null);closeQuickTiming();quickTimingTrigger.current?.focus();}}>Bỏ lịch</AdminButton>:<span/>}<AdminButton type="button" variant="secondary" density="compact" onClick={()=>{closeQuickTiming();quickTimingTrigger.current?.focus();}}>Xong</AdminButton></div>
          </PersonalWorkFloatingPanel>}

          {!isContinuousWork(workType)&&!isPersonalEvent(workType) && (PERSONAL_WORK_TYPES[newDomain].length > 1 || domainTargets[newDomain].length > 0) && (
            <div data-expanded={quickScheduleOpen} className={`${createStyles.classification} mt-3 grid gap-3 md:grid-cols-[220px_180px_minmax(0,1fr)_auto]`}>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Loại công việc</span>
                <select
                  aria-label="Loại công việc"
                  value={workType}
                  onChange={(e) => setWorkType(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {PERSONAL_WORK_TYPES[newDomain].map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              {domainTargets[newDomain].length > 0 && (
                <>
                  <label className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Liên kết tới</span>
                <select
                  value={targetType}
                  onChange={(e) => {
                    setTargetType(e.target.value as PersonalWorkTargetType);
                    setSelectedTargets([]);
                    setTargetResults([]);
                  }}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {domainTargets[newDomain].map((item) => (
                    <option key={item.type} value={item.type}>
                      {item.label}
                    </option>
                  ))}
                </select>
                  </label>
                  <label className="relative space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Tìm đối tượng nghiệp vụ
                </span>
                <input
                  value={targetQuery}
                  onChange={(e) => {
                    setTargetQuery(e.target.value);
                  }}
                  placeholder="Tên, SKU hoặc mã tham chiếu..."
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                />
                {targetResults.length > 0 && (
                  <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                    {targetResults.map((item) => (
                      <AdminButton variant="contextual"
                        type="button"
                        key={`${item.type}-${item.id}`}
                        onClick={() => {
                          setSelectedTargets((current) => current.some((target) => target.type === item.type && target.id === item.id) ? current : [...current, item]);
                          setTargetQuery("");
                          setTargetResults([]);
                        }}
                        className="block w-full rounded-md px-3 py-2 text-left hover:bg-slate-50"
                      >
                        <span className="block text-sm font-medium text-slate-900">{item.label}</span>
                        {item.secondary && <span className="block text-xs text-slate-500">{item.secondary}</span>}
                      </AdminButton>
                    ))}
                  </div>
                )}
                {selectedTargets.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedTargets.map((target) => (
                      <AdminButton variant="secondary" density="compact"
                        type="button"
                        key={`${target.type}:${target.id}`}
                        onClick={() => setSelectedTargets((current) => current.filter((item) => item.type !== target.type || item.id !== target.id))}
                        className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-rose-50 hover:text-rose-700"
                      >
                        {target.label} ×
                      </AdminButton>
                    ))}
                  </div>
                )}
                  </label>
                  <AdminButton variant="secondary"
                type="button"
                disabled={pending || !targetType}
                onClick={searchTargets}
                className="mt-5 h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Tìm
                  </AdminButton>
                </>
              )}
            </div>
          )}
          </>}
        </form>


      </section>

      {message && !(editingItem && messageIsError) && (
        <div role={messageIsError ? "alert" : "status"} className={messageIsError ? "rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" : "rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800"}>{message}</div>
      )}
      {Object.values(calendarSyncFailures).map(task => (
        <div key={task.id} role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span>Đã lưu “{task.title}”. Chưa đồng bộ Google Calendar.</span>
          <AsyncActionButton variant="secondary" type="button" pending={calendarSyncMutation.isPending(`calendar-sync:${task.id}`)} pendingLabel="Đang đồng bộ…" onClick={() => syncCreatedCalendarTask(task)} className="rounded-md px-2 py-1 font-semibold hover:bg-amber-100">Thử đồng bộ lại</AsyncActionButton>
        </div>
      ))}

      <section className={`${listStyles.pane} order-1 flex min-h-0 flex-col bg-transparent`}>
          {listOnly && <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><PersonalWorkListToolbar hideViews={!listOnly} view={view} onView={setView} counts={viewCounts} scope={scope} onScope={setScope} domain={domain} onDomain={setDomain} categories={filterCategories} onManage={() => setCategoryManagerOpen(true)} />{mediaMergeAction}</div>}
          <div role="list" aria-label="Công việc" data-work-scroll={listOnly || undefined} tabIndex={0} className={listStyles.listViewport}>
            {items.length ? (
              items.map((item) => {
                const late = !isContinuousWork(item.workType) && !isPersonalEvent(item.workType) && item.status !== "DONE" && isPastDueDate(item.scheduledEndAt || item.dueAt, now);
                return <PersonalWorkListRow key={item.id} item={item} now={now} showDate={view !== "TODAY"} late={item.status!=="CANCELLED"&&late}
                  scheduleLabel={dueLabel(item.dueAt, personalEventTiming(item).timed)} pending={pending || completionMutation.isPending(`complete:${item.id}`)} completionPending={completionMutation.isPending(`complete:${item.id}`)} justCompleted={Boolean(recentCompletions[item.id])} onOpen={() => openTaskEdit(item)}
                  onComplete={() => item.progressMode === "CHECKLIST" && item.status !== "DONE" ? openTaskEdit(item) : completeWork(item)} />;
              })
            ) : (
              <div className="flex flex-col items-center py-16 text-center">
                {data.pagination && paged.loading ? <><Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-slate-300"/><p role="status" className="mt-3 text-sm text-slate-500">Đang tải công việc…</p></> : data.pagination && paged.error ? <><p role="alert" className="text-xs text-slate-500">{paged.error}</p><AdminButton variant="quiet" density="compact" type="button" onClick={paged.retry}>Thử lại</AdminButton></> : <><Circle className="h-8 w-8 text-slate-200"/><p className="mt-3 text-sm font-medium text-slate-600">Không có công việc trong nhóm này</p></>}
              </div>
            )}
            {data.pagination && items.length > 0 && <div ref={paged.sentinel} className="flex min-h-10 flex-wrap items-center justify-center gap-2 py-3 text-xs text-slate-500" aria-live="polite">
              {paged.loading ? <span role="status">{paged.refreshing ? "Đang cập nhật công việc…" : "Đang tải thêm công việc…"}</span> : paged.error ? <><span role="alert">{paged.error}</span><AdminButton variant="quiet" density="compact" type="button" onClick={paged.retry}>Thử lại</AdminButton></> : paged.hasMore ? <AdminButton variant="quiet" density="compact" type="button" onClick={paged.retry}>Tải thêm</AdminButton> : items.length > 0 ? <span>Đã hiển thị {items.length} công việc</span> : null}
            </div>}
          </div>
        </section>
      {openingDetail && <AdminPendingDetailDialog title={openingDetail.item.title} error={openingDetail.error} onRetry={() => void openTaskEdit(openingDetail.item)} onClose={() => { ++detailRequest.current; setOpeningDetail(null); }}/> }

      {editingItem && isPersonalEvent(editingItem.workType) && <PersonalEventDetail key={editingItem.id} item={editingItem} onClose={()=>setEditingItem(null)} onChanged={()=>router.refresh()}/>}
      {editingItem && !isPersonalEvent(editingItem.workType) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/25 backdrop-blur-[1px] sm:p-4"
          onMouseDown={() => {if (!pending && !completionMutation.hasPending && !checklistMutation.hasPending) setEditingItem(null);}}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="personal-task-detail-title"
            onMouseDown={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              if(editingItem.status==="CANCELLED" || editingItem.checklistOnly || editingItem.access === "VIEWER" || pending || completionMutation.hasPending || checklistMutation.hasPending)return;
              const nextTitle = editTitle.trim();
              if (!nextTitle) {
                setMessageIsError(true);
                setMessage("Vui lòng nhập nội dung công việc cần làm");
                return;
              }
              let editedSchedule;
              try {
                if (editScheduleError) throw new Error(editScheduleError);
                if (!editingItem.checklist.length && !editDueAt && (editStartTime || editEndTime)) throw new Error("Vui lòng chọn ngày bắt đầu");
                editedSchedule = editingItem.checklist.length ? {} : editDueAt ? personalItemScheduleInput(editDueAt, editStartTime, editEndTime, editEstimatedDays,isPersonalEvent(editWorkType)) : { dueAt: null, scheduledEndAt: null };
                setEditScheduleError(null);
              } catch (error) {
                setScheduleExpanded(true);
                setEditScheduleError(error instanceof Error ? error.message : "Thời gian không hợp lệ");
                return;
              }
              run(
                async () => {
                  const patch = personalWorkEditPatch(editingItem, {
                    title: nextTitle,
                    reminderMinutes: editReminder,
                    note: editNote,
                    domain: editDomain,
                    categoryKey: editCategoryKey,
                    workType: editWorkType,
                    tags: parsePersonalWorkTags(editTags),
                    ...(editingItem.checklist.length ? {} : editedSchedule),
                    estimatedDays: editEstimatedDays,
                    targets: editTargets,
                  });
                  const result = Object.keys(patch).length || editUpdateBody.trim()
                    ? await updatePersonalWorkAction({id:editingItem.id,...patch,updateBody:editUpdateBody})
                    : {ok:true as const,calendarSync:"NOT_LINKED" as const};
                  rememberCalendarSave(editingItem, result);
                  if (editingItem.access === "OWNER" && sharesChanged(editingItem.sharedWith,editShares))
                    await replacePersonalWorkSharesAction({
                      taskItemId: editingItem.id,
                      shares: editShares.map((share) => ({ userId: share.user.id, accessLevel: share.accessLevel })),
                    });
                  return result;
                },
                personalWorkSavedMessage,
                () => setEditingItem(null),
              );
            }}
            className={`${ADMIN_PANEL.businessScreen} ${detailStyles.dialog} h-[100dvh] w-full max-w-2xl overflow-y-auto overscroll-contain bg-white px-4 pb-5 sm:h-auto sm:max-h-[90vh] sm:rounded-2xl sm:px-5 sm:shadow-2xl`}
          >
            <div className={`${ADMIN_PANEL.businessHeader} ${detailStyles.header} sticky top-0 z-10 border-b border-slate-100 bg-white pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]`} data-stacked data-inset>
              <AdminButton variant="contextual" type="button" disabled={pending || completionMutation.hasPending || checklistMutation.hasPending} onClick={() => setEditingItem(null)} className="min-h-11 text-sm font-semibold text-violet-700">← Danh sách công việc</AdminButton>
              <div data-heading-body>
                <p className="font-mono text-xs text-slate-600">{personalWorkCode(editingItem.id, editingItem.personalWorkNumber, editingItem.workType)}</p>
                <div data-work-detail-title-row className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <h2 id="personal-task-detail-title" className="min-w-0 max-w-full text-lg font-bold leading-6 text-slate-950">
                  {!editingItem.checklistOnly && editingItem.access !== "VIEWER" && editingItem.status!=="CANCELLED" ? <AdminButton variant="quiet" type="button" title="Sửa tên công việc" aria-label="Sửa tên công việc" onClick={() => setEditingTitle(value => !value)} className="max-w-full !p-0 text-left !text-lg !font-bold !leading-6">{editTitle || editingItem.title}</AdminButton> : editingItem.title}
                </h2>
                  <span data-work-detail-category className="shrink-0"><Badge variant="status" tone="muted"><span className="block max-w-40 truncate" title={editingCategory?.label}>{editingCategory?.label}</span></Badge></span>
                </div>
                {editingTitle && <input autoFocus aria-label="Việc cần làm" value={editTitle} disabled={pending} onChange={event => setEditTitle(event.target.value)} onKeyDown={event => {if(event.key === "Enter"){event.preventDefault();setEditingTitle(false);}if(event.key === "Escape"){event.stopPropagation();setEditingTitle(false);}}} className="mt-2 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"/>}
                <div data-work-detail-meta className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <div data-work-detail-status className="flex flex-wrap items-center gap-1.5"><Badge variant="status" tone={editingItem.status === "CANCELLED" || editingItem.status === "DONE" ? "muted" : "info"}>{editingItem.status === "CANCELLED"?"Đã hủy":isContinuousWork(editingItem.workType)?"Đang duy trì":editingItem.status === "DONE" ? "Đã hoàn thành" : "Đang mở"}</Badge>{!editingItem.checklistOnly && <span className="text-xs text-slate-500">{editingItem.assignee?.name || editingItem.owner.name || editingItem.owner.email}</span>}</div>
                {editingItem.checklistOnly ? <p className="flex items-center gap-1.5 text-xs text-violet-700"><Share2 className="h-3.5 w-3.5 shrink-0"/>{editingItem.owner.name||editingItem.owner.email} chia sẻ đầu việc · {editingItem.status!=="CANCELLED"&&editingItem.checklist.some(e=>e.access === "EDITOR")?"Có thể cập nhật":"Chỉ xem"}</p> : calendarShareLabel(editingItem) && <p className="flex items-center gap-1.5 text-xs text-violet-700" aria-label={calendarShareLabel(editingItem) || undefined} title={calendarShareLabel(editingItem) || undefined}><Share2 className="h-3.5 w-3.5 shrink-0" /><span className={detailStyles.desktopOnly}>{calendarShareLabel(editingItem)}</span><span className={detailStyles.mobileOnly}>{editingItem.sharedWith.length || "Được chia sẻ"}</span></p>}
                {editingItem.access==="OWNER"&&<PersonalWorkShareViews mobileCompact compact shares={editingItem.sharedWith}/>}
                </div>
                {editingItem.detachedFrom&&!editingItem.checklistOnly&&<p className={`${detailStyles.desktopOnly} mt-2 text-xs text-slate-500`}>Tách từ đầu việc “{editingItem.detachedFrom.title}” · <a className="text-blue-700 hover:underline" href={`/admin/personal-work?item=${encodeURIComponent(editingItem.detachedFrom.parentId)}&entry=${encodeURIComponent(editingItem.detachedFrom.entryId)}`}>{editingItem.detachedFrom.number?`CV-${editingItem.detachedFrom.number}`:"Công việc gốc"} ↗</a></p>}
              </div>
            </div>
            {editingItem.detailsLoaded!==false&&editingItem.access!=="OWNER"&&<PersonalWorkViewedReceipt key={editingItem.id} workId={editingItem.id}/>}
            {editingItem.status==="CANCELLED"&&<div role="status" className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600"><b>Đã hủy · Chỉ xem</b>{editingItem.cancelledAt&&<span> · {new Date(editingItem.cancelledAt).toLocaleString("vi-VN")}</span>}{editingItem.cancelledBy&&<span> · {editingItem.cancelledBy.name||editingItem.cancelledBy.email}</span>}{editingItem.cancellationReason&&<p className="mt-1 whitespace-pre-wrap break-words">{editingItem.cancellationReason}</p>}</div>}
            {editingItem.mediaWork && !editingItem.checklistOnly && <div className="mt-3 flex flex-wrap gap-2">{editingItem.targets.filter(target=>target.type==="WATCH"&&target.href.includes("mode=media")).map(target=><AdminButton key={target.id} variant="quiet" density="compact" type="button" onClick={()=>setChecklistMedia({href:target.href,title:'Xử lý media · '+target.label})}>Xử lý Media · {target.label}</AdminButton>)}</div>}
            <fieldset disabled={editingItem.status==="CANCELLED"} className="contents">
            <div className="mt-5 space-y-4">
              {!!editingItem.mergeSources?.length&&!editingItem.checklistOnly&&<details className="text-xs text-slate-500"><AdminDisclosureSummary className="cursor-pointer">Gộp từ {editingItem.mergeSources.length} công việc</AdminDisclosureSummary><ul className="mt-2 space-y-1">{editingItem.mergeSources.map(source=><li key={source.id}>{source.title}</li>)}</ul><p className="mt-2">Lịch sử nguồn giữ nguyên bên dưới. Việc nguồn không được tính thêm vào báo cáo hoàn thành.</p></details>}
              {isContinuousWork(editingItem.workType)&&<p className="text-xs text-slate-500">Không có hạn chót hoặc xác nhận hoàn thành hằng ngày. Giữ một việc duy nhất và ghi nhận các cập nhật tại đây.</p>}
              {message && messageIsError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{message}</p>}
              {!editingItem.checklistOnly && editingItem.targets.filter(target=>target.type==="PURCHASE_REQUEST").map(target=><PurchaseRequestWorkPanel key={target.id} requestId={target.id} readonly={editingItem.access==="VIEWER"||editingItem.status==="CANCELLED"} onChanged={async()=>{const id=editingItem.id;const detail=await loadPersonalWorkDetailAction(id);if(detail&&activeEditingId.current===id)setEditingItem(detail);router.refresh();}}/>)}
              {isPersonalEvent(editingItem.workType)?<p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">Sự kiện · {personalEventLabel(editingItem.dueAt,editingItem.scheduledEndAt,new Date(),editingItem.estimatedDays)}. Không cần đánh dấu hoàn thành.</p>:<section className="space-y-3 pb-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-1">
                    <h3 className="min-w-0 text-sm font-semibold text-slate-900">Các đầu việc</h3>
                    {!editingItem.checklistLockedAt && editingItem.access !== "VIEWER" && editingItem.status !== "DONE" && editingItem.status !== "CANCELLED" && <AdminButton variant="quiet" iconOnly iconLevel={2} density="compact" type="button" aria-label={addingChecklist ? "Ẩn thêm đầu việc" : "Thêm đầu việc"} title="Thêm đầu việc" aria-expanded={addingChecklist} onClick={()=>setAddingChecklist(value=>!value)}><Plus className="h-4 w-4"/></AdminButton>}
                  </div>
                  {editingItem.checklist.length > 0 && <ProgressMetric appearance="quiet"
                    value={editingItem.progressPercent}
                    numerator={editingItem.checklist.filter((entry) => entry.isDone).length}
                    denominator={editingItem.checklist.length}
                    className="!w-28 shrink-0"
                    label={`Tiến độ ${editingItem.title}: ${editingItem.progressPercent}%`}
                  />}
                </div>
                {editingItem.checklist.length > 0 && (
                  <div className={`space-y-1 ${listStyles.checklistRows}`}>
                    {editingItem.checklist.map((entry) => (
                      <div key={entry.id} data-work-checklist-row={entry.id} className={listStyles.checklistRow}>
                        <AdminButton iconOnly variant="contextual" density="compact"
                          type="button"
                          disabled={Boolean(entry.detachedWork) || completionMutation.hasPending || (entry.access ? entry.access === "VIEWER" : editingItem.access === "VIEWER") || Boolean(editingItem.checklistLockedAt) || checklistMutation.isPending(`toggle:${entry.id}`) || checklistMutation.isPending(`delete:${entry.id}`)}
                          aria-busy={checklistMutation.isPending(`toggle:${entry.id}`)}
                          aria-pressed={entry.isDone}
                          aria-label={entry.isDone ? `Mở lại ${entry.title}` : `Hoàn thành ${entry.title}`}
                          onClick={async () => {
                            if(checklistConfirming.current)return;checklistConfirming.current=true;
                            let accepted=false;
                            try{accepted=await appDialog.confirm({title:entry.isDone?"Mở lại đầu việc?":"Hoàn thành đầu việc?",message:`${entry.isDone?"Mở lại":"Đánh dấu hoàn thành"} “${entry.title}”? Tiến độ công việc sẽ được tính lại.`,confirmText:entry.isDone?"Mở lại đầu việc":"Hoàn thành đầu việc",cancelText:"Bỏ qua",tone:entry.isDone?"default":"success"});}finally{checklistConfirming.current=false;}
                            if(!accepted)return;
                            const snapshot = editingItem;
                            void checklistMutation.run({
                              key: `toggle:${entry.id}`,
                              optimistic: () => {
                                setOptimisticChecklist(
                                  editingItem.checklist.map((item) =>
                                    item.id === entry.id ? { ...item, isDone: !item.isDone } : item,
                                  ),
                                );
                                return snapshot;
                              },
                              action: () => togglePersonalWorkChecklistItemAction({
                                taskItemId: editingItem.id,
                                checklistItemId: entry.id,
                                isDone: !entry.isDone,
                              }),
                              rollback: (previous) => setEditingItem(previous),
                              onSuccess: () => router.refresh(),
                            });
                          }}
                          className="group relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md after:absolute after:-inset-1.5 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${entry.isDone ? "border-emerald-600 bg-emerald-50 text-emerald-700" : "border-slate-300 bg-white text-transparent group-hover:border-blue-400"}`}>
                          {checklistMutation.isPending(`toggle:${entry.id}`) ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          </span>
                        </AdminButton>
                        {checklistMutation.phase(`toggle:${entry.id}`) === "success" && <span className="sr-only" role="status">{entry.isDone ? "Đã hoàn thành đầu việc" : "Đã mở lại đầu việc"}</span>}
                        <div data-checklist-content className={listStyles.checklistContent}>
                        <div className="min-w-0 flex-1">
                          <AdminButton type="button" variant="contextual" onClick={()=>setEditingChecklistTitleId(editingChecklistTitleId===entry.id?null:entry.id)} className={`block w-full text-left text-sm ${entry.isDone?"text-slate-400 line-through":"text-slate-700"}`}>{entry.title}</AdminButton>
                          <p className="text-xs text-slate-500">{entry.deadlineAt?`Hạn ${scheduleDate(entry.deadlineAt).split("-").reverse().join("/")} · ${scheduleTime(entry.deadlineAt)}`:"Chưa có lịch"}</p>
                          {entry.detachedWork&&<p className="mt-1 text-xs text-slate-500">{entry.detachedWork.canOpen?<a className="text-blue-700 hover:underline" href={`/admin/personal-work?item=${encodeURIComponent(entry.detachedWork.id)}`}>Theo dõi tại {entry.detachedWork.number?`CV-${entry.detachedWork.number}`:"công việc đã tách"} ↗</a>:"Đã tách thành công việc"}{entry.detachedWork.status==="CANCELLED"&&<span className="ml-1 text-amber-700">· Công việc đã hủy</span>}</p>}
                          <PersonalChecklistUpdates key={entry.id} taskItemId={editingItem.id} entry={entry} initiallyOpen={searchParams.get("entry")===entry.id}/>
                        </div>
                        </div>
                        {entry.object?.type === "WATCH" && <span data-checklist-thumbnail className={listStyles.checklistThumbnail}><WorkObjectThumbnail object={entry.object} size={36}/></span>}
                        <div className={listStyles.checklistSecondary}>
                          <div className={listStyles.checklistTools}>
                            <div data-checklist-meta data-shared={Boolean(entry.sharedWith?.length)} className={listStyles.checklistMeta}>
                          {!entry.sharedWith?.length ? <><AdminUserAvatar user={editingItem.owner} size="xs"/><span>{editingItem.owner.name || editingItem.owner.email}</span></> : <AdminUserAvatarStack users={entry.sharedWith.map(share=>share.user)} max={2} size="xs"/>}
                        </div>

                          </div>
                          <div data-checklist-actions className={listStyles.checklistActions}>
                        {(entry.mediaContext || entry.object || (!editingItem.checklistOnly && editingItem.access !== "VIEWER") || (!(entry.access ? entry.access === "VIEWER" : editingItem.access === "VIEWER") && !editingItem.checklistLockedAt)) && <PersonalChecklistShare
                          menuLabel={`Thêm thao tác cho ${entry.title}`} users={data.availableUsers} shares={entry.sharedWith ?? []} canShare={editingItem.access === "OWNER"} onSave={async shares=>{
                          await replacePersonalChecklistSharesAction({taskItemId:editingItem.id,checklistItemId:entry.id,shares:shares.map(s=>({userId:s.user.id,accessLevel:s.accessLevel}))});
                          setEditingItem(current=>current?{...current,checklist:current.checklist.map(e=>e.id===entry.id?{...e,sharedWith:shares}:e)}:current);
                          router.refresh();
                        }}
                          disabled={completionMutation.hasPending || checklistMutation.isPending(`delete:${entry.id}`) || checklistMutation.isPending(`toggle:${entry.id}`)}
                          menuActions={[
                            ...(entry.mediaContext ? [{key:"media",label:"Media",icon:<ExternalLink size={16}/>,onSelect:()=>setChecklistMedia({href:entry.mediaContext!.href,title:`Xử lý media · ${entry.title}`})}] : entry.object ? [{key:"record",label:"Liên kết",icon:<ExternalLink size={16}/>,onSelect:()=>router.push(entry.object!.href)}] : []),
                            ...(!entry.detachedWork&&!entry.isDone&&!entry.mediaContext&&!editingItem.mediaWork&&!editingItem.checklistOnly&&editingItem.access!=="VIEWER"&&!editingItem.checklistLockedAt&&editingItem.status!=="DONE"&&editingItem.status!=="CANCELLED"?[{key:"detach",label:"Tách việc",icon:<ExternalLink size={16}/>,onSelect:()=>setDetachingEntryId(entry.id)}]:[]),
                            ...(!entry.detachedWork&&editingItem.access !== "VIEWER" && !editingItem.checklistLockedAt && editingItem.status!=="DONE"&&editingItem.status!=="CANCELLED" ? [
                            {key:"delete",label:"Xóa",icon:<X size={16}/>,onSelect:async()=>{
                              if(checklistConfirming.current)return;checklistConfirming.current=true;
                              let accepted=false;try{accepted=await appDialog.confirm({title:"Xóa đầu việc?",message:`Xóa “${entry.title}”? Đầu việc sẽ bị bỏ khỏi danh sách và không thể hoàn tác. Lịch sử đã ghi vẫn được giữ.`,confirmText:"Xóa đầu việc",cancelText:"Giữ lại",tone:"danger"});}finally{checklistConfirming.current=false;}
                              if(!accepted)return;
                              const snapshot=editingItem;
                              void checklistMutation.run({
                                key:`delete:${entry.id}`,
                                optimistic:()=>{setOptimisticChecklist(editingItem.checklist.filter(item=>item.id!==entry.id));return snapshot;},
                                action:()=>deletePersonalWorkChecklistItemAction({taskItemId:editingItem.id,checklistItemId:entry.id}),
                                rollback:previous=>setEditingItem(previous),onSuccess:()=>router.refresh(),
                              });
                            }},
                            ] : []),
                          ]}/>}

                          </div>
                        </div>
                        {detachingEntryId===entry.id&&<DetachChecklistForm work={editingItem} entry={entry} categories={data.categories} onClose={()=>setDetachingEntryId(null)} onCreated={async()=>{setDetachingEntryId(null);const detail=await loadPersonalWorkDetailAction(editingItem.id);if(detail)setEditingItem(detail);router.refresh();}}/>}
                        {editingChecklistTitleId===entry.id&&<PersonalChecklistEditor key={entry.id} taskItemId={editingItem.id} entry={entry}
                          readOnly={(entry.access??editingItem.access)==="VIEWER"||Boolean(editingItem.checklistLockedAt)||editingItem.status==="DONE"||editingItem.status==="CANCELLED"}
                          onClose={()=>setEditingChecklistTitleId(null)} onSaved={async()=>{const detail=await loadPersonalWorkDetailAction(editingItem.id);if(detail)setEditingItem(detail);router.refresh();}}/>}
                      </div>
                    ))}
                  </div>
                )}
                {addingChecklist && !editingItem.checklistLockedAt && editingItem.access !== "VIEWER" && editingItem.status !== "DONE" && editingItem.status !== "CANCELLED" && (
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      aria-label="Tên đầu việc mới"
                      onKeyDown={event => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          event.stopPropagation();
                          if (!event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) addChecklistItem();
                        }
                        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setAddingChecklist(false); }
                      }}
                      value={newChecklistTitle}
                      maxLength={500}
                      onChange={(event) => setNewChecklistTitle(event.target.value)}
                      placeholder="Thêm đầu việc mới..."
                      className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    />
                    <AsyncActionButton variant="quiet"
                      type="button"
                      pending={checklistMutation.isPending("checklist:add")}
                      pendingLabel="Đang thêm..."
                      disabled={!newChecklistTitle.trim()}
                      onClick={addChecklistItem}
                      className="px-2 text-sm font-medium text-slate-600 disabled:opacity-50"
                    >
                      Thêm
                    </AsyncActionButton>
                  </div>
                )}
                {editingItem.checklistLockedAt ? (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                    Đã xác nhận hoàn thành. Danh sách đầu việc đã được khóa.
                  </p>
                ) : !isContinuousWork(editingItem.workType) && editingItem.checklist.length > 0 && editingItem.checklist.every((item) => item.isDone) && editingItem.access !== "VIEWER" ? (
                  <AsyncActionButton variant="primary"
                    type="button"
                    pending={completionMutation.isPending(`complete:${editingItem.id}`)}
                    pendingLabel="Đang hoàn thành..."
                    disabled={checklistMutation.hasPending || pending}
                    onClick={() => void completeWork(editingItem, true)}
                    className="w-full"
                  >
                    Xác nhận hoàn thành công việc
                  </AsyncActionButton>
                ) : null}
              </section>}
              {!editingItem.checklistOnly && <>
              {editingItem.checklist.length===0&&<div className="space-y-1.5">
                  <label htmlFor="personal-work-update" className="text-xs font-semibold text-slate-600">Nội dung cập nhật</label>
                <textarea
                  id="personal-work-update"
                  value={editUpdateBody}
                  disabled={editingItem.access === "VIEWER"}
                  onChange={(event) => setEditUpdateBody(event.target.value)}
                  rows={2}
                  placeholder="Ghi lại kết quả, vấn đề hoặc bước tiếp theo..."
                  className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
                <span className="block text-[11px] text-slate-400">Mỗi lần lưu sẽ tạo một mốc mới trong lịch sử cập nhật, không tự đánh dấu hoàn thành.</span>
              </div>}
              {editingItem.checklist.length>0&&!isContinuousWork(editWorkType)&&<p className="text-xs text-slate-500">Lịch tổng hợp · {editingItem.dueAt?`${checklistMomentLabel(editingItem.dueAt)} → ${checklistMomentLabel(editingItem.scheduledEndAt||editingItem.dueAt)}`:"Chưa có lịch"} · Theo lịch của các đầu việc ({editingItem.checklist.filter(e=>!e.deadlineAt).length} chưa có lịch)</p>}
              {editingItem.checklist.length===0&&!isContinuousWork(editWorkType)&&<details open={scheduleExpanded} onToggle={event => setScheduleExpanded(event.currentTarget.open)} data-work-disclosure="schedule" className="pt-2">
                <AdminDisclosureSummary className="cursor-pointer text-xs font-medium text-slate-600">Lịch · {editDueAt ? `${editDueAt.split("-").reverse().join("/")}${editStartTime ? ` · ${editStartTime}` : " · Cả ngày"}` : "Chưa có lịch"}</AdminDisclosureSummary>
                <div className="mt-3 space-y-3">
                <PersonalWorkScheduleFields date={editDueAt} days={editEstimatedDays} start={editStartTime} end={editEndTime} disabled={editingItem.access === "VIEWER"} onValidityChange={setEditScheduleError} onChange={(date,days,start,end)=>{setEditDueAt(date);setEditEstimatedDays(days);setEditStartTime(start);setEditEndTime(end);}}/>
              <label className="flex items-center gap-2 text-xs text-slate-600">Nhắc lịch
                <select aria-label="Nhắc lịch" disabled={editingItem.access === "VIEWER"} value={editReminder === null ? "off" : editReminder} onChange={e=>setEditReminder(e.target.value==="off"?null:Number(e.target.value))} className="h-9 rounded-lg border border-slate-200 px-2">
                  <option value="off">Không nhắc</option><option value="0">Đúng giờ</option>{[10,15,30,60].map(m=><option key={m} value={m}>Trước {m} phút</option>)}
                </select>
              </label>
              {editScheduleError && <p role="alert" className="text-xs text-rose-600">{editScheduleError}</p>}
              {editingItem.calendar.htmlLink && <a href={editingItem.calendar.htmlLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline">Mở trong Google <ExternalLink className="h-3.5 w-3.5" /></a>}
              {data.calendar.connected && !editingItem.calendar.synced && editingItem.access !== "VIEWER" && <AsyncActionButton variant="quiet" density="compact" type="button" pending={calendarSyncMutation.isPending(`calendar-sync:${editingItem.id}`)} pendingLabel="Đang đồng bộ…" onClick={() => syncCreatedCalendarTask(editingItem)} className="rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Đồng bộ Google Calendar</AsyncActionButton>}
                </div>
              </details>}
              <details key={editingItem.id} data-work-disclosure="settings" className="pt-2">
                <AdminDisclosureSummary className="cursor-pointer text-xs font-medium text-slate-600">Thông tin khác · {editCategories.find(category => category.key === editCategoryKey)?.label}</AdminDisclosureSummary>
                <div className="mt-3 space-y-3">
                {editingItem.detachedFrom&&!editingItem.checklistOnly&&<p className={`${detailStyles.mobileOnly} text-xs text-slate-500`}>Tách từ “{editingItem.detachedFrom.title}” · <a className="text-blue-700 hover:underline" href={`/admin/personal-work?item=${encodeURIComponent(editingItem.detachedFrom.parentId)}&entry=${encodeURIComponent(editingItem.detachedFrom.entryId)}`}>{editingItem.detachedFrom.number?`CV-${editingItem.detachedFrom.number}`:"Công việc gốc"} ↗</a></p>}
                <AdminFormFields>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600">Nhóm công việc</span>
                  <select
                    aria-label="Nhóm công việc"
                    value={editCategories.find(category=>category.key===editCategoryKey)?.parentKey || editCategoryKey}
                    disabled={editingItem.access === "VIEWER"}
                    onChange={(event) => {
                      setEditCategoryKey(event.target.value);
                      const nextDomain = editCategories.find(c => c.key === event.target.value)?.domain || "GENERAL";
                      setEditDomain(nextDomain);
                      setEditWorkType(previous=>isContinuousWork(previous)?"CONTINUOUS":isPersonalEvent(previous)?"EVENT":PERSONAL_WORK_TYPES[nextDomain][0].key);
                      setEditTargetType(domainTargets[nextDomain][0]?.type || "");
                      setEditTargetQuery("");
                      setEditTargetResults([]);
                      setEditTargets([]);
                    }}
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    {editCategories.filter(item=>!item.parentKey).map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                {!isContinuousWork(editWorkType)&&!isPersonalEvent(editWorkType)&&<PersonalWorkKindSelect categories={editCategories} categoryKey={editingItem.mediaWork && editCategoryKey==="WATCHSHOP" ? "WATCHSHOP_MEDIA" : editingItem.targets.some(target=>target.type==="PURCHASE_REQUEST") && editCategoryKey==="WATCHSHOP" ? "WATCHSHOP_ORDER" : editCategoryKey} onChange={key=>setEditCategoryKey(key)} disabled={editingItem.access==="VIEWER"||Boolean(editingItem.mediaWork)||editingItem.targets.some(target=>target.type==="PURCHASE_REQUEST")}/>}
              {!isContinuousWork(editWorkType)&&!isPersonalEvent(editWorkType) && editCategories.find(category => category.key === editCategoryKey)?.isDefault && PERSONAL_WORK_TYPES[editDomain].length > 1 && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600">Loại công việc</span>
                  <select aria-label="Loại công việc" value={editWorkType} disabled={editingItem.access === "VIEWER"} onChange={event => setEditWorkType(event.target.value)} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                    {PERSONAL_WORK_TYPES[editDomain].map(type => <option key={type.key} value={type.key}>{type.label}</option>)}
                  </select>
                </label>
              )}
                </AdminFormFields>
              <PersonalWorkTagsField value={editTags} onChange={setEditTags} disabled={editingItem.access === "VIEWER"} />
              {domainTargets[editDomain].length > 0 && (
                <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-600">Liên kết nghiệp vụ</span>
                    <span className="text-[11px] text-slate-400">Có thể chọn nhiều đối tượng</span>
                  </div>
                  {editTargets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {editTargets.map((target) => (
                        <AdminButton variant="quiet" density="compact"
                          type="button"
                          key={`${target.type}:${target.id}`}
                          disabled={editingItem.access === "VIEWER"}
                          onClick={() =>
                            setEditTargets((current) =>
                              current.filter((item) => item.type !== target.type || item.id !== target.id),
                            )
                          }
                          className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-default disabled:hover:bg-blue-50 disabled:hover:text-blue-700"
                        >
                          {target.label}{editingItem.access !== "VIEWER" ? " ×" : ""}
                        </AdminButton>
                      ))}
                    </div>
                  )}
                  {editingItem.access !== "VIEWER" && (
                    <div className="grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
                      <select
                        value={editTargetType}
                        onChange={(event) => {
                          setEditTargetType(event.target.value as PersonalWorkTargetType);
                          setEditTargetQuery("");
                          setEditTargetResults([]);
                        }}
                        className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                      >
                        {domainTargets[editDomain].map((item) => (
                          <option key={item.type} value={item.type}>{item.label}</option>
                        ))}
                      </select>
                      <div className="relative">
                        <input
                          value={editTargetQuery}
                          onChange={(event) => setEditTargetQuery(event.target.value)}
                          placeholder="Tên, SKU hoặc mã tham chiếu..."
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                        />
                        {editTargetResults.length > 0 && (
                          <div className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                            {editTargetResults.map((target) => (
                              <AdminButton variant="contextual"
                                type="button"
                                key={`${target.type}:${target.id}`}
                                onClick={() => {
                                  setEditTargets((current) =>
                                    current.some((item) => item.type === target.type && item.id === target.id)
                                      ? current
                                      : [...current, target],
                                  );
                                  setEditTargetQuery("");
                                  setEditTargetResults([]);
                                }}
                                className="block w-full rounded-md px-3 py-2 text-left hover:bg-slate-50"
                              >
                                <span className="block text-sm font-medium text-slate-900">{target.label}</span>
                                {target.secondary && <span className="block text-xs text-slate-500">{target.secondary}</span>}
                              </AdminButton>
                            ))}
                          </div>
                        )}
                      </div>
                      <AdminButton variant="quiet" density="compact"
                        type="button"
                        disabled={pending || !editTargetType}
                        onClick={searchEditTargets}
                        className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        Tìm
                      </AdminButton>
                    </div>
                  )}
                </div>
              )}
                {editingItem.access === "OWNER" && <PersonalWorkShareEditor compact users={data.availableUsers} shares={editShares} onChange={setEditShares} />}



                </div>
              </details>
              </>}
            </div>
            </fieldset>
            <WorkAttachments key={"attachments:"+editingItem.id} workId={editingItem.id} separated={false} />
            {editingItem.activities.length > 0 && (
              <details open={historyExpanded} onToggle={event => setHistoryExpanded(event.currentTarget.open)} aria-label="Lịch sử cập nhật" className={`${detailStyles.history} mt-6 pt-0`}>
                <AdminDisclosureSummary className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Lịch sử cập nhật
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {editingItem.activities.length} mốc
                  </span>
                </AdminDisclosureSummary>
                <div role="region" aria-label="Các cập nhật công việc" tabIndex={0} className={`${detailStyles.historyList} max-h-[min(50dvh,24rem)] space-y-2 overflow-y-auto overscroll-contain pr-1`}>
                  {editingItem.activities
                    .map((activity) => (
                      <PersonalWorkActivityCard key={activity.id} workId={editingItem.id} activityId={activity.id} className="rounded-lg bg-slate-50 px-3 py-2" metadata={
                        <p className="text-[11px] text-slate-400">
                          {activity.actor?.name || activity.actor?.email || "Hệ thống"}
                          {" · "}
                          {new Intl.DateTimeFormat("vi-VN", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(activity.occurredAt))}
                        </p>
                      }>
                        <p className="text-xs font-semibold text-slate-700">{activity.title}</p>
                        {activity.body && <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-slate-700">{activity.body}</p>}

                      </PersonalWorkActivityCard>
                    ))}
                </div>
              </details>
            )}
            {editingItem.access === "VIEWER" && !editingItem.checklistOnly && (
              <p className="mt-4 rounded-lg bg-violet-50 px-3 py-2 text-xs font-medium text-violet-700">
                Bạn đang xem công việc được chia sẻ ở chế độ chỉ xem.
              </p>
            )}
            <div className={`${detailStyles.footer} sticky bottom-0 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white py-3`}>
              <div data-work-footer-actions className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
                <PersonalWorkLifecycleActions iconOnly mobileCompact key={editingItem.id} item={editingItem} disabled={pending||completionMutation.hasPending||checklistMutation.hasPending} onSaved={text=>{setMessageIsError(false);setMessage(text);setEditingItem(null);setView(editingItem.status==="CANCELLED"?"ALL":"CANCELLED");}}/>
                {!editingItem.checklistOnly && editingItem.status !== "CANCELLED" && !isContinuousWork(editingItem.workType) && !isPersonalEvent(editingItem.workType) && (editingItem.progressMode !== "CHECKLIST" || editingItem.status === "DONE") && editingItem.access !== "VIEWER" && <AsyncActionButton variant={editingItem.status === "DONE" ? "quiet" : "primary"} density="compact" type="button" pending={completionMutation.isPending(`complete:${editingItem.id}`)} pendingLabel="Đang lưu…" disabled={pending} onClick={() => completeWork(editingItem)}><Check className="h-4 w-4"/>{editingItem.status === "DONE" ? "Mở lại" : "Hoàn thành"}</AsyncActionButton>}
                <AdminButton variant="quiet" density="compact" iconOnly iconLevel={2} aria-label="Đóng" title="Đóng"
                  type="button"
                  disabled={pending || completionMutation.hasPending || checklistMutation.hasPending}
                  onClick={() => setEditingItem(null)}
                >
                  <X className="h-4 w-4"/>
                </AdminButton>
                {!editingItem.checklistOnly && editingItem.status!=="CANCELLED" && <AdminButton variant="primary"
                  type="submit"
                  disabled={pending || completionMutation.hasPending || checklistMutation.hasPending || editingItem.access === "VIEWER"}
                  className={`${!editHasChanges || editingItem.access === "VIEWER" ? detailStyles.mobileHidden : ""} rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50`}
                >
                  {pending ? "Đang lưu..." : "Lưu thay đổi"}
                </AdminButton>}
              </div>
            </div>
          </form>
        </div>
      )}

      {checklistMedia&&<AdminEmbeddedWorkspaceDialog href={checklistMedia.href} title={checklistMedia.title} onClose={changed=>{setChecklistMedia(null);if(changed)router.refresh();}}/>}
      

      

      
    </PersonalWorkWorkspace>
  );
}
