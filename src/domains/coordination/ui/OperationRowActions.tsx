"use client";
import { MoreHorizontal, ExternalLink, Play, Check, RotateCcw } from "lucide-react";
import { useRef } from "react";
import { AdminRowActionMenu } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import { OpenTargetAction, isOpenTargetTransition, type TaskItemQueueItem } from "@/domains/task/ui/task-work/QueueWorkQueue";
import { manualTransitionActionLabel } from "@/domains/task/ui/task-work/manual-transition-feedback";
import type { CoordinationFlowListItemDTO } from "../server/coordination-dashboard.types";

/** Editor launchers stay mounted so closing the menu never discards editor state. */
export function OperationRowActions({ item, actions, status, disabled, onActivate, onReloadRequested, onTransitionApplied, onAction, iconOnly = false, onOpen }: {
  iconOnly?: boolean;
  onOpen?: () => void;
  item: CoordinationFlowListItemDTO;
  actions: CoordinationFlowListItemDTO["manualTransitions"];
  status: React.ReactNode;
  disabled: boolean;
  onActivate: () => void;
  onReloadRequested?: () => void | Promise<void>;
  onTransitionApplied: NonNullable<React.ComponentProps<typeof OpenTargetAction>["onTransitionApplied"]>;
  onAction: (action: CoordinationFlowListItemDTO["manualTransitions"][number]) => void;
}) {
  const launchers = useRef(new Map<string, () => void>());
  return <>
    {actions.filter(isOpenTargetTransition).map(action => <OpenTargetAction key={action.actionKey}
      showIcon={false} className="hidden" queueItem={item as TaskItemQueueItem} transition={action}
      triggerRef={activate => { if (activate) launchers.current.set(action.actionKey, activate); else launchers.current.delete(action.actionKey); }}
      onActivate={onActivate} onRefreshRequested={onReloadRequested} onTransitionApplied={onTransitionApplied} />)}
    <AdminRowActionMenu iconOnly={iconOnly} triggerIcon={iconOnly ? <MoreHorizontal className="h-4 w-4" /> : undefined} label={`Xử lý: ${item.preview.title || item.preview.ref || "Media"}`} status={status} disabled={disabled}
      actions={[...(onOpen ? [{key: "preview", label: "Xem nhanh", icon: <ExternalLink className="h-4 w-4" />, onSelect: onOpen}] : []), ...actions.map(action => ({ icon: isOpenTargetTransition(action) ? <ExternalLink className="h-4 w-4" /> : /return|reject|recall/i.test(action.actionKey) ? <RotateCcw className="h-4 w-4" /> : /done|approv|complet/i.test(action.actionKey) ? <Check className="h-4 w-4" /> : <Play className="h-4 w-4" />, key: action.actionKey, label: manualTransitionActionLabel(action), onSelect: () => {
        if (isOpenTargetTransition(action)) launchers.current.get(action.actionKey)?.(); else onAction(action);
      } }))]} />
  </>;
}
