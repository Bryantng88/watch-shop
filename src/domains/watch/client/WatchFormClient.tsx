"use client";
import { watchProfileIssues, watchProfileCompletionMessage } from "../shared/watch-profile-requirements";
import { WatchMediaPartActions } from "../ui/edit/WatchMediaPartActions";
import { buildWatchTitleFromForm, buildWatchSkuSuggestionFromForm, shouldRegenerateWatchSku } from "../shared/watch-title-sku.helpers";
import { Camera, RotateCcw, MoreHorizontal, WandSparkles, ClipboardPlus } from "lucide-react";
import { AdminRowActionMenu } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { currentMediaEditor, registerMediaEditor, type MediaDraft, type MediaEditor } from "@/domains/ai-assistant/media-editor";
import { mediaWorkspacePartValues, confirmMediaParts, effectiveMediaParts, invalidateChangedMediaParts, mergeLoadedMediaPool, mediaPartSaveSnapshot, mergeWatchSaveReceipt } from "../shared/media-work-state";
import BenContentPreview from "../ui/edit/BenContentPreview";
import { suggestWatchSpecWithOpenAIAction } from "./form/watch-ai-spec.actions";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminViewTabs } from "@/domains/shared/ui/admin-design-contract";

import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import {
  useAppProgress,
  type AppProgressStep,
} from "@/domains/shared/feedback/AppProgressProvider";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";
import AfterSaveDialog from "@/domains/shared/ui/navigation/AfterSaveDialog";
import { applyQueueItemManualTransitionAction } from "@/domains/task/actions/task.actions";
import { notifyParentOfWorkspaceRefresh, notifyParentOfWorkspaceTransition } from "@/domains/shared/ui/transitions/workspace-transition-outcome";

import { submitWatchForm } from "./form/watch-form.actions";
import {
  loadWatchMediaPoolAction,
  loadWatchMediaWorkStateAction,
  markWatchMediaAssetAttachedFromWatchAction,
  saveWatchMediaWorkDraftFromWatchAction,
  withdrawWatchFromMediaAction,
} from "./media-work/watch-media-work.actions";
import {
  waitForWatchMediaDelivery,
  type WatchMediaDeliveryCommandResult,
} from "./media-work/watch-media-delivery.client";
import { mapWatchDetailToFormValues } from "./form/watch-form.mapper";
import type { WatchFormValues } from "./form/watch-form.types";

import WatchMediaDailyWorkButton from "../ui/edit/WatchMediaDailyWorkButton";
import WatchEditHeader from "../ui/edit/WatchEditHeader";
import { useMediaStorefrontApproval } from "../ui/edit/useMediaStorefrontApproval";
import {StorefrontPriceControl} from "../ui/edit/StorefrontPriceControl";
import WatchBasicSection from "../ui/edit/WatchBasicSection";
import WatchSpecModal from "../ui/edit/WatchSpecModal";
import WatchContentSection from "../ui/edit/WatchContentSection";
import WatchImageSection from "../ui/edit/WatchImageSection";
import WatchMediaSidebar from "../ui/edit/WatchMediaSidebar";
import WatchStateSection from "../ui/edit/WatchStateSection";

type SimpleOption = {
  id: string;
  name: string;
  slug?: string | null;
  platform?: string | null;
};

type Props = {
  detail: {
    taskSummary?: {
      watchImage?: number | null;
    } | null;
    [key: string]: unknown;
  };
  brands?: SimpleOption[];
  vendors?: SimpleOption[];
  categories?: SimpleOption[];

  canViewCost?: boolean;
  canEditPrice?: boolean;
  canReviewContent?: boolean;
  initialMediaWorkDone?: Record<MediaWorkPart, boolean> | null;
  initialMediaWorkspaceContext?: {
    bindingId: string;
    workTypeKey: string | null;
    workflowState: string | null;
  } | null;
  postTargets?: Array<{
    id: string;
    name: string;
    platform?: string | null;
  }>;
};

type ReviewStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

type ReviewStatusChange = {
  status: ReviewStatus;
  reviewNote?: string | null;
};

type AfterSaveMode =
  | "normal"
  | "submitContent"
  | "submitImage"
  | "submitBoth"
  | "continueContent";

type MediaWorkPart = "profile" | "content" | "image" | "cover";

const MEDIA_WORK_PARTS: Array<{ key: MediaWorkPart; label: string }> = [
  { key: "profile", label: "Thông tin/spec" },
  { key: "content", label: "Content" },
  { key: "image", label: "Hình ảnh" },
  { key: "cover", label: "Cover storefront" },
];

function stableStringify(value: unknown) {
  return JSON.stringify(value, (_key, v) => {
    if (Array.isArray(v)) return v;

    if (v && typeof v === "object") {
      return Object.keys(v as Record<string, unknown>)
        .sort()
        .reduce((acc: Record<string, unknown>, key) => {
          acc[key] = (v as Record<string, unknown>)[key];
          return acc;
        }, {});
    }

    return v ?? null;
  });
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function hasMediaWorkContent(values: WatchFormValues) {
  const content = values.content;
  return Boolean(
    content.titleOverride.trim() ||
      content.hookText.trim() ||
      content.body.trim() ||
      content.hashTags.trim() ||
      (content.bulletSpecs ?? []).some((item) => item.trim()),
  );
}

function missingRequiredMediaWorkPartLabels(doneState: Record<MediaWorkPart, boolean>) {
  return MEDIA_WORK_PARTS.filter(
    (part) => part.key !== "cover" && !doneState[part.key],
  ).map((part) => part.label);
}


function setStepStatus(
  steps: AppProgressStep[],
  id: string,
  status: AppProgressStep["status"],
  detail?: string,
) {
  return steps.map((step) =>
    step.id === id
      ? {
          ...step,
          status,
          detail: detail ?? step.detail,
        }
      : step,
  );
}

function recordValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function resultItems(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => recordValue(item))
    .filter((item) => Object.keys(item).length > 0);
}

function firstText(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? "").trim())
      .filter(Boolean)
      .join(", ");
  }

  return String(value ?? "").trim();
}

function mediaApproveNotificationStep(
  mediaProcessingResult: unknown,
): Pick<AppProgressStep, "status" | "detail"> {
  const event = recordValue(recordValue(mediaProcessingResult).event);
  const consumers = recordValue(event.consumers);
  const notification = recordValue(consumers.notification);
  const status = String(notification.status ?? "");
  const reason = String(notification.reason ?? "");
  const error = String(notification.error ?? "");

  if (!Object.keys(notification).length) {
    return {
      status: "skipped",
      detail: "Khong co ket qua notification tu event dispatch.",
    };
  }

  const items = resultItems(notification.result);
  const sentItem = items.find(
    (item) => item.ok === true && item.skipped !== true && item.dispatchId,
  );
  const skippedItem = items.find((item) => item.skipped === true);
  const failedItem = items.find((item) => item.ok === false || item.error);

  if (sentItem) {
    return {
      status: "done",
      detail: "Notification da duoc dispatch.",
    };
  }

  if (failedItem) {
    return {
      status: "error",
      detail: firstText(failedItem.error) || "Notification dispatch failed.",
    };
  }

  if (skippedItem) {
    const skippedReason = firstText(skippedItem.reason);
    const missingKeys = firstText(skippedItem.missingKeys);

    return {
      status: "skipped",
      detail: missingKeys
        ? `Notification skipped: ${skippedReason || "MISSING_TEMPLATE_VALUES"} (${missingKeys})`
        : skippedReason
          ? `Notification skipped: ${skippedReason}`
          : "Notification skipped.",
    };
  }

  if (status === "skipped" || notification.skipped === true) {
    return {
      status: "skipped",
      detail: reason
        ? `Notification skipped: ${reason}`
        : "Notification skipped.",
    };
  }

  if (status === "success" || notification.ok === true) {
    return {
      status: "skipped",
      detail: "Notification consumer thanh cong nhung khong tao dispatch.",
    };
  }

  return {
    status: "error",
    detail: error || "Notification dispatch failed.",
  };
}

function mediaApproveConsumerResult(
  mediaProcessingResult: unknown,
  consumerKey: string,
) {
  const event = recordValue(recordValue(mediaProcessingResult).event);
  const consumers = recordValue(event.consumers);
  return recordValue(consumers[consumerKey]);
}

function mediaApproveEventDeferred(mediaProcessingResult: unknown) {
  const event = recordValue(recordValue(mediaProcessingResult).event);
  return event.deferred === true;
}

function useUnsavedChangesGuard({
  enabled,
  message,
  onConfirmLeave,
  onNavigate,
}: {
  enabled: boolean;
  message: string;
  onConfirmLeave: () => Promise<boolean>;
  onNavigate: (href: string) => void;
}) {
  useEffect(() => {
    if (!enabled) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = message;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [enabled, message]);

  useEffect(() => {
    if (!enabled) return;

    const handleDocumentClick = async (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;

      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const nextUrl = new URL(anchor.href, window.location.href);
      const currentUrl = new URL(window.location.href);

      if (nextUrl.href === currentUrl.href) return;
      if (nextUrl.origin !== currentUrl.origin) return;

      event.preventDefault();
      event.stopPropagation();

      const ok = await onConfirmLeave();

      if (ok) {
        onNavigate(`${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      }
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () =>
      document.removeEventListener("click", handleDocumentClick, true);
  }, [enabled, onConfirmLeave, onNavigate]);
}

export default function WatchFormClient({
  detail,
  brands = [],
  categories = [],
  postTargets = [],
  canViewCost = false,
  canEditPrice = false,
  canReviewContent = false,
  initialMediaWorkDone = null,
  initialMediaWorkspaceContext = null,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dialog = useAppDialog();
  const progress = useAppProgress();
  const notify = useNotify();

  const initialValues = useMemo(
    () => mapWatchDetailToFormValues(detail),
    [detail],
  );

  const [values, setValues] = useState<WatchFormValues>(initialValues);
  const [storefrontPublished, setStorefrontPublished] = useState(Boolean(detail?.publishedAt));
  useEffect(() => setStorefrontPublished(Boolean(detail?.publishedAt)), [detail?.productId, detail?.publishedAt]);
  const storefrontApproval = useMediaStorefrontApproval((productId, published) => {
    if (productId === values.productId) setStorefrontPublished(published);
  });
  const mediaApprovalInFlight = useRef(false);
  const [storefrontShowPrice,setStorefrontShowPrice]=useState(detail?.priceVisibility!=="HIDE");
  useEffect(()=>setStorefrontShowPrice(detail?.priceVisibility!=="HIDE"),[detail?.productId,detail?.priceVisibility]);
  const [savedValues, setSavedValues] =
    useState<WatchFormValues>(initialValues);

  const valuesRef = useRef<WatchFormValues>(initialValues);

  const [pending, startTransition] = useTransition();
  const [mediaError] = useState<string | null>(null);
  const [specModalOpen, setSpecModalOpen] = useState(false);
  const [brandOptions, setBrandOptions] = useState<SimpleOption[]>(brands);
  const [mediaSubmitPending, setMediaSubmitPending] = useState(false);
  const [reshootNoteOpen, setReshootNoteOpen] = useState(false);
  const [reshootNote, setReshootNote] = useState("");
  const [storedMediaWorkDone, setMediaWorkDone] = useState<Record<MediaWorkPart, boolean>>({
    profile: Boolean(initialMediaWorkDone?.profile), content: Boolean(initialMediaWorkDone?.content),
    image: Boolean(initialMediaWorkDone?.image), cover: Boolean(initialMediaWorkDone?.cover),
  });
  const [completionValues, setCompletionValues] = useState<WatchFormValues>(initialValues);
  const mediaSaveInFlight = useRef(false);
  const [mediaStatusUnknown, setMediaStatusUnknown] = useState(false);
  const [mediaPoolReady, setMediaPoolReady] = useState(false);
  const initialPool = useRef(initialValues.media.poolImages).current;
  const mediaSaveVersion = useRef(0);
  const [coverDraftPending, setCoverDraftPending] = useState(false);
  const [profileValidationAttempted, setProfileValidationAttempted] = useState(false);
  const requiredProfileIssues = watchProfileIssues(values);
  const effectiveDone = effectiveMediaParts(storedMediaWorkDone, values, completionValues);
  const mediaWorkDone = {...effectiveDone, profile: effectiveDone.profile && !Object.keys(requiredProfileIssues).length, cover: effectiveDone.cover && !coverDraftPending};
  const mediaDirty = Object.fromEntries((["profile", "content", "image", "cover"] as const).map(part => [part, mediaPartSaveSnapshot(values, part) !== mediaPartSaveSnapshot(savedValues, part) || (part === "cover" && coverDraftPending)])) as Record<MediaWorkPart, boolean>;
  const mediaSession = useMemo(() => ({productId: values.productId}), [values.productId]);
  const [mediaDraft, setMediaDraft] = useState<{productId: string; draft: MediaDraft}>();
  const [activeMediaSection, setActiveMediaSection] = useState<
    "basic" | "content" | "image" | "cover"
  >("basic");
  const [mediaImagesVisited, setMediaImagesVisited] = useState(false);
  useEffect(() => {
    if (activeMediaSection === "image" || activeMediaSection === "cover") setMediaImagesVisited(true);
  }, [activeMediaSection]);

  const [afterSaveOpen, setAfterSaveOpen] = useState(false);
  const [afterSaveMode, setAfterSaveMode] = useState<AfterSaveMode>("normal");

  const basicRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLDivElement | null>(null);

  const focus = searchParams.get("focus");
  const mediaEntryPoint = searchParams.get("entryPoint") === "WATCH_LIST_QUICK"
    ? "WATCH_LIST_QUICK" as const
    : null;
  const fromMediaWorkspace = searchParams.get("from") === "media-workspace";
  const fromPhotoshootWorkspace =
    searchParams.get("from") === "photoshoot-workspace";
  const embedded = searchParams.get("embedded") === "1";
  const viewMode = searchParams.get("mode") || "full";
  const isMediaMode = viewMode === "media";

  useEffect(() => {
    if (!isMediaMode) return;
    if (focus === "cover") {
      setActiveMediaSection("cover");
    } else if (focus === "content") {
      setActiveMediaSection("content");
    } else if (focus === "image" || focus === "gallery") {
      setActiveMediaSection("image");
    }
  }, [focus, isMediaMode]);
  useEffect(() => {
    if (!isMediaMode || !values.productId) return;
    const editor: MediaEditor = {
      productId: values.productId,
      session: mediaSession,
      title: values.basic.title,
      sku: values.header.sku,
      section: {basic: "Thông tin chính", content: "Content", image: "Hình ảnh", cover: "Cover storefront"}[activeMediaSection],
      async inspect() {
        const snapshot = valuesRef.current;
        if (snapshot.productId !== editor.productId) throw new Error("Sản phẩm đang mở đã thay đổi.");
        const key = snapshot.media.inlineImage?.key;
        if (!key) throw new Error("Form của chiếc này chưa có ảnh inline.");
        const result = await suggestWatchSpecWithOpenAIAction({
          current: {basic: snapshot.basic, spec: snapshot.spec},
          brandName: snapshot.basic.brandName ?? "",
          availableBrandNames: [],
          imageKeys: [key],
          inspectInline: true,
        });
        if (!result.observation) throw new Error("Ben chưa đọc được chi tiết trong ảnh inline.");
        return result.observation;
      },
      showDraft(draft) {
        setMediaDraft(draft ? {productId: editor.productId,draft} : undefined);
        if (draft) setActiveMediaSection("content");
      },
      async draft(insight) {
        const snapshot = valuesRef.current;
        if (snapshot.productId !== editor.productId) throw new Error("Sản phẩm đang mở đã thay đổi.");
        const imageKeys = [
          snapshot.media.inlineImage?.key,
          ...snapshot.media.galleryImages.map(image => image.key),
          ...snapshot.media.poolImages.map(image => image.key),
        ].filter((key): key is string => Boolean(key));
        const suggestion = await suggestWatchSpecWithOpenAIAction({
          current: {basic: snapshot.basic, spec: snapshot.spec},
          brandName: snapshot.basic.brandName ?? "",
          availableBrandNames: brandOptions.map(brand => brand.name),
          imageKeys,
          draftContent: true,
          editorialInsight: insight,
        });
        const content = suggestion.contentDraft;
        if (!content) throw new Error("Ben chưa tạo được bản nháp nội dung.");
        let applied = false;
        return {
          title: content.contentTitle,
          body: content.contentBody,
          notes: suggestion.confidenceNotes.slice(0, 2),
          sources: suggestion.researchSources.filter(source => source.url.startsWith("https://")),
          apply() {
            if (applied || valuesRef.current !== snapshot || currentMediaEditor(window.parent)?.session !== editor.session) return false;
            applied = true;
            setValues(current => current === snapshot ? {
              ...current,
              content: {...current.content, titleOverride: content.contentTitle, body: content.contentBody},
            } : current);
            setActiveMediaSection("content");
            return true;
          },
        };
      },
    };
    return registerMediaEditor(editor);
  }, [isMediaMode, values.productId, values.basic.title, values.header.sku, activeMediaSection, brandOptions, mediaSession]);

  const returnTo =
    searchParams.get("returnTo") ||
    (isMediaMode
      ? `/admin/watches/${initialValues.productId}`
      : "/admin/watches");
  const workspaceBindingId =
    initialMediaWorkspaceContext?.bindingId ||
    searchParams.get("workspaceBindingId") ||
    "";
  const initialWorkspaceState =
    initialMediaWorkspaceContext?.workflowState ||
    (!isMediaMode ? searchParams.get("workspaceState") : "") ||
    "";
  const [workspaceState, setWorkspaceState] = useState(initialWorkspaceState);
  const isMediaProgressContext =
    fromMediaWorkspace ||
    initialMediaWorkspaceContext?.workTypeKey === "media-processing";
  const isMediaWorkspaceDone = workspaceState === "DONE";
  const isMediaWorkspaceReturned = workspaceState === "RETURNED";
  const canApproveMediaWorkspace =
    isMediaProgressContext &&
    mediaPoolReady && !mediaStatusUnknown &&
    Boolean(workspaceBindingId) &&
    canReviewContent &&
    (workspaceState === "NEW" || workspaceState === "REVIEW");
  const canReturnMediaWorkspace =
    canApproveMediaWorkspace && workspaceState === "REVIEW";
  const inlineImage = values.media.inlineImage;
  const isDirty = coverDraftPending || (isMediaMode ? Object.values(mediaDirty).some(Boolean) : stableStringify(values) !== stableStringify(savedValues));
  const setFormValues = (
    updater: (prev: WatchFormValues) => WatchFormValues,
  ) => {
    setValues((prev) => {
      const next = updater(prev);
      valuesRef.current = next;
      return next;
    });
  };

  const applyLoadedMediaPool = useCallback((poolImages: WatchFormValues["media"]["poolImages"]) => {
    const applyPool = (current: WatchFormValues): WatchFormValues => ({...current, media:{...current.media,poolImages}});
    setValues(current => {const next = mergeLoadedMediaPool(current,initialPool,poolImages);valuesRef.current=next;return next;});
    setSavedValues(applyPool);
    setCompletionValues(applyPool);
    setMediaPoolReady(true);
  }, [initialPool]);

  useEffect(() => {
    if (!isMediaMode && !isMediaProgressContext) return;
    let cancelled = false;
    const saveVersion = mediaSaveVersion.current;
    void loadWatchMediaPoolAction({ productId: initialValues.productId })
      .then(poolImages => {
        if (!cancelled && saveVersion === mediaSaveVersion.current) applyLoadedMediaPool(poolImages);
      })
      .catch(() => {
        if (!cancelled) setMediaStatusUnknown(true);
      });
    return () => { cancelled = true; };
  }, [initialValues.productId, isMediaMode, isMediaProgressContext, applyLoadedMediaPool]);

  const saveMediaWorkspacePart = async (part: MediaWorkPart, complete: boolean) => {
    if ((part === "cover" && coverDraftPending) || !isMediaProgressContext || !mediaPoolReady || mediaStatusUnknown || mediaSaveInFlight.current || mediaSubmitPending) return;

    const nextDone = complete || mediaWorkDone[part];
    if (part === "profile" && nextDone && Object.keys(requiredProfileIssues).length) {
      setProfileValidationAttempted(true);
      setActiveMediaSection("basic");
      notify.error({ title: "Chưa đủ thông tin bắt buộc", message: watchProfileCompletionMessage(requiredProfileIssues) });
      requestAnimationFrame(() => {
        const root = basicRef.current;
        const focusInvalid = () => root?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        if (root && !root.querySelector('[aria-invalid="true"]')) {
          root.querySelector<HTMLButtonElement>('button[aria-expanded="false"][aria-controls]')?.click();
          requestAnimationFrame(focusInvalid);
        } else focusInvalid();
      });
      return;
    }
    mediaSaveInFlight.current = true;
    const submitValues = mediaWorkspacePartValues(buildSubmitValues(), savedValues, part);
    const partLabel =
      MEDIA_WORK_PARTS.find((item) => item.key === part)?.label ?? part;

    setMediaSubmitPending(true);
    progress.show({
      title: `Đang lưu ${partLabel}`,
      message: complete ? "Đang lưu và xác nhận hoàn tất mục này." : "Đang lưu bản nháp; mục này vẫn chưa hoàn tất.",
    });

    let persistedForAttempt: WatchFormValues | undefined;
    try {
      let persisted: WatchFormValues;
      if (part === "cover") {
        // Cover selection is already persisted by the storefront-image API.
        // Confirming it must never re-submit stale profile/content/pricing drafts.
        persisted = {
          ...savedValues,
          media: { ...savedValues.media, coverImage: submitValues.media.coverImage },
        };
        setSavedValues(persisted);
      } else {
        const result = await submitWatchForm(submitValues);
        updateValuesAfterSave(result, submitValues);
        persisted = mergeWatchSaveReceipt(submitValues, submitValues, result).saved;
      }
      persistedForAttempt = persisted;

      const progressResult = await saveWatchMediaWorkDraftFromWatchAction({
        productId: submitValues.productId,
        bindingId: workspaceBindingId || null,
        parts: { [part]: nextDone },
        note: `${partLabel} saved from Watch edit workspace modal.`,
      });
      if (progressResult.ok !== true || progressResult.skipped || !("parts" in progressResult)) {
        throw new Error(
          "Không tìm thấy item Xử lý Media đang mở để lưu tiến độ.",
        );
      }

      const confirmed = {
        profile: Boolean(progressResult.parts?.profile),
        content: Boolean(progressResult.parts?.content),
        image: Boolean(progressResult.parts?.image),
        cover: Boolean(progressResult.parts?.cover),
      };
      setMediaWorkDone(confirmed);
      setMediaStatusUnknown(false);
      setCompletionValues(previous => confirmMediaParts(previous, persisted, {profile:false,content:false,image:false,cover:false,[part]:confirmed[part]}));

      notify.success({
        title: `Đã lưu ${partLabel}`,
        message: complete ? "Đã lưu và đánh dấu hoàn tất mục này." : "Đã lưu tạm. Bạn có thể rời màn hình và làm tiếp sau; mục này chưa hoàn tất.",
      });
    } catch (error: unknown) {
      try {
        const confirmed = await loadWatchMediaWorkStateAction({productId: submitValues.productId, bindingId: workspaceBindingId});
        setMediaWorkDone(confirmed);
        if (persistedForAttempt) setCompletionValues(previous => confirmMediaParts(previous, persistedForAttempt!, {profile:false,content:false,image:false,cover:false,[part]:confirmed[part]}));
        setMediaStatusUnknown(false);
        if (persistedForAttempt && confirmed[part] === nextDone) {
          notify.success({title: `Đã lưu ${partLabel}`, message: "Đã kiểm tra lại và xác nhận trạng thái lưu trên hệ thống."});
          return;
        }
      } catch {
        setMediaStatusUnknown(true);
      }
      notify.error({
        title: `Không thể lưu ${partLabel}`,
        message: errorMessage(error, "Có lỗi xảy ra khi lưu mục này."),
      });
    } finally {
      mediaSaveInFlight.current = false;
      setMediaSubmitPending(false);
      progress.hide();
    }
  };

  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  const unsavedChangesMessage =
    "Bạn có thay đổi chưa lưu. Thoát khỏi trang này sẽ mất các chỉnh sửa hiện tại. Bạn vẫn muốn thoát?";

  const confirmLeaveIfDirty = async () => {
    if (!isDirty) return true;

    return dialog.confirm({
      title: "Bạn có thay đổi chưa lưu",
      message: unsavedChangesMessage,
      confirmText: "Thoát khỏi trang",
      cancelText: "Ở lại chỉnh tiếp",
      tone: "warning",
    });
  };

  useUnsavedChangesGuard({
    enabled: isDirty,
    message: unsavedChangesMessage,
    onConfirmLeave: confirmLeaveIfDirty,
    onNavigate: (href) => {
      progress.show({
        title: "Đang chuyển trang",
        message: "Hệ thống đang điều hướng sang màn hình mới.",
      });

      router.push(href);
      window.setTimeout(() => progress.hide(), 1200);
    },
  });

  useEffect(() => {
    if (window.parent === window) return;
    window.parent.postMessage(
      { type: "workspace-target-modal-dirty", dirty: isDirty },
      window.location.origin,
    );
  }, [isDirty]);

  const handleBack = async () => {
    if (!(await confirmLeaveIfDirty())) return;

    progress.show({
      title: "Đang quay lại",
      message: "Hệ thống đang đưa bạn về danh sách trước đó.",
    });

    router.push(returnTo);
    router.refresh();
    window.setTimeout(() => progress.hide(), 1200);
  };

  const buildSubmitValues = (): WatchFormValues => {
    const current = valuesRef.current;
    const compactMediaItem = (item: WatchFormValues["media"]["poolImages"][number]) => ({
      key: item.key,
      name: item.name,
      role: item.role,
      sortOrder: item.sortOrder,
    });

    return {
      ...current,
      productId: current.productId || initialValues.productId,
      media: {
        ...current.media,
        inlineImage: current.media.inlineImage
          ? compactMediaItem(current.media.inlineImage)
          : null,
        coverImage: current.media.coverImage
          ? compactMediaItem(current.media.coverImage)
          : null,
        poolImages: current.media.poolImages.map(compactMediaItem),
        galleryImages: current.media.galleryImages.map(compactMediaItem),
      },
    };
  };

  const updateBasic = (patch: Partial<WatchFormValues["basic"]>) => {
    setFormValues((prev) => ({
      ...prev,
      basic: {
        ...prev.basic,
        ...patch,
      },
    }));
  };

  const replaceSpec = (next: WatchFormValues["spec"]) => {
    setFormValues((prev) => ({
      ...prev,
      spec: next,
      specStatus: "PARTIAL",
    }));
  };

  const updateSpec = (patch: Partial<WatchFormValues["spec"]>) => {
    setFormValues((prev) => ({
      ...prev,
      spec: {
        ...prev.spec,
        ...patch,
      },
      specStatus: "PARTIAL",
    }));
  };

  const updateContent = (patch: Partial<WatchFormValues["content"]>) => {
    setFormValues((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        ...patch,
      },
    }));
  };

  const updatePricing = (patch: Partial<WatchFormValues["pricing"]>) => {
    setFormValues((prev) => ({
      ...prev,
      pricing: {
        ...prev.pricing,
        ...patch,
      },
    }));
  };

  const updateMedia = (patch: Partial<WatchFormValues["media"]>) => {
    setFormValues((prev) => ({
      ...prev,
      media: {
        ...prev.media,
        ...patch,
      },
    }));
  };

  const scrollToMediaSection = (target: "basic" | "content" | "image" | "cover") => {
    setActiveMediaSection(target);
  };

  const patchReviewState = (
    current: WatchFormValues,
    target: "content" | "image",
    next: ReviewStatusChange,
  ): WatchFormValues =>
    target === "content"
      ? {
          ...current,
          contentReviewStatus: next.status,
          contentReviewNote: next.reviewNote ?? null,
        }
      : {
          ...current,
          imageReviewStatus: next.status,
          imageReviewNote: next.reviewNote ?? null,
        };

  const handleReviewStatusChange = (
    target: "content" | "image",
    next: ReviewStatusChange,
  ) => {
    notifyParentOfWorkspaceRefresh();
    setFormValues((prev) => patchReviewState(prev, target, next));
    const done = next.status === "APPROVED";
    setMediaWorkDone((current) => ({ ...current, [target]: done }));

    setSavedValues((prev) => {
      const nextSaved = patchReviewState(prev, target, next);
      return nextSaved;
    });

    if (isMediaProgressContext && workspaceBindingId) {
      void saveWatchMediaWorkDraftFromWatchAction({
        productId: valuesRef.current.productId || initialValues.productId,
        bindingId: workspaceBindingId,
        parts: { [target]: done },
        note: `${target} review status synchronized from Watch media modal: ${next.status}.`,
      }).catch((error: unknown) => {
        notify.error({
          title: "Chưa đồng bộ được tiến độ Media",
          message: errorMessage(error, "Hãy tải lại modal để đồng bộ trạng thái mới nhất."),
        });
      });
    }
  };

  const submitReviewTarget = async (target: "content" | "image") => {
    const productId = valuesRef.current.productId || initialValues.productId;

    const res = await fetch(
      `/api/admin/watches/${productId}/${target}-submit`,
      { method: "POST" },
    );

    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(json?.error || "Không thể gửi duyệt.");
    }
    notifyParentOfWorkspaceRefresh();

    setFormValues((prev): WatchFormValues => {
      if (target === "content") {
        return {
          ...prev,
          contentReviewStatus: "SUBMITTED",
          contentReviewNote: null,
        };
      }

      return {
        ...prev,
        imageReviewStatus: "SUBMITTED",
        imageReviewNote: null,
      };
    });
  };

  const submitReviewByMode = async () => {
    progress.show({
      title: "Đang gửi duyệt",
      message: "Hệ thống đang chuyển hạng mục sang trạng thái chờ duyệt.",
    });

    try {
      if (afterSaveMode === "submitContent") {
        await submitReviewTarget("content");

        notify.success({
          title: "Đã gửi duyệt",
          message: "Đã lưu watch và gửi duyệt nội dung.",
        });
      }

      if (afterSaveMode === "submitImage") {
        await submitReviewTarget("image");

        notify.success({
          title: "Đã gửi duyệt",
          message: "Đã lưu watch và gửi duyệt hình ảnh.",
        });
      }

      if (afterSaveMode === "submitBoth") {
        await submitReviewTarget("content");
        await submitReviewTarget("image");

        notify.success({
          title: "Đã gửi duyệt",
          message: "Đã lưu watch và gửi duyệt nội dung + hình ảnh.",
        });
      }

      router.refresh();
    } finally {
      progress.hide();
    }
  };

  const updateValuesAfterSave = (result: Awaited<ReturnType<typeof submitWatchForm>>, submitted: WatchFormValues) => {
    notifyParentOfWorkspaceRefresh();
    mediaSaveVersion.current += 1;
    const persisted = mergeWatchSaveReceipt(submitted,submitted,result).saved;
    setMediaWorkDone(done => invalidateChangedMediaParts(done, savedValues, persisted));
    setSavedValues(persisted);
    setValues(previous=>{const next=mergeWatchSaveReceipt(previous,submitted,result).current;valuesRef.current=next;return next;});
  };

  const onSubmit = () => {
    setAfterSaveOpen(false);
    setAfterSaveMode("normal");

    startTransition(async () => {
      progress.show({
        title: "Đang lưu watch",
        message: "Hệ thống đang cập nhật dữ liệu watch.",
      });

      try {
        const submitValues = buildSubmitValues();
        const result = await submitWatchForm(submitValues);

        updateValuesAfterSave(result, submitValues);

        notify.success({
          title: "Đã lưu watch",
          message: result?.message || "Thông tin watch đã được cập nhật.",
        });

        if (result?.askContinueContent) {
          setAfterSaveMode("continueContent");
        } else if (!canReviewContent && result?.askSubmitReview) {
          const targets: Array<"CONTENT" | "IMAGE"> =
            (result?.reviewSubmitTargets ?? []) as Array<"CONTENT" | "IMAGE">;

          if (targets.includes("CONTENT") && targets.includes("IMAGE")) {
            setAfterSaveMode("submitBoth");
          } else if (targets.includes("CONTENT")) {
            setAfterSaveMode("submitContent");
          } else if (targets.includes("IMAGE")) {
            setAfterSaveMode("submitImage");
          } else {
            setAfterSaveMode("normal");
          }
        } else {
          setAfterSaveMode("normal");
        }

        setAfterSaveOpen(true);
      } catch (error: unknown) {
        notify.error({
          title: "Không thể lưu watch",
          message: errorMessage(error, "Có lỗi xảy ra khi lưu watch."),
        });
      } finally {
        progress.hide();
      }
    });
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const completeMediaWorkspaceStep = () => {
    if (pending) return;

    startTransition(async () => {
      progress.show({
        title: "Đang gửi về Workspace",
        message: "Hệ thống đang lưu hình ảnh và cập nhật workflow xử lý media.",
      });

      try {
        const submitValues: WatchFormValues = {
          ...buildSubmitValues(),
          saveIntent: "MEDIA_WORKSPACE",
        };
        const missingWorkParts = missingRequiredMediaWorkPartLabels(mediaWorkDone);

        if (fromMediaWorkspace && missingWorkParts.length > 0) {
          await dialog.alert({
            title: "Chưa xử lý đủ media package",
            message: `Bạn cần hoàn tất các phần bắt buộc trước khi gửi về Workspace chờ duyệt: ${missingWorkParts.join(", ")}. Cover có thể bổ sung tại bước Đăng bài.`,
            tone: "warning",
          });
          return;
        }

        if (!hasMediaWorkContent(submitValues)) {
          await dialog.alert({
            title: "Chưa có content",
            message:
              "Bạn cần nhập hoặc generate content trước khi gửi item về Workspace chờ duyệt.",
            tone: "warning",
          });
          return;
        }

        const localGalleryCount = submitValues.media.galleryImages?.length ?? 0;

        if (localGalleryCount <= 0) {
          await dialog.alert({
            title: "Chưa có ảnh gallery",
            message:
              "Bạn cần chọn ít nhất một ảnh gallery trước khi gửi item về Workspace chờ duyệt.",
            tone: "warning",
          });
          return;
        }

        const result = await submitWatchForm(submitValues);

        updateValuesAfterSave(result, submitValues);

        const nextGalleryImages = result?.media?.galleryImages as
          | WatchFormValues["media"]["galleryImages"]
          | undefined;
        const galleryCount =
          nextGalleryImages?.length ??
          submitValues.media.galleryImages?.length ??
          0;

        if (galleryCount <= 0) {
          await dialog.alert({
            title: "Chưa có ảnh gallery",
            message:
              "Bạn cần chọn ít nhất một ảnh gallery trước khi gửi về Workspace.",
            tone: "warning",
          });
          return;
        }

        const workspaceResult =
          await markWatchMediaAssetAttachedFromWatchAction({
            productId: submitValues.productId,
            note: "Spec, content, and media submitted from Watch edit workspace modal.",
            origin: "WATCH_DETAIL",
          });

        if (workspaceResult?.skipped) {
          notify.info({
            title: "Đã lưu ảnh",
            message:
              "Không tìm thấy item Xử lý Media đang mở trong Workspace để cập nhật workflow.",
          });
        } else {
          notify.success({
            title: "Đã gửi về Workspace",
            message:
              "Ảnh đã được lưu và item đã chuyển sang trạng thái chờ duyệt trong Workspace.",
          });
        }

        router.refresh();
      } catch (error: unknown) {
        notify.error({
          title: "Không thể gửi về Workspace",
          message: errorMessage(
            error,
            "Có lỗi xảy ra khi lưu ảnh hoặc cập nhật workflow.",
          ),
        });
      } finally {
        progress.hide();
      }
    });
  };

  const saveMediaWorkspaceDraft = () => saveMediaWorkspacePart(activeMediaSection === "basic" ? "profile" : activeMediaSection, false);

  const requestMediaReshootFromModal = async () => {
    if (mediaSubmitPending || !workspaceBindingId) return;
    const note = reshootNote.trim();
    if (!note) return;

    const submitValues: WatchFormValues = {
      ...buildSubmitValues(),
      saveIntent: "MEDIA_WORKSPACE",
    };
    setMediaSubmitPending(true);
    let steps: AppProgressStep[] = [
      {
        id: "save",
        label: "Lưu thay đổi hình ảnh",
        detail: "Đang lưu dữ liệu mới nhất trước khi chuyển workflow.",
        status: "running",
      },
      {
        id: "transition",
        label: "Chuyển về Photography",
        detail:
          "Áp dụng action request-changes qua Workspace Workflow Processor.",
        status: "pending",
      },
      {
        id: "reconcile",
        label: "Đồng bộ danh sách",
        detail: "Cập nhật Media Processing và Photography.",
        status: "pending",
      },
    ];
    progress.show({
      title: "Đang yêu cầu chụp lại",
      message: "Hệ thống đang lưu thay đổi và chuyển item về Photography.",
      steps,
    });

    try {
      const result = await submitWatchForm(submitValues);
      updateValuesAfterSave(result, submitValues);
      steps = setStepStatus(steps, "save", "done", "Đã lưu dữ liệu mới nhất.");
      steps = setStepStatus(steps, "transition", "running");
      progress.update({ steps });

      const transitionResult = await applyQueueItemManualTransitionAction({
        bindingId: workspaceBindingId,
        actionKey: "request-changes",
        note,
      });
      const workflowResult = transitionResult?.result;

      if (!workflowResult?.applied || workflowResult.toState !== "RETURNED") {
        throw new Error(
          `Workflow chưa chuyển về Photography: ${
            workflowResult && "reason" in workflowResult
              ? workflowResult.reason
              : "TRANSITION_NOT_APPLIED"
          }`,
        );
      }

      steps = setStepStatus(
        steps,
        "transition",
        "done",
        "Workflow đã chuyển khỏi Media Processing.",
      );
      steps = setStepStatus(
        steps,
        "reconcile",
        "running",
        "Đang chờ Photography và các bộ đếm đồng bộ.",
      );
      progress.update({ steps });

      const reshootEffect =
        transitionResult.workflowProcessorResult.effects.find(
          (effect) => effect.type === "watch-media-reshoot-requested",
        );
      if (!reshootEffect || reshootEffect.status !== "applied") {
        throw new Error(
          reshootEffect?.reason || "Không tạo được yêu cầu Photography.",
        );
      }
      await waitForWatchMediaDelivery(
        reshootEffect.result as WatchMediaDeliveryCommandResult,
        {
          onStatus: (status) => {
            steps = setStepStatus(
              steps,
              "reconcile",
              "running",
              status === "BLOCKED"
                ? "Đang tạo binding Photography..."
                : status === "PROCESSING"
                  ? "Đang đồng bộ Media board, list và bộ đếm..."
                  : "Đang chờ đồng bộ dữ liệu...",
            );
            progress.update({ steps });
          },
        },
      );
      steps = setStepStatus(
        steps,
        "reconcile",
        "done",
        "Danh sách cha đã nhận kết quả chuyển stage.",
      );
      progress.update({
        message: "Yêu cầu chụp lại đã hoàn tất.",
        steps,
      });
      setMediaWorkDone((prev) => ({
        ...prev,
        image: false,
      }));
      setWorkspaceState("RETURNED");
      setReshootNoteOpen(false);
      setReshootNote("");

      notify.success({
        title: "Đã yêu cầu chụp lại",
        message: "Item đã rời Xử lý Media và được chuyển về Photography.",
      });

      if (embedded && window.parent && window.parent !== window) {
        notifyParentOfWorkspaceTransition({
          bindingId: workspaceBindingId,
          actionKey: "request-changes",
          fromStageKey: "media-processing",
          toStageKey: "photography",
        });
        window.parent.postMessage(
          { type: "workspace-target-modal-close" },
          window.location.origin,
        );
      } else {
        router.push(returnTo);
        router.refresh();
      }
    } catch (error: unknown) {
      notify.error({
        title: "Không thể yêu cầu chụp lại",
        message: errorMessage(
          error,
          "Có lỗi xảy ra khi lưu watch hoặc chuyển item về Photoshoot.",
        ),
      });
    } finally {
      setMediaSubmitPending(false);
      progress.hide();
    }
  };

  const performMediaWorkspaceApproval = async () => {
    if (mediaSubmitPending || !workspaceBindingId || isMediaWorkspaceDone) return;
    if (isMediaWorkspaceReturned) {
      await dialog.alert({
        title: "Item da tra ve chup lai",
        message:
          "Can cap nhat anh moi tu Photoshoot truoc khi duyet qua Workspace Dang bai.",
        tone: "warning",
      });
      return;
    }

    const missingWorkParts = missingRequiredMediaWorkPartLabels(mediaWorkDone);

    if (missingWorkParts.length > 0) {
      await dialog.alert({
        title: "Chưa xử lý đủ media package",
        message: `Chưa thể chuyển sang Đăng bài. Còn thiếu: ${missingWorkParts.join(", ")}. Cover storefront có thể bổ sung tại bước Đăng bài.`,
        tone: "warning",
      });
      return;
    }

    if (!mediaWorkDone.cover) {
      const continueWithoutCover = await dialog.confirm({
        title: "Chưa có Cover storefront",
        message:
          "Ba phần bắt buộc đã hoàn tất nên Watch vẫn có thể chuyển sang Đăng bài. Tuy nhiên phải bổ sung Cover trước khi xác nhận đã đăng. Bạn có muốn tiếp tục?",
        confirmText: "Tiếp tục sang Đăng bài",
        cancelText: "Ở lại bổ sung Cover",
        tone: "warning",
      });
      if (!continueWithoutCover) return;
    }

    const storefrontDecision = mediaWorkDone.cover
      ? await storefrontApproval.prepare({ productId: values.productId, title: values.basic.title || "Đồng hồ" })
      : { productId: values.productId, title: values.basic.title || "Đồng hồ", enable: false };
    if (!storefrontDecision) return;

    setMediaSubmitPending(true);
    let steps: AppProgressStep[] = [
      {
        id: "approve",
        label: "Duyệt nội dung và hình ảnh",
        detail: "Đang kiểm tra gói media.",
        status: "running",
      },
      {
        id: "publish",
        label: "Chuyển sang Đăng bài",
        detail: "Đưa đồng hồ sang danh sách Đăng bài.",
        status: "pending",
      },
      ...(storefrontDecision.enable ? [{ id: "storefront", label: "Bật hiển thị storefront", status: "pending" as const }] : []),
      {
        id: "notification",
        label: "Gửi thông báo",
        detail:
          "Gửi thông báo theo cấu hình của shop.",
        status: "pending",
      },
      {
        id: "close",
        label: "Hoàn tất và làm mới danh sách",
        status: "pending",
      },
    ];
    progress.show({
      steps,
      title: "Đang duyệt media",
      message: "Đang duyệt nội dung, hình ảnh và chuyển sang Đăng bài…",
    });
    let elapsedSeconds = 0;
    const heartbeat = window.setInterval(() => {
      elapsedSeconds += 6;
      progress.update({
        message: `Đang xử lý yêu cầu duyệt media… (${elapsedSeconds} giây)`,
        steps,
      });
    }, 6000);
    let hideDelay = 1200;

    try {
      const transitionResult = await applyQueueItemManualTransitionAction({
        bindingId: workspaceBindingId,
        actionKey: "approve-media",
        note: "Approved from Watch media workspace modal.",
      });
      const workflowResult = transitionResult?.result;
      const mediaProcessingResult = transitionResult?.mediaProcessingResult;

      if (!workflowResult) throw new Error("Workflow chua hoan tat: UNKNOWN");
      if (!workflowResult.applied) {
        throw new Error(`Workflow chua hoan tat: ${workflowResult.reason}`);
      }
      if (workflowResult.toState !== "DONE") {
        throw new Error("Workflow chua hoan tat: INVALID_STATE");
      }

      if (
        !mediaProcessingResult ||
        mediaProcessingResult.ok === false ||
        mediaProcessingResult.skipped
      ) {
        throw new Error(
          `Chua chuyen sang Dang bai: ${mediaProcessingResult?.reason ?? "MEDIA_PROCESSING_NOT_COMPLETED"}`,
        );
      }
      const coordinationResult = mediaApproveConsumerResult(
        mediaProcessingResult,
        "coordination",
      );
      const eventDeferred = mediaApproveEventDeferred(mediaProcessingResult);

      if (
        !eventDeferred &&
        coordinationResult.status !== "success" &&
        coordinationResult.ok !== true
      ) {
        throw new Error(
          `Chua tao duoc item Dang bai: ${coordinationResult.reason ?? coordinationResult.error ?? "COORDINATION_NOT_COMPLETED"}`,
        );
      }

      setWorkspaceState("DONE");

      steps = setStepStatus(
        steps,
        "approve",
        "done",
        "Content/image da duoc duyet.",
      );
      steps = setStepStatus(
        steps,
        "publish",
        eventDeferred ? "running" : "done",
        eventDeferred
          ? "Event da duoc ghi nhan; Publish workspace dang dong bo nen."
          : "Da chuyen item sang Publish workspace.",
      );
      const notificationStep = eventDeferred
        ? {
            status: "running" as const,
            detail: "Notification dang duoc dispatch nen tu event da ghi nhan.",
          }
        : mediaApproveNotificationStep(mediaProcessingResult);
      steps = setStepStatus(
        steps,
        "notification",
        notificationStep.status,
        notificationStep.detail,
      );
      if (storefrontDecision.enable) {
        steps = setStepStatus(steps, "storefront", "running");
        progress.update({ message: "Media đã duyệt. Đang bật hiển thị storefront…", steps });
        const published = await storefrontApproval.publishAfterApproval(storefrontDecision);
        if (!published) {
          steps = setStepStatus(steps, "storefront", "error", "Chưa xác nhận bật hiển thị; chỉ thử lại bước storefront.");
          progress.update({ title: "Media đã duyệt", message: "Chưa xác nhận bật storefront. Bạn có thể thử lại trên màn hình này.", steps });
          notify.warning({ title: "Media đã duyệt", message: "Chưa xác nhận bật hiển thị storefront. Chỉ thử lại bước bật hiển thị, không cần duyệt lại.", duration: 6000 });
          hideDelay = 5000;
          return;
        }
        steps = setStepStatus(steps, "storefront", "done", "Sản phẩm đang hiển thị trên storefront.");
      }
      notifyParentOfWorkspaceRefresh();
      if (embedded) {
        notifyParentOfWorkspaceTransition({
          bindingId: workspaceBindingId,
          actionKey: "approve-media",
          fromStageKey: "media-processing",
          toStageKey: "publish",
        });
      }
      steps = setStepStatus(steps, "close", "running");
      progress.update({
        message: "Đang làm mới danh sách…",
        steps,
      });

      if (eventDeferred) {
        notify.success({
          title: "ÄÃ£ duyá»‡t media",
          message:
            "Media Ä‘Ã£ duyá»‡t; Publish workspace vÃ  notification Ä‘ang Ä‘Æ°á»£c Ä‘á»“ng bá»™ ná»n.",
        });
      } else if (notificationStep.status === "done") {
        notify.success({
          title: "Đã duyệt media",
          message:
            "Item đã được duyệt, chuyển sang Workspace Đăng bài và đã gửi notification.",
        });
      } else {
        notify.warning({
          title: "Đã duyệt media, notification chưa gửi",
          message:
            notificationStep.detail ?? "Notification chưa tạo dispatch thật.",
          duration: 6000,
        });
      }

      steps = setStepStatus(
        steps,
        "close",
        "done",
        "Workspace da duoc lam moi.",
      );
      progress.update({
        message: eventDeferred
          ? "Đã duyệt media; Đăng bài đang được đồng bộ nền."
          : notificationStep.status === "done"
            ? "Đã duyệt media."
            : "Đã duyệt media; cần kiểm tra thông báo.",
        steps,
      });
      hideDelay = 2200;

      window.setTimeout(() => {
        if (embedded && window.parent && window.parent !== window) {
          router.refresh();
        } else {
          router.push(returnTo);
          router.refresh();
        }
      }, 350);
    } catch (error: unknown) {
      hideDelay = 5000;
      const message = errorMessage(
        error,
        "Co loi xay ra khi duyet media hoac cap nhat Workspace.",
      );
      steps = steps.map((step) =>
        step.status === "running"
          ? { ...step, status: "error", detail: message }
          : step,
      );
      progress.update({
        title: "Không thể duyệt media",
        message,
        steps,
      });
      notify.error({
        title: "Không thể duyệt media",
        message,
      });
    } finally {
      window.clearInterval(heartbeat);
      setMediaSubmitPending(false);
      window.setTimeout(() => progress.hide(), hideDelay);
    }
  };

  const approveMediaWorkspaceFromModal = async () => {
    if (mediaApprovalInFlight.current || mediaSubmitPending) return;
    mediaApprovalInFlight.current = true;
    setMediaSubmitPending(true);
    try { await performMediaWorkspaceApproval(); }
    finally { mediaApprovalInFlight.current = false; setMediaSubmitPending(false); }
  };

  const returnMediaWorkspaceFromModal = async () => {
    if (mediaSubmitPending || !workspaceBindingId) return;

    const accepted = await dialog.confirm({
      title: "Trả item về xử lý?",
      message:
        "Item se quay ve trang thai Returned trong Workspace Xu ly Media de user bo sung lai.",
      tone: "warning",
      confirmText: "Trả về",
      cancelText: "Hủy",
    });

    if (!accepted) return;

    setMediaSubmitPending(true);
    progress.show({
      title: "Đang trả về",
      message: "Hệ thống đang cập nhật workflow xử lý media.",
    });

    try {
      await applyQueueItemManualTransitionAction({
        bindingId: workspaceBindingId,
        actionKey: "request-changes",
        note: "Returned from Watch media workspace modal.",
      });

      notify.success({
        title: "Đã trả về",
        message: "Item da quay ve trang thai Returned trong Workspace.",
      });

      if (embedded && window.parent && window.parent !== window) {
        notifyParentOfWorkspaceTransition({
          bindingId: workspaceBindingId,
          actionKey: "request-changes",
          fromStageKey: "media-processing",
          toStageKey: "photography",
        });
        window.parent.postMessage(
          { type: "workspace-target-modal-close" },
          window.location.origin,
        );
      } else {
        router.push(returnTo);
        router.refresh();
      }
    } catch (error: unknown) {
      notify.error({
        title: "Không thể trả về",
        message: errorMessage(
          error,
          "Có lỗi xảy ra khi cập nhật workflow xử lý media.",
        ),
      });
    } finally {
      setMediaSubmitPending(false);
      progress.hide();
    }
  };

  const reopenMediaWorkspaceFromModal = async () => {
    if (mediaSubmitPending || !workspaceBindingId) return;

    const accepted = await dialog.confirm({
      title: "Má»Ÿ láº¡i xá»­ lÃ½ media?",
      message:
        "Item nay dang bi khoa o trang thai hoan tat. Mo lai se chuyen ve Returned de xu ly va duyet lai.",
      tone: "warning",
      confirmText: "Má»Ÿ láº¡i",
      cancelText: "Há»§y",
    });

    if (!accepted) return;

    setMediaSubmitPending(true);
    progress.show({
      title: "Äang má»Ÿ láº¡i xá»­ lÃ½",
      message: "He thong dang chuyen item media ve trang thai Returned.",
    });

    try {
      const result = await applyQueueItemManualTransitionAction({
        bindingId: workspaceBindingId,
        actionKey: "reopen-media",
        note: "Reopened from Watch media workspace modal.",
      });

      const outcome = result.result;
      if (!outcome.applied) throw new Error(outcome.reason ?? "REOPEN_MEDIA_NOT_APPLIED");
      notifyParentOfWorkspaceRefresh();
      if (outcome.toState !== "RETURNED") throw new Error("REOPEN_MEDIA_INVALID_STATE");

      setWorkspaceState("RETURNED");
      notify.success({
        title: "ÄÃ£ má»Ÿ láº¡i xá»­ lÃ½",
        message:
          "Báº¡n cÃ³ thá»ƒ cáº­p nháº­t media vÃ  duyá»‡t láº¡i item nÃ y.",
      });
      router.refresh();
    } catch (error: unknown) {
      notify.error({
        title: "KhÃ´ng thá»ƒ má»Ÿ láº¡i xá»­ lÃ½",
        message: errorMessage(
          error,
          "Co loi xay ra khi chuyen item media ve Returned.",
        ),
      });
    } finally {
      setMediaSubmitPending(false);
      progress.hide();
    }
  };

  const saveBeforeReview = async (target?: "content" | "image") => {
    progress.show({
      title: "Đang lưu watch",
      message: "Hệ thống đang lưu thay đổi mới nhất trước khi duyệt.",
    });

    try {
      const submitValues = buildSubmitValues();

      submitValues.saveIntent =
        target === "image"
          ? "SUBMIT_IMAGE"
          : target === "content"
            ? "SUBMIT_CONTENT"
            : "NORMAL";

      const result = await submitWatchForm(submitValues);

      updateValuesAfterSave(result, submitValues);

      notify.success({
        title: "Đã lưu watch",
        message:
          result?.message || "Dữ liệu mới nhất đã được lưu trước khi duyệt.",
      });

      return true;
    } catch (error: unknown) {
      notify.error({
        title: "Không thể duyệt",
        message: errorMessage(error, "Không thể lưu watch trước khi duyệt."),
      });

      return false;
    } finally {
      progress.hide();
    }
  };

  const recheckMediaWorkState = async () => {
    if (mediaSaveInFlight.current) return;
    mediaSaveInFlight.current = true;
    setMediaSubmitPending(true);
    try {
      let persisted = savedValues;
      if (!mediaPoolReady) {
        const poolImages = await loadWatchMediaPoolAction({productId: values.productId});
        applyLoadedMediaPool(poolImages);
        persisted = {...savedValues, media: {...savedValues.media, poolImages}};
      }
      const confirmed = await loadWatchMediaWorkStateAction({productId: values.productId, bindingId: workspaceBindingId});
      setMediaWorkDone(confirmed);
      setCompletionValues(previous => confirmMediaParts(previous, persisted, confirmed));
      setMediaStatusUnknown(false);
    } catch {
      notify.error({title: "Chưa kiểm tra được trạng thái", message: "Bạn có thể thử lại. Các chỉnh sửa đang nhập vẫn được giữ."});
    } finally {
      mediaSaveInFlight.current = false;
      setMediaSubmitPending(false);
    }
  };

  const mediaDoneAction = (part: MediaWorkPart, placement: "status" | "footer" | "inline" = isMediaMode ? "status" : "inline") =>
    isMediaProgressContext ? (
      <WatchMediaPartActions
        placement={placement}
        label={
          MEDIA_WORK_PARTS.find((item) => item.key === part)?.label ?? part
        }
        done={mediaWorkDone[part]}
        dirty={mediaDirty[part]}
        ready={mediaPoolReady}
        statusUnknown={mediaStatusUnknown}
        onRecheck={() => void recheckMediaWorkState()}
        disabled={
          mediaSubmitPending || isMediaWorkspaceDone || isMediaWorkspaceReturned || (part === "cover" && coverDraftPending)
        }
        onSaveDraft={() => void saveMediaWorkspacePart(part, false)}
        onComplete={() => void saveMediaWorkspacePart(part, true)}
      />
    ) : null;

  const handleCoverImageChange = (item: WatchFormValues["media"]["coverImage"]) => {
    updateMedia({ coverImage: item });


  };

  const mediaImageActions = isMediaProgressContext ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {!isMediaMode && workspaceBindingId && !isMediaWorkspaceDone ? <AdminButton variant="quiet" density="compact" iconOnly aria-label="Yêu cầu chụp lại" title="Yêu cầu chụp lại" type="button" disabled={mediaSubmitPending || isMediaWorkspaceReturned} onClick={()=>setReshootNoteOpen(true)}><Camera size={16}/></AdminButton> : null}

      {reshootNoteOpen ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[1px]">
          <div data-admin-keep-border className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-950">
                  Yêu cầu chụp lại ảnh
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Ghi rõ phần Photoshoot cần chụp lại.
                </p>
              </div>
              <AdminButton variant="secondary" density="compact"
                type="button"
                disabled={mediaSubmitPending}
                onClick={() => setReshootNoteOpen(false)}
                className="rounded-lg px-2 py-1 text-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Đóng"
              >
                ×
              </AdminButton>
            </div>
            <div className="p-5">
              <label
                htmlFor="reshoot-note"
                className="text-sm font-semibold text-slate-800"
              >
                Nội dung cần chụp lại
              </label>
              <textarea
                id="reshoot-note"
                autoFocus
                rows={4}
                maxLength={500}
                value={reshootNote}
                disabled={mediaSubmitPending}
                onChange={(event) => setReshootNote(event.target.value)}
                placeholder="Ví dụ: Chụp lại chính diện vì mặt kính bị phản sáng."
                className="mt-2 w-full resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm leading-6 text-slate-900 outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-100 disabled:bg-slate-50"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4">
              <AdminButton variant="secondary" density="compact"
                type="button"
                disabled={mediaSubmitPending}
                onClick={() => setReshootNoteOpen(false)}
                className="h-9 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-200/70"
              >
                Hủy
              </AdminButton>
              <AdminButton variant="primary" density="compact"
                type="button"
                disabled={mediaSubmitPending || !reshootNote.trim()}
                onClick={requestMediaReshootFromModal}
                className="h-9 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {mediaSubmitPending ? "Đang xử lý" : "Yêu cầu chụp lại"}
              </AdminButton>
            </div>
          </div>
        </div>
      ) : null}
      {mediaDoneAction(activeMediaSection === "cover" ? "cover" : "image")}
    </div>
  ) : null;

  const withdrawFromMedia = async () => {
    if (!workspaceBindingId || mediaSubmitPending || pending) return;
    const accepted = await dialog.confirm({
      title: "Bỏ watch khỏi quy trình media?",
      message: `Watch sẽ rời hàng chụp ảnh, xử lý và xuất bản media. Ảnh, cover và nội dung đã lưu vẫn được giữ.${isDirty || coverDraftPending ? " Các chỉnh sửa chưa lưu trên màn hình này sẽ bị bỏ." : ""}`,
      confirmText: "Bỏ khỏi quy trình", cancelText: "Giữ lại", tone: "warning",
    });
    if (!accepted) return;
    setMediaSubmitPending(true);
    try {
      const result = await withdrawWatchFromMediaAction({ productId: values.productId, bindingId: workspaceBindingId });
      let syncDelayed = false;
      if (result.event) {
        try {
          await waitForWatchMediaDelivery(result);
        } catch {
          syncDelayed = true;
        }
      }
      setSavedValues(valuesRef.current);
      if (syncDelayed) notify.warning({ title: "Đã bỏ watch, danh sách đang đồng bộ", message: "Thay đổi đã lưu. Tải lại danh sách nếu watch chưa biến mất." });
      else notify.success({ title: "Đã bỏ khỏi quy trình media", message: "Ảnh và nội dung đã lưu được giữ nguyên." });
      notifyParentOfWorkspaceRefresh();
      if (embedded && window.parent !== window) {
        window.parent.postMessage({ type: "workspace-target-modal-close" }, window.location.origin);
      } else {
        router.push(returnTo);
        router.refresh();
      }
    } catch (error) {
      notify.error({ title: "Chưa bỏ được watch khỏi media", message: errorMessage(error, "Vui lòng thử lại.") });
    } finally {
      setMediaSubmitPending(false);
    }
  };

  const mediaHeaderActions = isMediaProgressContext ? (
    <>
      <WatchMediaDailyWorkButton productId={values.productId} watchTitle={values.basic.title} sku={values.header.sku} part={activeMediaSection === "basic" ? "profile" : activeMediaSection} renderTrigger={({open,disabled:checkingWork,label,existingWork}) => (
        <AdminRowActionMenu iconOnly iconLevel={2} triggerIcon={<MoreHorizontal size={16}/>} label="Thao tác khác" status="Thao tác khác" layer="dialogPopover" disabled={pending || mediaSubmitPending} actions={[
          ...(isMediaMode ? [{key:"regenerate",label:"Tạo lại tên & SKU",icon:<WandSparkles size={16}/>,onSelect:()=>setFormValues(prev=>({...prev,basic:{...prev.basic,title:buildWatchTitleFromForm(prev,brandOptions)},header:{...prev.header,...(shouldRegenerateWatchSku(prev.header.sku)?{sku:buildWatchSkuSuggestionFromForm(prev,brandOptions)}:{})}}))}] : []),
          ...(isMediaMode ? [{key:"daily",label,icon:<ClipboardPlus size={16}/>,disabled:checkingWork,onSelect:open}] : []),
          ...(isMediaMode&&existingWork?[{key:"existing",label:`Xem ${existingWork.count} việc media đang mở`,onSelect:()=>{window.open(existingWork.href,"_blank","noopener,noreferrer");}}]:[]),
          ...(isMediaMode&&workspaceBindingId&&!isMediaWorkspaceDone&&(activeMediaSection==="image"||activeMediaSection==="cover")?[{key:"reshoot",label:"Yêu cầu chụp lại",icon:<Camera size={16}/>,disabled:isMediaWorkspaceReturned,onSelect:()=>setReshootNoteOpen(true)}]:[]),
          ...(canReturnMediaWorkspace && !isMediaWorkspaceDone ? [{key:"return",label:"Trả về",onSelect:()=>{void returnMediaWorkspaceFromModal();}}] : []),
          {key:"withdraw",label:"Bỏ khỏi quy trình media",disabled:!workspaceBindingId,onSelect:()=>{void withdrawFromMedia();}},
        ]}/>
      )}/>
      {isMediaWorkspaceDone ? (
        <>
          <span className="text-xs font-medium text-emerald-700">
            Đã hoàn tất
          </span>
          <AdminButton variant="quiet" density="compact" iconOnly aria-label={mediaSubmitPending ? "Đang xử lý" : "Mở lại xử lý"} title="Mở lại xử lý"
            type="button"
            disabled={mediaSubmitPending}
            onClick={reopenMediaWorkspaceFromModal}
          >
            <RotateCcw size={16}/>
          </AdminButton>
        </>
      ) : (
        <>
          <AdminButton variant="primary" density="compact"
            type="button"
            disabled={mediaSubmitPending || !canApproveMediaWorkspace}
            onClick={approveMediaWorkspaceFromModal}
            title={
              isMediaWorkspaceReturned
                ? "Item dang o trang thai Returned, can xu ly lai anh truoc khi duyet."
                : undefined
            }
          >
            {mediaSubmitPending ? "Đang duyệt" : "Duyệt xong"}
          </AdminButton>
        </>
      )}
    </>
  ) : (
    <span className="inline-flex h-9 items-center rounded-xl bg-sky-50 px-3 text-xs font-semibold text-sky-700 ring-1 ring-sky-200">
      Bảo trì media · không đổi stage
    </span>
  );

  const basicSection = (
    <div ref={basicRef}><WatchBasicSection
      watchId={values.watchId}
      profileIssues={profileValidationAttempted ? requiredProfileIssues : undefined}
      values={values.basic}
      spec={values.spec}
      pricing={values.pricing}
      media={values.media}
      brands={brandOptions}
      categories={categories}
      postTargets={postTargets}
      onChange={updateBasic}
      onSpecChange={updateSpec}
      onPricingChange={updatePricing}
      onBrandsChange={setBrandOptions}
      canViewCost={canViewCost}
      canEditPrice={canEditPrice}
      defaultOpen={isMediaMode}
      actions={mediaDoneAction("profile")}
      priceVisibilityControl={<StorefrontPriceControl productId={values.productId} showPrice={storefrontShowPrice} priceMayBeShown={!["HOLD","SOLD"].includes(values.basic.saleState)&&!["HOLD","SOLD"].includes(values.header.status)} onSaved={setStorefrontShowPrice}/>}
      collapsible={!isMediaMode}
      surface={isMediaMode ? "flat" : "card"}
    /></div>
  );

  const contentSection = (
    <WatchContentSection
      productId={values.productId}
      values={values.content}
      watchValues={values}
      contentReviewStatus={values.contentReviewStatus}
      contentReviewNote={values.contentReviewNote}
      canReviewContent={canReviewContent}
      isFormDirty={isDirty}
      onChange={updateContent}
      onStorefrontSlugChange={(slug) => updateBasic({ slug })}
      onOpenSpecModal={() => setSpecModalOpen(true)}
      onBeforeSubmitReview={saveBeforeReview}
      onReviewStatusChange={(next) => handleReviewStatusChange("content", next)}
      watchId={values.watchId}
      defaultOpen={isMediaMode}
      hideReviewActions={isMediaMode}
      completionAction={mediaDoneAction("content")}
      collapsible={!isMediaMode}
      surface={isMediaMode ? "flat" : "card"}
    />
  );

  const imageSection = (
    <>
      <WatchImageSection
        sectionMode={isMediaMode && activeMediaSection === "cover" ? "cover" : isMediaMode ? "gallery" : "combined"}
        watchTitle={values.basic.title}
        storefrontSlug={values.basic.slug}
        contentReviewStatus={values.contentReviewStatus}
        productStatus={values.header.status}
        saleStage={values.basic.saleState}
        serviceStage={values.basic.serviceState}
        salePrice={values.pricing.salePrice}
        showPrice={storefrontShowPrice}
        profileCompleted={!mediaStatusUnknown && mediaWorkDone.profile}
        storefrontVisible={storefrontPublished}
        onStorefrontVisibilityChange={published => storefrontApproval.observeVisibility(values.productId, published)}
        onStorefrontSlugChange={(slug) => setFormValues((prev) => ({ ...prev, basic: { ...prev.basic, slug } }))}
        inlineImage={inlineImage}
        coverImage={values.media.coverImage}
        onCoverImageChange={handleCoverImageChange}
        onCoverDraftPendingChange={setCoverDraftPending}
        watchId={values.watchId}
        productId={values.productId}
        audienceSegment={detail.audienceSegment === "WOMEN" ? "WOMEN" : detail.audienceSegment === "UNISEX" ? "UNISEX" : "MEN"}
        entryPoint={mediaEntryPoint}
        poolImages={values.media.poolImages || []}
        galleryImages={values.media.galleryImages || []}
        imageReviewStatus={values.imageReviewStatus}
        imageReviewNote={values.imageReviewNote}
        canReviewContent={canReviewContent}
        isFormDirty={isDirty}
        openTaskCount={detail.taskSummary?.watchImage ?? 0}
        hideReviewActions={isMediaMode}
        galleryCompleted={isMediaMode && mediaWorkDone.image}
        mediaActions={mediaImageActions}
        collapsible={!isMediaMode}
        surface={isMediaMode ? "flat" : "card"}
        onBeforeSubmitReview={saveBeforeReview}
        onPoolImagesChange={(items) => {
          updateMedia({
            poolImages: [...items],
          });
        }}
        onGalleryImagesChange={(items) => {
          updateMedia({
            galleryImages: [...items],
            imageCount: items.length,
          });
        }}
        onMediaImagesChange={({ galleryImages, poolImages }) => {
          updateMedia({
            galleryImages: [...galleryImages],
            poolImages: [...poolImages],
            imageCount: galleryImages.length,
          });
        }}
        onReviewStatusChange={(next) => handleReviewStatusChange("image", next)}
        error={mediaError}
      />
    </>
  );

  if (isMediaMode) {
    return (
      <div data-media-workspace className={embedded ? "min-w-0 space-y-4 bg-white p-3 sm:p-4" : "min-w-0 space-y-4 bg-white"}>
        <WatchEditHeader
          compact
          hideRegenerate={isMediaProgressContext}
          submitVariant={isMediaProgressContext && !isMediaWorkspaceDone ? "secondary" : "primary"}
          values={values}
          brands={brandOptions}
          inlineImage={inlineImage}
          pending={pending}
          message=""
          onSubmit={fromMediaWorkspace ? saveMediaWorkspaceDraft : onSubmit}
          onBack={handleBack}
          canReviewContent={canReviewContent}
          hideBack={false}
          hideSubmit={fromMediaWorkspace || fromPhotoshootWorkspace}
          headerActions={isMediaMode && !isMediaProgressContext ? <><WatchMediaDailyWorkButton productId={values.productId} watchTitle={values.basic.title} sku={values.header.sku} part={activeMediaSection === "basic" ? "profile" : activeMediaSection}/>{mediaHeaderActions}</> : mediaHeaderActions}
          breadcrumbs={[
            { label: "Watches", href: returnTo },
            { label: values.basic.title || "Edit" },
          ]}
          onChange={(patch) => {
            setFormValues((prev) => ({
              ...prev,
              ...patch,
              header: {
                ...prev.header,
                ...(patch.header ?? {}),
              },
              basic: {
                ...prev.basic,
                ...(patch.basic ?? {}),
              },
            }));
          }}
        />
        {storefrontApproval.notice}
        <div className="min-w-0 bg-white">
          <div className="sticky top-0 z-20 bg-white">
            <AdminViewTabs
              label="Mục xử lý media"
              density="comfortable"
              value={activeMediaSection}
              onValueChange={scrollToMediaSection}
              items={([
                {value: "basic", label: "Thông tin", fullLabel: "Thông tin chính", part: "profile"},
                {value: "content", label: "Content", fullLabel: "Content", part: "content"},
                {value: "image", label: "Hình ảnh", fullLabel: "Hình ảnh", part: "image"},
                {value: "cover", label: "Cover", fullLabel: "Cover storefront", part: "cover"},
              ] as const).map((item, index) => ({
                value: item.value,
                label: item.label,
                accessibleLabel: `${index + 1} ${item.fullLabel}: ${mediaStatusUnknown ? "Chưa xác nhận trạng thái" : mediaWorkDone[item.part] ? "Đã hoàn tất" : mediaDirty[item.part] ? "Có thay đổi chưa lưu" : "Đã lưu, chưa hoàn tất"}`,
                indicator: mediaStatusUnknown ? "unknown" : mediaWorkDone[item.part] ? "complete" : "incomplete",
              }))}
            />
          </div>

          <div className="min-w-0 bg-white">
            {activeMediaSection === "basic" ? (
              {basicSection}
            ) : null}
            {activeMediaSection === "content" ? (
              <div ref={contentRef}>
                {mediaDraft?.productId === values.productId && <BenContentPreview draft={mediaDraft.draft} onDismiss={() => setMediaDraft(undefined)} />}
                {contentSection}
              </div>
            ) : null}
            {mediaImagesVisited || activeMediaSection === "image" || activeMediaSection === "cover" ? (
              <div ref={imageRef} hidden={activeMediaSection !== "image" && activeMediaSection !== "cover"}
                className={activeMediaSection === "image" || activeMediaSection === "cover" ? undefined : "hidden"}>
                {imageSection}
              </div>
            ) : null}
          </div>
          {mediaDoneAction(activeMediaSection === "basic" ? "profile" : activeMediaSection, "footer")}
        </div>
        <WatchSpecModal
          open={specModalOpen}
          watchId={values.watchId}
          values={values.spec}
          onClose={() => setSpecModalOpen(false)}
          onSave={replaceSpec}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <WatchEditHeader
        values={values}
        brands={brandOptions}
        inlineImage={inlineImage}
        pending={pending}
        message=""
        onSubmit={fromMediaWorkspace ? saveMediaWorkspaceDraft : onSubmit}
        onBack={handleBack}
        canReviewContent={canReviewContent}
        hideSubmit={fromMediaWorkspace}
        headerActions={isMediaMode && !isMediaProgressContext ? <><WatchMediaDailyWorkButton productId={values.productId} watchTitle={values.basic.title} sku={values.header.sku} part={activeMediaSection === "basic" ? "profile" : activeMediaSection}/>{mediaHeaderActions}</> : mediaHeaderActions}
        breadcrumbs={[
          { label: "Watches", href: returnTo },
          { label: values.basic.title || "Edit" },
        ]}
        onChange={(patch) => {
          setFormValues((prev) => ({
            ...prev,
            ...patch,
            header: {
              ...prev.header,
              ...(patch.header ?? {}),
            },
            basic: {
              ...prev.basic,
              ...(patch.basic ?? {}),
            },
          }));
        }}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          {basicSection}

          <div ref={contentRef}>{contentSection}</div>

          <WatchImageSection
            watchTitle={values.basic.title}
            storefrontSlug={values.basic.slug}
            contentReviewStatus={values.contentReviewStatus}
            productStatus={values.header.status}
            saleStage={values.basic.saleState}
            serviceStage={values.basic.serviceState}
            salePrice={values.pricing.salePrice}
            showPrice={storefrontShowPrice}
        profileCompleted={!mediaStatusUnknown && mediaWorkDone.profile}
            storefrontVisible={storefrontPublished}
        onStorefrontVisibilityChange={published => storefrontApproval.observeVisibility(values.productId, published)}
            onStorefrontSlugChange={(slug) => setFormValues((prev) => ({ ...prev, basic: { ...prev.basic, slug } }))}
            inlineImage={inlineImage}
            coverImage={values.media.coverImage}
            onCoverImageChange={handleCoverImageChange}
        onCoverDraftPendingChange={setCoverDraftPending}
            watchId={values.watchId}
            productId={values.productId}
            audienceSegment={
              detail.audienceSegment === "WOMEN" ? "WOMEN" : detail.audienceSegment === "UNISEX" ? "UNISEX" : "MEN"
            }
            entryPoint={mediaEntryPoint}
            poolImages={values.media.poolImages || []}
            galleryImages={values.media.galleryImages || []}
            imageReviewStatus={values.imageReviewStatus}
            imageReviewNote={values.imageReviewNote}
            canReviewContent={canReviewContent}
            isFormDirty={isDirty}
            openTaskCount={detail.taskSummary?.watchImage ?? 0}
            hideReviewActions={fromMediaWorkspace}
            galleryCompleted={isMediaMode && mediaWorkDone.image}
            mediaActions={mediaImageActions}
            onBeforeSubmitReview={saveBeforeReview}
            onPoolImagesChange={(items) => {
              updateMedia({
                poolImages: [...items],
              });
            }}
            onGalleryImagesChange={(items) => {
              updateMedia({
                galleryImages: [...items],
                imageCount: items.length,
              });
            }}
            onMediaImagesChange={({ galleryImages, poolImages }) => {
              updateMedia({
                galleryImages: [...galleryImages],
                poolImages: [...poolImages],
                imageCount: galleryImages.length,
              });
            }}
            onReviewStatusChange={(next) =>
              handleReviewStatusChange("image", next)
            }
            error={mediaError}
          />
        </div>

        <div className="space-y-6 xl:col-span-4">
          <WatchStateSection
            productId={values.productId}
            saleState={values.basic.saleState}
            serviceState={values.basic.serviceState}
            stockState={values.basic.stockState}
            productStatus={values.header.status}
            onChange={(patch) => {
              setFormValues((prev) => ({
                ...prev,
                header: {
                  ...prev.header,
                  ...(patch.header ?? {}),
                },
                basic: {
                  ...prev.basic,
                  ...(patch.basic ?? {}),
                },
              }));
            }}
          />

          <div data-admin-form-panel className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900">
                  Title & SKU
                </div>

                <div className="mt-1 text-xs text-slate-500">
                  Sau khi bổ sung spec cần thiết, bấm để gen lại title và SKU
                  theo rule hệ thống.
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Title hiện tại
                    </div>
                    <div className="mt-1 break-words text-sm text-slate-800">
                      {values.basic.title || "-"}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      SKU hiện tại
                    </div>
                    <div className="mt-1 text-sm text-slate-800">
                      {values.header.sku || "-"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <WatchMediaSidebar values={values.media} />
        </div>
      </div>

      <WatchSpecModal
        open={specModalOpen}
        watchId={values.watchId}
        values={values.spec}
        onClose={() => setSpecModalOpen(false)}
        onSave={replaceSpec}
      />

      <AfterSaveDialog
        open={afterSaveOpen}
        detailHref={`/admin/watches/${values.productId}?returnTo=${encodeURIComponent(
          returnTo,
        )}`}
        fallbackBackHref={returnTo}
        title={
          afterSaveMode === "submitImage"
            ? "Đã lưu hình ảnh"
            : afterSaveMode === "submitBoth"
              ? "Đã lưu nội dung và hình ảnh"
              : afterSaveMode === "submitContent"
                ? "Đã lưu nội dung"
                : afterSaveMode === "continueContent"
                  ? "Đã lưu hình ảnh"
                  : "Đã lưu thành công"
        }
        message={
          afterSaveMode === "submitImage"
            ? "Hình ảnh đã được cập nhật. Bạn có muốn gửi duyệt hình ảnh luôn không?"
            : afterSaveMode === "submitBoth"
              ? "Nội dung và hình ảnh đã sẵn sàng. Bạn có muốn gửi duyệt cả hai luôn không?"
              : afterSaveMode === "submitContent"
                ? "Nội dung đã sẵn sàng. Bạn có muốn gửi duyệt nội dung luôn không?"
                : afterSaveMode === "continueContent"
                  ? "Bạn mới cập nhật hình ảnh nhưng chưa có nội dung bán hàng. Bạn có muốn thao tác tiếp phần content không?"
                  : "Bạn muốn tiếp tục chỉnh sửa hay điều hướng sang màn hình khác?"
        }
        continueLabel={
          afterSaveMode === "submitBoth"
            ? "Gửi duyệt cả hai"
            : afterSaveMode === "submitContent" ||
                afterSaveMode === "submitImage"
              ? "Gửi duyệt"
              : afterSaveMode === "continueContent"
                ? "Soạn content"
                : "Chỉnh tiếp"
        }
        continueIcon={
          afterSaveMode === "submitContent" ||
          afterSaveMode === "submitImage" ||
          afterSaveMode === "submitBoth"
            ? "send"
            : "edit"
        }
        onContinue={async () => {
          if (
            afterSaveMode === "submitContent" ||
            afterSaveMode === "submitImage" ||
            afterSaveMode === "submitBoth"
          ) {
            await submitReviewByMode();
            setAfterSaveOpen(false);
            return;
          }

          if (afterSaveMode === "continueContent") {
            setAfterSaveOpen(false);

            window.setTimeout(() => {
              contentRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }, 120);

            return;
          }

          setAfterSaveOpen(false);
        }}
      />
    </div>
  );
}
