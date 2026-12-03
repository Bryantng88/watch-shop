import { VisualStatusSignal } from "@/domains/shared/ui/signals/VisualStatusSignal";
import { operationalStagePresentation } from "@/domains/shared/ui/signals/operational-stage-presentation";
import { TECHNICAL_LIST_STAGES, type TechnicalIssueListStage } from "../shared/technical-issue-list";

export function TechnicalIssueStageSignal({ stage }: { stage: TechnicalIssueListStage }) {
  return <VisualStatusSignal variant="dot" label={TECHNICAL_LIST_STAGES.find(item => item.key === stage)?.label ?? stage} tone={operationalStagePresentation(stage).tone} />;
}
