"use client";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useEffect, useMemo, useState, useTransition } from "react";
import type {
  BusinessEventCatalogItem,
} from "@/domains/event/server/business-event-catalog.service";
import type {
  BlueprintCapability,
  BlueprintEventBindingAuditItem,
  BlueprintExperience,
  BlueprintLibraryItem,
  BlueprintPublishedVersion,
  BlueprintWorkspaceDefinition,
} from "@/domains/blueprint/server";
import {
  listOperationalBlueprintTemplates,
  validateOperationalBlueprintContract,
  type OperationalBlueprintContract,
  type OperationalBlueprintTemplate,
} from "@/domains/blueprint/shared/operational-blueprint";
import { buildStarterOperationalBlueprintContract } from "@/domains/blueprint/shared/operation-authoring";
import { MANUAL_WORKSPACE_PROVISIONING } from "@/domains/blueprint/shared/workspace-provisioning";
import type {
  WorkflowDefinition,
  WorkflowDefinitionDraft,
  WorkflowStateDefinition,
  WorkflowTransitionDefinition,
} from "@/domains/workflow-definition/server";
import { normalizeWorkspaceCapabilities } from "@/domains/blueprint/shared/workspace-capabilities";
import { OperationAdapterBindings } from "./OperationAdapterBindings";
import { OperationModelAuthoringPanel } from "./OperationModelAuthoringPanel";
import { OperationModelWizard } from "./OperationModelWizard";
import { OperationPublishPlan } from "./OperationPublishPlan";
import { OperationSpaceCreationPlan } from "./OperationSpaceCreationPlan";
import { OperationWorkspaceMap } from "./OperationWorkspaceMap";

type Props = {
  blueprints: BlueprintLibraryItem[];
  businessEvents: BusinessEventCatalogItem[];
  eventBindingAudit: BlueprintEventBindingAuditItem[];
  initialDrafts: WorkflowDefinitionDraft[];
  initialPublishedVersions: BlueprintPublishedVersion[];
};

type DetailTab =
  | "purpose"
  | "workspace"
  | "capabilities"
  | "workflow"
  | "operation"
  | "developer";

type OperationInspectTab =
  | "workspace-plan"
  | "adapter"
  | "version"
  | "model"
  | "json";

function triggerTone(triggerType: string) {
  if (triggerType === "MANUAL") return "border-sky-200 bg-sky-50 text-sky-700";
  if (triggerType === "EVENT") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (triggerType === "CONDITION") return "border-amber-200 bg-amber-50 text-amber-700";

  return "border-slate-200 bg-slate-50 text-slate-700";
}

function validationTone(valid: boolean) {
  return valid
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-rose-200 bg-rose-50 text-rose-700";
}

function capabilityTone(status: BlueprintCapability["status"]) {
  return status === "ACTIVE"
    ? "border-slate-900 bg-slate-950 text-white"
    : "border-slate-200 bg-slate-50 text-slate-600";
}

function capabilityStatusLabel(status: BlueprintCapability["status"]) {
  return status === "ACTIVE" ? "Đang bật" : "Sau này";
}

function draftStatusLabel(status: WorkflowDefinitionDraft["status"]) {
  if (status === "VALIDATED") return "Đã validate";
  if (status === "ARCHIVED") return "Đã lưu trữ";
  return "Draft";
}

function fmtJson(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function eventStatusTone(status: string) {
  if (status === "ACTIVE") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "DEPRECATED") return "border-rose-200 bg-rose-50 text-rose-700";

  return "border-amber-200 bg-amber-50 text-amber-700";
}

function actionKeyFromLabel(label: string | null | undefined, index: number) {
  const key = String(label ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return key || `manual-action-${index + 1}`;
}

function parseJson(value: string) {
  try {
    return { ok: true as const, value: JSON.parse(value), error: "" };
  } catch (error: unknown) {
    return {
      ok: false as const,
      value: null,
      error: error instanceof Error ? error.message : "JSON không hợp lệ",
    };
  }
}

function parseOperationJson(value: string) {
  const parsed = parseJson(value);
  if (!parsed.ok) return parsed;
  if (parsed.value === null) {
    return { ok: true as const, value: null, error: "" };
  }
  if (typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return {
      ok: false as const,
      value: null,
      error: "Operation JSON must be an object or null.",
    };
  }

  return {
    ok: true as const,
    value: parsed.value as OperationalBlueprintContract,
    error: "",
  };
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function workflowCounts(definition: WorkflowDefinition | null) {
  const transitions = definition?.transitions ?? [];

  return {
    states: definition?.states.length ?? 0,
    transitions: transitions.length,
    manual: transitions.filter((item) => item.triggerType === "MANUAL").length,
    event: transitions.filter((item) => item.triggerType === "EVENT").length,
    condition: transitions.filter((item) => item.triggerType === "CONDITION").length,
  };
}

function workflowSummary(definition: WorkflowDefinition | null) {
  const counts = workflowCounts(definition);

  if (!definition) return "Chưa gắn capability Workflow.";

  return [
    `${counts.states} bước trạng thái`,
    `${counts.transitions} cách chuyển việc`,
    `${counts.manual} thao tác thủ công`,
    `${counts.event} trigger BusinessEvent`,
    `${counts.condition} điều kiện`,
  ].join(", ");
}

function draftExperience(
  draft: WorkflowDefinitionDraft,
  sourceBlueprint: BlueprintLibraryItem | null,
): BlueprintExperience {
  if (draft.blueprintJson) {
    const fallback = draftExperience(
      { ...draft, blueprintJson: null },
      sourceBlueprint,
    );

    return {
      ...fallback,
      purpose: draft.blueprintJson.purpose,
      ownerLabel: draft.blueprintJson.ownerLabel,
      typicalUsage: draft.blueprintJson.typicalUsage,
      expectedResult: draft.blueprintJson.expectedResult,
      workspaceType: draft.blueprintJson.workspaceDefinition.workspaceType,
      workspacePreview: {
        ...fallback.workspacePreview,
        workspaceType: draft.blueprintJson.workspaceDefinition.workspaceType,
        itemLabel: draft.blueprintJson.workspaceDefinition.itemLabel,
      },
    };
  }

  const name = draft.name || draft.definitionJson.title || "Blueprint Draft";
  const workspaceType = sourceBlueprint?.experience.workspaceType ?? `${name} Workspace`;

  return {
    purpose:
      draft.description ||
      sourceBlueprint?.experience.purpose ||
      "Thiết kế một cách vận hành chuẩn cho Workspace trong tương lai.",
    ownerLabel: "System Admin",
    typicalUsage:
      sourceBlueprint?.experience.typicalUsage ||
      "Dùng khi đang định nghĩa operating model trước khi Blueprint sẵn sàng để tạo Workspace.",
    expectedResult:
      sourceBlueprint?.experience.expectedResult ||
      "Một Blueprint draft đã validate, sau này có thể trở thành lựa chọn tạo Workspace.",
    workspaceType,
    workspacePreview: {
      workspaceType,
      itemLabel: `${name} Items`,
      activityLabel: "Lịch sử Activity",
      discussionLabel: "Discussion",
      steps: [
        "Admin chọn hoặc tạo Blueprint draft này.",
        "Admin chỉnh capability Workflow và validate định nghĩa.",
        "Bước publish/version trong tương lai sẽ làm Blueprint sẵn sàng để tạo Workspace.",
        "Runtime của Workspace vẫn bắt đầu sau đó trên Item, không chạy trong Blueprint.",
      ],
    },
    capabilities: [
      {
        key: "workflow",
        label: "Workflow",
        status: "ACTIVE",
        description: "Định nghĩa các bước trạng thái và cách Item di chuyển sau khi Workspace được tạo.",
        summary: workflowSummary(draft.definitionJson),
      },
      {
        key: "permissions",
        label: "Permissions",
        status: "FUTURE",
        description: "Sau này dùng để định nghĩa ai được xem, tham gia và thao tác trong Workspace.",
        summary: null,
      },
      {
        key: "notifications",
        label: "Notifications",
        status: "FUTURE",
        description: "Sau này dùng để thông báo khi Workspace có thay đổi quan trọng.",
        summary: null,
      },
      {
        key: "automation",
        label: "Automation",
        status: "FUTURE",
        description: "Sau này dùng để định nghĩa phản ứng tự động khi platform có automation engine.",
        summary: null,
      },
      {
        key: "layout",
        label: "Layout",
        status: "FUTURE",
        description: "Sau này dùng để định nghĩa cách operator nhìn và tổ chức thông tin trong Workspace.",
        summary: null,
      },
      {
        key: "metrics",
        label: "Metrics",
        status: "FUTURE",
        description: "Sau này dùng để định nghĩa các chỉ số admin cần đo cho loại Workspace này.",
        summary: null,
      },
    ],
  };
}

function draftWorkspaceDefinition(
  draft: WorkflowDefinitionDraft,
  experience: BlueprintExperience,
): BlueprintWorkspaceDefinition {
  if (draft.blueprintJson?.workspaceDefinition) {
    return draft.blueprintJson.workspaceDefinition;
  }

  return {
    defaultName: experience.workspaceType,
    defaultDescription:
      draft.description ||
      `Workspace được tạo từ Blueprint draft ${draft.name}.`,
    workspaceType: experience.workspaceType,
    itemLabel: experience.workspacePreview.itemLabel,
    defaultView: "items",
    enabledCapabilities: {
      workflow: true,
      items: true,
      activity: true,
      discussion: true,
      attachments: false,
      checklist: false,
      dueDate: false,
      assignee: false,
      priority: true,
    },
    provisioning: MANUAL_WORKSPACE_PROVISIONING,
    eventBindings: [],
    instantiationNotes:
      "Ở V1, Workspace Definition của draft được derive và chưa publish cho runtime.",
  };
}

function draftBlueprintJson(
  draft: WorkflowDefinitionDraft,
  experience: BlueprintExperience,
  workspaceDefinition: BlueprintWorkspaceDefinition,
) {
  return (
    draft.blueprintJson ?? {
      purpose: experience.purpose,
      businessContext: "DRAFT",
      typicalUsage: experience.typicalUsage,
      expectedResult: experience.expectedResult,
      ownerLabel: experience.ownerLabel,
      workspaceDefinition,
      operation: null,
    }
  );
}

function workspaceCapabilityCards(
  workspaceDefinition: BlueprintWorkspaceDefinition,
): BlueprintCapability[] {
  const capabilities = normalizeWorkspaceCapabilities(
    workspaceDefinition.enabledCapabilities,
  );

  return [
    {
      key: "workflow",
      label: "Workflow",
      status: capabilities.workflow ? "ACTIVE" : "FUTURE",
      description: "Đưa Item đi qua các bước vận hành của Workspace.",
      summary: capabilities.workflow ? "Đang bật cho Item runtime." : null,
    },
    {
      key: "items",
      label: "Items",
      status: capabilities.items ? "ACTIVE" : "FUTURE",
      description: `Người dùng quản lý ${workspaceDefinition.itemLabel} trong Workspace này.`,
      summary: capabilities.items ? "Đối tượng cốt lõi của Workspace." : null,
    },
    {
      key: "activity",
      label: "Activity",
      status: capabilities.activity ? "ACTIVE" : "FUTURE",
      description: "Ghi nhận lịch sử quan trọng từ Item và các bước di chuyển của Workflow.",
      summary: capabilities.activity ? "Hiển thị trong lịch sử Workspace." : null,
    },
    {
      key: "discussion",
      label: "Discussion",
      status: capabilities.discussion ? "ACTIVE" : "FUTURE",
      description: "Giữ trao đổi cộng tác xoay quanh công việc trong Workspace.",
      summary: capabilities.discussion ? "Đang bật cho cộng tác." : null,
    },
    {
      key: "attachments",
      label: "Attachments",
      status: capabilities.attachments ? "ACTIVE" : "FUTURE",
      description: "Sau này dùng để quản lý file trong công việc của Workspace.",
      summary: null,
    },
    {
      key: "checklist",
      label: "Checklist",
      status: capabilities.checklist ? "ACTIVE" : "FUTURE",
      description: "Sau này dùng cho các bước checklist lặp lại trong Workspace.",
      summary: null,
    },
    {
      key: "dueDate",
      label: "Due Date",
      status: capabilities.dueDate ? "ACTIVE" : "FUTURE",
      description: "Sau này dùng để định nghĩa thời hạn kỳ vọng cho Workspace hoặc Item.",
      summary: null,
    },
    {
      key: "assignee",
      label: "Assignee",
      status: capabilities.assignee ? "ACTIVE" : "FUTURE",
      description: "Sau này dùng để gán trách nhiệm ở mức chi tiết hơn trong Workspace.",
      summary: null,
    },
    {
      key: "priority",
      label: "Priority",
      status: capabilities.priority ? "ACTIVE" : "FUTURE",
      description: "Đánh dấu mức quan trọng khi tạo và theo dõi Workspace.",
      summary: capabilities.priority ? "Có thể dùng priority mặc định khi tạo." : null,
    },
  ];
}

function summarizeDiff(
  draft: WorkflowDefinitionDraft | null,
  source: WorkflowDefinition | null,
) {
  if (!draft || !source) return ["Chưa chọn definition gốc từ registry."];

  const definition = draft.definitionJson;
  const diffs: string[] = [];

  if (definition.title !== source.title) diffs.push("Tiêu đề đã thay đổi.");
  if (definition.description !== source.description) diffs.push("Mô tả đã thay đổi.");
  if (definition.initialState !== source.initialState) diffs.push("Bước khởi tạo đã thay đổi.");
  if (definition.states.length !== source.states.length) {
    diffs.push(`Số bước trạng thái ${source.states.length} -> ${definition.states.length}.`);
  }
  if (definition.transitions.length !== source.transitions.length) {
    diffs.push(
      `Số cách chuyển việc ${source.transitions.length} -> ${definition.transitions.length}.`,
    );
  }

  return diffs.length ? diffs : ["Chưa thấy khác biệt nhẹ nào."];
}

function TriggerSummary({ definition }: { definition: WorkflowDefinition | null }) {
  const counts = workflowCounts(definition);

  return (
    <div className="flex flex-wrap gap-2">
      <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${triggerTone("MANUAL")}`}>
        Thao tác thủ công {counts.manual}
      </span>
      <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${triggerTone("EVENT")}`}>
        BusinessEvent {counts.event}
      </span>
      <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${triggerTone("CONDITION")}`}>
        Điều kiện {counts.condition}
      </span>
    </div>
  );
}

function OperationModelPanel({
  operation,
  validation,
}: {
  operation: OperationalBlueprintContract | null;
  validation: ReturnType<typeof validateOperationalBlueprintContract>;
}) {
  if (!operation) {
    return (
      <div className="border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        Draft này chưa có mô hình vận hành. Hãy chọn template hoặc dựng model
        đầu tiên ở panel bên phải.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 bg-slate-50 p-3">
        <div className="text-xs font-semibold uppercase text-slate-500">
          Thông tin xem trước
        </div>
        <div className="mt-1 text-sm text-slate-600">
          Khu bên trái chỉ hiển thị model hiện tại. Không chỉnh dữ liệu ở đây.
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-5">
        {[
          ["Object", operation.objectTypes.length],
          ["Workspace", operation.workspaceRoles.length],
          ["Event route", operation.eventRoutes.length],
          ["Action", operation.actions.length],
          ["Projection", operation.projectionSubscriptions.length],
        ].map(([label, value]) => (
          <div key={label} className="border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-medium text-slate-500">{label}</div>
            <div className="mt-1 text-lg font-semibold text-slate-950">
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="border border-slate-200 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {operation.key} v{operation.version}
            </h3>
            <p className="mt-1 text-sm text-slate-600">{operation.summary}</p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${validationTone(validation.ok)}`}
          >
            {validation.ok ? "Hợp lệ" : `${validation.errors.length} lỗi`}
          </span>
        </div>
        {validation.issueCount ? (
          <div className="mt-3 space-y-1 text-xs">
            {[...validation.errors, ...validation.warnings].map((item) => (
              <div
                key={`${item.code}:${item.path}:${item.message}`}
                className={item.severity === "error" ? "text-rose-700" : "text-amber-700"}
              >
                {operationValidationMessage(item.code)}
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 text-xs text-slate-500">
            Không còn lỗi cấu trúc đang chặn.
          </div>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="border border-slate-200 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Vai trò Workspace</h3>
          <div className="mt-3 space-y-2">
            {operation.workspaceRoles.map((role) => (
              <div key={role.key} className="border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-950">{role.label}</div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {operationCardinalityLabel(role.cardinality)}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">{role.key}</div>
                <div className="mt-2 text-slate-600">{role.description}</div>
                <div className="mt-2 flex flex-wrap gap-1 text-[11px]">
                  {role.identityTargetType ? (
                    <span className="border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700">
                      định danh: {role.identityTargetType}
                    </span>
                  ) : null}
                  {role.itemTargetTypes.map((targetType) => (
                    <span
                      key={`${role.key}:${targetType}`}
                      className="border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700"
                    >
                      item: {targetType}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-slate-200 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Event đưa việc vào Workspace</h3>
          <div className="mt-3 space-y-2">
            {operation.eventRoutes.map((route) => (
              <div
                key={`${route.eventKey}:${route.targetType}`}
                className="border border-slate-200 p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-950">{route.eventKey}</div>
                  <span className="rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    {operationEffectLabel(route.effect)}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {route.targetType} {"->"} {route.workspaceRole}
                </div>
                <div className="mt-2 text-slate-600">{route.description}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="border border-slate-200 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Action</h3>
          <div className="mt-3 space-y-2">
            {operation.actions.map((action) => (
              <div key={action.key} className="border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-950">{action.label}</div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {action.workspaceRole} / {action.targetType}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">{action.command}</div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {action.fields.map((field) => (
                    <span
                      key={`${action.key}:${field.key}`}
                      className="border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      {field.label} ({field.kind}{field.required ? ", bắt buộc" : ""})
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {action.emits.map((eventKey) => (
                    <span
                      key={`${action.key}:${eventKey}`}
                      className="border border-blue-100 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                    >
                      phát event {eventKey}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Workflow thuộc Workspace</h3>
            <div className="mt-3 space-y-2">
              {operation.workflows.map((workflow) => (
                <div key={workflow.key} className="border border-slate-200 p-3 text-sm">
                  <div className="font-semibold text-slate-950">{workflow.key}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {workflow.workspaceRole} quản lý {workflow.states.join(", ")}
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    {workflow.transitions.map((transition) => (
                      <div key={`${workflow.key}:${transition.from}:${transition.to}`}>
                        {transition.from} {"->"} {transition.to} bằng {transition.actionKey}, phát {transition.eventKey}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Projection cần làm mới</h3>
            <div className="mt-3 space-y-2">
              {operation.projectionSubscriptions.map((subscription) => (
                <div key={subscription.projectionKey} className="border border-slate-200 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-950">
                      {subscription.projectionKey}
                    </div>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      Object: {subscription.resolvesToTargetType}
                    </span>
                  </div>
                  <div className="mt-2 text-slate-600">{subscription.description}</div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {subscription.eventKeys.map((eventKey) => (
                      <span
                        key={`${subscription.projectionKey}:${eventKey}`}
                        className="border border-blue-100 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                      >
                        {eventKey}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function operationCardinalityLabel(value: string) {
  if (value === "SINGLE_PER_ACTIVE_CYCLE") return "Tạo sẵn";
  if (value === "ONE_PER_BUSINESS_OBJECT") return "Tạo theo object";
  if (value === "MANY_PER_ACTIVE_CYCLE") return "Tạo thủ công";
  return value;
}

function operationEffectLabel(value: string) {
  if (value === "CREATE_WORKSPACE") return "Tạo Workspace";
  if (value === "BIND_ITEM") return "Đưa item vào";
  if (value === "MOVE_ITEM") return "Chuyển item";
  if (value === "WRITE_ACTIVITY") return "Ghi hoạt động";
  return value;
}

function operationValidationMessage(code: string) {
  if (code === "missing_object_type") return "Chưa có business object.";
  if (code === "missing_workspace_role") return "Thiếu vai trò Workspace.";
  if (code === "missing_core_flow") return "Chưa có luồng Workspace.";
  if (code === "unknown_object_target") return "Có loại object chưa khai báo.";
  if (code === "unrepresented_object_target") return "Object chưa được Workspace nào dùng.";
  if (code === "missing_action") return "Workflow đang trỏ tới action chưa tồn tại.";
  if (code === "duplicate_key") return "Có mã bị trùng.";
  return "Cần kiểm tra lại model vận hành.";
}

function BlueprintList({
  blueprints,
  selectedKey,
  onSelect,
  onDuplicate,
  busy,
}: {
  blueprints: BlueprintLibraryItem[];
  selectedKey: string;
  onSelect: (key: string) => void;
  onDuplicate: (key: string) => void;
  busy: boolean;
}) {
  return (
    <div className="grid gap-2.5 p-2">
      {blueprints.map((blueprint) => {
        const selected = selectedKey === blueprint.key;
        const valid = Boolean(blueprint.workflow.validation?.valid);
        const operationValid = blueprint.operation
          ? Boolean(blueprint.operationValidation?.ok)
          : null;

        return (
          <div
            key={blueprint.key}
            className={`rounded-xl border bg-white p-3.5 transition ${
              selected
                ? "border-violet-200 bg-gradient-to-br from-white to-violet-50/70 shadow-[inset_3px_0_0_#5b43f1]"
                : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/50"
            }`}
          >
            <AdminButton variant="contextual"
              type="button"
              onClick={() => onSelect(blueprint.key)}
              className="block w-full text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-950">
                    {blueprint.name}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {blueprint.businessContext} / {blueprint.key}
                  </div>
                  <div className="mt-2 text-xs text-slate-600">
                    {blueprint.experience.workspaceType}
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${validationTone(valid)}`}
                >
                  {valid ? "Hợp lệ" : "Có lỗi"}
                </span>
              </div>
              {operationValid !== null ? (
                <div className="mt-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${validationTone(operationValid)}`}
                  >
                    Mô hình vận hành {operationValid ? "hợp lệ" : "cần sửa"}
                  </span>
                </div>
              ) : null}
            </AdminButton>
            <AdminButton variant="secondary" density="compact"
              type="button"
              onClick={() => onDuplicate(blueprint.workflow.workflowKey ?? "")}
              disabled={busy || !blueprint.workflow.workflowKey}
              className="mt-3 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
            >
              Nhân bản thành Draft
            </AdminButton>
          </div>
        );
      })}
    </div>
  );
}

function DraftList({
  drafts,
  selectedId,
  onSelect,
}: {
  drafts: WorkflowDefinitionDraft[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="grid gap-2.5 p-2">
      {drafts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-4 text-sm text-slate-500">
          Chưa có Blueprint draft.
        </div>
      ) : null}

      {drafts.map((draft) => {
        const selected = selectedId === draft.id;
        const valid = Boolean(draft.validationJson?.valid);

        return (
          <AdminButton variant="contextual"
            key={draft.id}
            type="button"
            onClick={() => onSelect(draft.id)}
            className={`block w-full rounded-xl border p-3.5 text-left transition ${
              selected
                ? "border-violet-200 bg-gradient-to-br from-white to-violet-50/70 shadow-[inset_3px_0_0_#5b43f1]"
                : "border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/50"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-950">
                  {draft.name}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{draft.key}</div>
                <div className="mt-2 text-xs text-slate-600">
                  {draft.definitionJson.title || "Blueprint draft cho Workspace"}
                </div>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                  draft.status === "ARCHIVED"
                    ? "border-slate-200 bg-slate-100 text-slate-600"
                    : validationTone(valid)
                }`}
              >
                {draftStatusLabel(draft.status)}
              </span>
            </div>
          </AdminButton>
        );
      })}
    </div>
  );
}

export default function WorkflowAdminClient({
  blueprints,
  businessEvents,
  eventBindingAudit,
  initialDrafts,
  initialPublishedVersions,
}: Props) {
  const registryBlueprints = useMemo(
    () => blueprints.filter((blueprint) => blueprint.source === "REGISTRY"),
    [blueprints],
  );
  const operationTemplates = useMemo(
    () => listOperationalBlueprintTemplates(),
    [],
  );
  const [drafts, setDrafts] = useState(initialDrafts);
  const [publishedVersions, setPublishedVersions] = useState(
    initialPublishedVersions,
  );
  const [selectedBlueprintKey, setSelectedBlueprintKey] = useState(
    registryBlueprints[0]?.key ?? "",
  );
  const [selectedDraftId, setSelectedDraftId] = useState(initialDrafts[0]?.id ?? "");
  const [editorText, setEditorText] = useState(
    initialDrafts[0] ? fmtJson(initialDrafts[0].definitionJson) : "",
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [creatingSpaceVersionId, setCreatingSpaceVersionId] = useState("");
  const [spaceCreationNotice, setSpaceCreationNotice] = useState("");
  const [spaceRuntimeTaskId, setSpaceRuntimeTaskId] = useState("");
  const [detailTab, setDetailTab] = useState<DetailTab>("purpose");
  const [operationInspectTab, setOperationInspectTab] =
    useState<OperationInspectTab>("model");
  const [operationEditorText, setOperationEditorText] = useState("null");
  const [, startTransition] = useTransition();

  const selectedBlueprint = useMemo(
    () =>
      registryBlueprints.find((item) => item.key === selectedBlueprintKey) ??
      registryBlueprints[0] ??
      null,
    [selectedBlueprintKey, registryBlueprints],
  );
  const selectedDraft = useMemo(
    () => drafts.find((draft) => draft.id === selectedDraftId) ?? null,
    [drafts, selectedDraftId],
  );
  const sourceBlueprint = useMemo(() => {
    if (!selectedDraft?.sourceRegistryKey) return null;

    return (
      registryBlueprints.find(
        (item) =>
          item.key === selectedDraft.sourceRegistryKey ||
          item.workflow.workflowKey === selectedDraft.sourceRegistryKey,
      ) ?? null
    );
  }, [selectedDraft, registryBlueprints]);
  const sourceDefinition = sourceBlueprint?.workflow.definition ?? null;
  const parsedEditor = useMemo(() => parseJson(editorText), [editorText]);
  const detailDefinition = selectedDraft
    ? selectedDraft.definitionJson
    : selectedBlueprint?.workflow.definition ?? null;
  const detailExperience = selectedDraft
    ? draftExperience(selectedDraft, sourceBlueprint)
    : selectedBlueprint?.experience ?? null;
  const detailWorkspaceDefinition =
    selectedDraft && detailExperience
      ? draftWorkspaceDefinition(selectedDraft, detailExperience)
      : selectedBlueprint?.workspaceDefinition ?? null;
  const detailBlueprintJson =
    selectedDraft && detailExperience && detailWorkspaceDefinition
      ? draftBlueprintJson(
          selectedDraft,
          detailExperience,
          detailWorkspaceDefinition,
        )
      : null;
  const detailOperation =
    selectedDraft
      ? detailBlueprintJson?.operation ?? null
      : selectedBlueprint?.operation ?? null;
  const operationValidation = selectedDraft
    ? validateOperationalBlueprintContract(detailOperation)
    : selectedBlueprint?.operationValidation ??
      validateOperationalBlueprintContract(detailOperation);
  const parsedOperationEditor = useMemo(
    () => parseOperationJson(operationEditorText),
    [operationEditorText],
  );
  const detailTitle = selectedDraft
    ? selectedDraft.name
    : selectedBlueprint?.name ?? "Blueprint";
  const detailKey = selectedDraft
    ? selectedDraft.key
    : selectedBlueprint?.key ?? "";
  const detailStatus = selectedDraft
    ? draftStatusLabel(selectedDraft.status)
    : selectedBlueprint?.workflow.validation?.valid
      ? "Registry hợp lệ"
      : "Registry có lỗi";
  const counts = workflowCounts(detailDefinition);
  const validRegistryCount = registryBlueprints.filter(
    (blueprint) => blueprint.workflow.validation?.valid,
  ).length;
  const validDraftCount = drafts.filter((draft) => draft.validationJson?.valid).length;
  const operationBlueprintCount =
    registryBlueprints.filter((blueprint) => blueprint.operation).length +
    drafts.filter((draft) => draft.blueprintJson?.operation).length;
  const eventKeys = new Set(businessEvents.map((event) => event.eventKey));
  const activeEventBindingCount = eventBindingAudit.filter(
    (item) => item.status === "ACTIVE",
  ).length;
  const eventBindingConflictCount = eventBindingAudit.filter(
    (item) => item.hasConflict,
  ).length;
  const detailPublishedVersions = useMemo(
    () =>
      publishedVersions
        .filter((version) => version.blueprintKey === detailKey)
        .sort((a, b) => b.version - a.version),
    [publishedVersions, detailKey],
  );

  useEffect(() => {
    setOperationEditorText(fmtJson(detailOperation));
  }, [detailOperation, selectedDraftId, selectedBlueprintKey]);

  function replaceDraft(next: WorkflowDefinitionDraft) {
    setDrafts((current) => {
      const index = current.findIndex((draft) => draft.id === next.id);
      if (index < 0) return [next, ...current];

      const copy = [...current];
      copy[index] = next;
      return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
    setSelectedDraftId(next.id);
    setEditorText(fmtJson(next.definitionJson));
    setDetailTab("purpose");
  }

  async function createDraft(sourceRegistryKey?: string) {
    setBusyKey(sourceRegistryKey ? `duplicate:${sourceRegistryKey}` : "create");
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/system/workflows/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceRegistryKey: sourceRegistryKey ?? null }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Không thể tạo draft");
      }

      replaceDraft(data.draft);
      setMessage("Đã tạo Blueprint draft.");
    } catch (err: unknown) {
      setError(errorMessage(err, "Không thể tạo draft"));
    } finally {
      setBusyKey("");
    }
  }

  async function saveDraft(validateOnly = false) {
    if (!selectedDraft) return;
    if (!parsedEditor.ok) {
      setError(parsedEditor.error);
      return;
    }

    setBusyKey(validateOnly ? "validate" : "save");
    setError("");
    setMessage("");

    try {
      const definitionJson = parsedEditor.ok
        ? parsedEditor.value
        : selectedDraft.definitionJson;
      const response = await fetch(
        `/api/admin/system/workflows/drafts/${selectedDraft.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: selectedDraft.key,
            name: selectedDraft.name,
            description: selectedDraft.description,
            blueprintJson: selectedDraft.blueprintJson,
            definitionJson,
          }),
        },
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Không thể lưu draft");
      }

      replaceDraft(data.draft);
      setMessage(validateOnly ? "Blueprint draft đã validate." : "Blueprint draft đã lưu và validate.");
    } catch (err: unknown) {
      setError(errorMessage(err, "Không thể lưu draft"));
    } finally {
      setBusyKey("");
    }
  }

  async function archiveDraft() {
    if (!selectedDraft) return;
    setBusyKey("archive");
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/system/workflows/drafts/${selectedDraft.id}`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Không thể lưu trữ draft");
      }

      replaceDraft(data.draft);
      setMessage("Blueprint draft đã lưu trữ.");
    } catch (err: unknown) {
      setError(errorMessage(err, "Không thể lưu trữ draft"));
    } finally {
      setBusyKey("");
    }
  }

  function patchSelectedDraft(
    patch: Partial<WorkflowDefinitionDraft>,
  ) {
    if (!selectedDraft) return;

    const next: WorkflowDefinitionDraft = {
      ...selectedDraft,
      ...patch,
      updatedAt: new Date().toISOString(),
    };

    setDrafts((current) =>
      current.map((draft) => (draft.id === selectedDraft.id ? next : draft)),
    );
    setEditorText(fmtJson(next.definitionJson));
  }

  function patchDefinition(patch: Partial<WorkflowDefinition>) {
    if (!selectedDraft) return;

    patchSelectedDraft({
      definitionJson: {
        ...selectedDraft.definitionJson,
        ...patch,
      },
    });
  }

  function patchBlueprintJson(
    patch: Partial<NonNullable<WorkflowDefinitionDraft["blueprintJson"]>>,
  ) {
    if (!selectedDraft || !detailBlueprintJson) return;

    patchSelectedDraft({
      blueprintJson: {
        ...detailBlueprintJson,
        ...patch,
      },
    });
  }

  async function publishDraft() {
    if (!selectedDraft) return;
    if (!parsedEditor.ok) {
      setError(parsedEditor.error);
      return;
    }

    setBusyKey("publish");
    setError("");
    setMessage("");
    setSpaceCreationNotice("");
    setSpaceRuntimeTaskId("");

    try {
      const definitionJson = parsedEditor.ok
        ? parsedEditor.value
        : selectedDraft.definitionJson;
      const saveResponse = await fetch(
        `/api/admin/system/workflows/drafts/${selectedDraft.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: selectedDraft.key,
            name: selectedDraft.name,
            description: selectedDraft.description,
            blueprintJson: selectedDraft.blueprintJson,
            definitionJson,
          }),
        },
      );
      const saveData = await saveResponse.json().catch(() => ({}));

      if (!saveResponse.ok || !saveData?.ok) {
        throw new Error(saveData?.error || "Khong the luu draft truoc khi publish");
      }

      replaceDraft(saveData.draft);

      const response = await fetch(
        `/api/admin/system/workflows/drafts/${selectedDraft.id}/publish-blueprint`,
        { method: "POST" },
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Khong the publish Blueprint");
      }

      const version = data.version as BlueprintPublishedVersion;
      setPublishedVersions((current) => {
        const withoutDuplicate = current.filter((item) => item.id !== version.id);
        return [version, ...withoutDuplicate].sort((a, b) =>
          b.publishedAt.localeCompare(a.publishedAt),
        );
      });
      setMessage(`Blueprint đã lưu version ${version.version}.`);
    } catch (err: unknown) {
      setError(errorMessage(err, "Không thể lưu version Blueprint"));
    } finally {
      setBusyKey("");
    }
  }

  async function createSpaceFromVersion(versionId: string) {
    setCreatingSpaceVersionId(versionId);
    setError("");
    setMessage("");
    setSpaceCreationNotice("");
    setSpaceRuntimeTaskId("");

    try {
      const response = await fetch(
        `/api/admin/system/blueprints/published-versions/${versionId}/create-space`,
        { method: "POST" },
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Không thể tạo Space runtime từ Blueprint");
      }

      const result = data.result as {
        taskId: string;
        created: boolean;
        createdWorkspaceCount: number;
        skippedWorkspaceCount: number;
      };
      setMessage(
        result.created
          ? `Đã tạo Space runtime ${result.taskId} với ${result.createdWorkspaceCount} Workspace.`
          : `Space runtime đã tồn tại: ${result.taskId}. Bỏ qua ${result.skippedWorkspaceCount} Workspace.`,
      );
      setSpaceCreationNotice(
        result.created
          ? `Đã tạo Space runtime ${result.taskId}. Hệ thống cũng tạo ${result.createdWorkspaceCount} Workspace ban đầu từ version đã lưu.`
          : `Space runtime cho version này đã tồn tại: ${result.taskId}. Không tạo trùng Workspace.`,
      );
      setSpaceRuntimeTaskId(result.taskId);
    } catch (err: unknown) {
      const messageText = errorMessage(
        err,
        "Không thể tạo Space runtime từ Blueprint",
      );
      setError(messageText);
      setSpaceCreationNotice(messageText);
    } finally {
      setCreatingSpaceVersionId("");
    }
  }

  function selectOperationTemplate(template: OperationalBlueprintTemplate) {
    patchBlueprintJson({ operation: template.contract });
    setOperationEditorText(fmtJson(template.contract));
    setMessage(`${template.label} operation template added to this draft.`);
    setError("");
    setSpaceCreationNotice("");
    setSpaceRuntimeTaskId("");
  }

  function updateOperation(operation: OperationalBlueprintContract | null) {
    patchBlueprintJson({ operation });
    setOperationEditorText(fmtJson(operation));
  }

  function buildStarterOperation() {
    if (!detailOperation) return;

    const nextOperation = buildStarterOperationalBlueprintContract(detailOperation);
    patchBlueprintJson({ operation: nextOperation });
    setOperationEditorText(fmtJson(nextOperation));
    setMessage("Đã dựng mô hình vận hành khởi đầu.");
    setError("");
    setSpaceCreationNotice("");
    setSpaceRuntimeTaskId("");
  }

  function updateOperationEditorText(text: string) {
    const parsed = parseOperationJson(text);
    setOperationEditorText(text);
    if (!parsed.ok) return;
    patchBlueprintJson({ operation: parsed.value });
  }

  function patchWorkspaceDefinition(
    patch: Partial<BlueprintWorkspaceDefinition>,
  ) {
    if (!selectedDraft || !detailBlueprintJson) return;

    patchBlueprintJson({
      workspaceDefinition: {
        ...detailBlueprintJson.workspaceDefinition,
        ...patch,
      },
    });
  }

  function patchWorkspaceCapabilities(
    patch: Partial<BlueprintWorkspaceDefinition["enabledCapabilities"]>,
  ) {
    if (!detailWorkspaceDefinition) return;
    const nextCapabilities = normalizeWorkspaceCapabilities({
      ...detailWorkspaceDefinition.enabledCapabilities,
      ...patch,
      ...(patch.items === false ? { workflow: false } : {}),
      ...(patch.workflow === true ? { items: true } : {}),
    });

    patchWorkspaceDefinition({
      enabledCapabilities: nextCapabilities,
    });
  }

  function nextStageKey(title: string) {
    const base = title.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_");
    return base || `STAGE_${(detailDefinition?.states.length ?? 0) + 1}`;
  }

  function addStage() {
    if (!selectedDraft) return;
    const title = "Bước mới";
    const state: WorkflowStateDefinition = {
      key: nextStageKey(title),
      title,
      description: null,
      color: "gray",
      icon: "circle",
      sortOrder: selectedDraft.definitionJson.states.length * 10 + 10,
    };

    patchDefinition({
      states: [...selectedDraft.definitionJson.states, state],
    });
  }

  function updateStage(index: number, patch: Partial<WorkflowStateDefinition>) {
    if (!selectedDraft) return;

    patchDefinition({
      states: selectedDraft.definitionJson.states.map((state, stateIndex) =>
        stateIndex === index ? { ...state, ...patch } : state,
      ),
    });
  }

  function deleteStage(index: number) {
    if (!selectedDraft) return;
    const state = selectedDraft.definitionJson.states[index];
    if (!state) return;

    patchDefinition({
      states: selectedDraft.definitionJson.states.filter(
        (_, stateIndex) => stateIndex !== index,
      ),
      transitions: selectedDraft.definitionJson.transitions.filter(
        (transition) =>
          transition.fromState !== state.key && transition.toState !== state.key,
      ),
      terminalStates: selectedDraft.definitionJson.terminalStates.filter(
        (key) => key !== state.key,
      ),
      initialState:
        selectedDraft.definitionJson.initialState === state.key
          ? selectedDraft.definitionJson.states.find((_, stateIndex) => stateIndex !== index)?.key ?? ""
          : selectedDraft.definitionJson.initialState,
    });
  }

  function addTransition() {
    if (!selectedDraft) return;
    const firstState = selectedDraft.definitionJson.states[0]?.key ?? "";
    const secondState =
      selectedDraft.definitionJson.states[1]?.key ?? firstState;
    const manualActionLabel = "Thao tác mới";
    const transition: WorkflowTransitionDefinition = {
      fromState: firstState,
      toState: secondState,
      triggerType: "MANUAL",
      triggerValue: actionKeyFromLabel(
        manualActionLabel,
        selectedDraft.definitionJson.transitions.length,
      ),
      manualActionLabel,
      condition: null,
      metadata: null,
    };

    patchDefinition({
      transitions: [...selectedDraft.definitionJson.transitions, transition],
    });
  }

  function updateTransition(
    index: number,
    patch: Partial<WorkflowTransitionDefinition>,
  ) {
    if (!selectedDraft) return;

    patchDefinition({
      transitions: selectedDraft.definitionJson.transitions.map(
        (transition, transitionIndex) =>
          transitionIndex === index ? { ...transition, ...patch } : transition,
      ),
    });
  }

  function deleteTransition(index: number) {
    if (!selectedDraft) return;

    patchDefinition({
      transitions: selectedDraft.definitionJson.transitions.filter(
        (_, transitionIndex) => transitionIndex !== index,
      ),
    });
  }

  if (!detailExperience || !detailWorkspaceDefinition) {
    return (
      <div className="p-6">
        <div className="border border-dashed border-slate-200 bg-white p-8 text-sm text-slate-500">
          Chưa có Blueprint khả dụng.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f7fb] px-4 py-7 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1520px] flex-col gap-4">
        <section className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">
              System Admin / Thư viện Blueprint
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-normal text-slate-950">
              Thư viện Blueprint
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
              Blueprint là thư viện các cách vận hành chuẩn của business. Blueprint
              định nghĩa Workspace nên vận hành thế nào; Workspace mới là nơi chạy
              runtime từ snapshot.
            </p>
          </div>

          <AdminButton variant="primary"
            type="button"
            onClick={() => startTransition(() => void createDraft())}
            disabled={Boolean(busyKey)}
            className="inline-flex h-11 w-fit items-center justify-center rounded-md bg-slate-950 px-4 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
          >
            {busyKey === "create" ? "Đang tạo..." : "+ Tạo Blueprint Draft"}
          </AdminButton>
        </section>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {message ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        ) : null}

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_6px_18px_rgba(24,36,76,0.04)]">
            <div className="text-xs font-bold uppercase tracking-[0.06em] text-slate-500">
              Blueprint Registry
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-950">
              {registryBlueprints.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">{validRegistryCount} hợp lệ</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_6px_18px_rgba(24,36,76,0.04)]">
            <div className="text-xs font-bold uppercase tracking-[0.06em] text-slate-500">
              Blueprint Draft
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-950">
              {drafts.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">{validDraftCount} hợp lệ</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_6px_18px_rgba(24,36,76,0.04)]">
            <div className="text-xs font-bold uppercase tracking-[0.06em] text-slate-500">
              Workflow hợp lệ
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-950">
              {validRegistryCount + validDraftCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Registry và Draft</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_6px_18px_rgba(24,36,76,0.04)]">
            <div className="text-xs font-bold uppercase tracking-[0.06em] text-slate-500">
              Operation Model
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-950">
              {operationBlueprintCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Blueprint có mô hình vận hành</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_6px_18px_rgba(24,36,76,0.04)]">
            <div className="text-xs font-bold uppercase tracking-[0.06em] text-slate-500">
              Version đã lưu
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-950">
              {publishedVersions.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">Sẵn sàng tạo Space</div>
          </div>
        </section>

        <section className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(24,36,76,0.07)]">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-950">Blueprint gốc</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Chọn Blueprint registry để xem hoặc nhân bản thành draft.
                </p>
              </div>
              <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                Registry
              </span>
            </div>
            <BlueprintList
              blueprints={registryBlueprints}
              selectedKey={selectedBlueprint?.key ?? ""}
              onSelect={(key) => {
                setSelectedBlueprintKey(key);
                setSelectedDraftId("");
                setDetailTab("purpose");
              }}
              onDuplicate={(key) => void createDraft(key)}
              busy={Boolean(busyKey)}
            />
            <div className="flex items-start justify-between gap-3 border-y border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-950">Blueprint Draft</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Bản nháp có thể chỉnh sửa, validate và publish version.
                </p>
              </div>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                Draft
              </span>
            </div>
            <DraftList
              drafts={drafts}
              selectedId={selectedDraftId}
              onSelect={(id) => {
                const draft = drafts.find((item) => item.id === id);
                setSelectedDraftId(id);
                setEditorText(draft ? fmtJson(draft.definitionJson) : "");
                setDetailTab("purpose");
              }}
            />
          </aside>

          <section data-admin-form-panel className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(24,36,76,0.07)]">
            <article>
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-semibold tracking-normal text-slate-950">
                  {detailTitle}
                </h2>
                <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                  {detailKey}
                </span>
              </div>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                {detailExperience.purpose}
              </p>
              <p className="mt-3 text-xs font-bold uppercase tracking-[0.06em] text-slate-500">
                {detailExperience.workspaceType} / {detailStatus}
              </p>
            </div>

            {selectedDraft ? (
              <div className="flex flex-wrap gap-2">
                <AdminButton variant="primary"
                  type="button"
                  onClick={() => void saveDraft(false)}
                  disabled={Boolean(busyKey) || !parsedEditor.ok}
                  className="inline-flex h-10 items-center rounded-md bg-slate-950 px-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
                >
                  {busyKey === "save" ? "Đang lưu..." : "Lưu"}
                </AdminButton>
                <AdminButton variant="secondary"
                  type="button"
                  onClick={() => void saveDraft(true)}
                  disabled={Boolean(busyKey) || !parsedEditor.ok}
                  className="inline-flex h-10 items-center rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                >
                  {busyKey === "validate" ? "Đang validate..." : "Validate"}
                </AdminButton>
                <AdminButton variant="secondary"
                  type="button"
                  onClick={() => void archiveDraft()}
                  disabled={Boolean(busyKey) || selectedDraft.status === "ARCHIVED"}
                  className="inline-flex h-10 items-center rounded-md border border-rose-200 bg-rose-50 px-3 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                >
                  Lưu trữ
                </AdminButton>
              </div>
            ) : (
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Blueprint từ registry chỉ đọc. Hãy nhân bản để tạo draft.
              </div>
            )}
          </div>

          <div className="grid gap-3 px-5 py-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-slate-500">Loại Workspace</div>
              <div className="mt-1 text-sm font-semibold text-slate-950">
                {detailExperience.workspaceType}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-slate-500">Bước trạng thái</div>
              <div className="mt-1 text-lg font-semibold text-slate-950">
                {counts.states}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-slate-500">Cách chuyển việc</div>
              <div className="mt-1 text-lg font-semibold text-slate-950">
                {counts.transitions}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-slate-500">Trigger</div>
              <div className="mt-2">
                <TriggerSummary definition={detailDefinition} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-y border-slate-200 px-5 py-3">
            {[
              ["purpose", "Mục đích"],
              ["workspace", "Định nghĩa Workspace"],
              ["capabilities", "Capability"],
              ["workflow", "Workflow"],
              ["operation", "Mô hình vận hành"],
              ["developer", "Kỹ thuật"],
            ].map(([tab, label]) => (
              <AdminButton variant="secondary" density="compact"
                key={tab}
                type="button"
                onClick={() => setDetailTab(tab as DetailTab)}
                className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${
                  detailTab === tab
                    ? "border-violet-200 bg-violet-50 text-violet-700"
                    : "border-slate-200 bg-white text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </AdminButton>
            ))}
          </div>

          <div className="px-5 pb-5">
          {detailTab === "purpose" ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Định danh Blueprint
                </h3>
                <dl className="mt-3 space-y-3 text-sm">
                  <div>
                    <dt className="text-slate-500">Tên Blueprint</dt>
                    <dd className="font-medium text-slate-900">
                      {selectedDraft ? (
                        <input
                          value={selectedDraft.name}
                          onChange={(event) =>
                            patchSelectedDraft({
                              name: event.target.value,
                              key:
                                event.target.value
                                  .trim()
                                  .toLowerCase()
                                  .replace(/[^a-z0-9]+/g, "-")
                                  .replace(/^-|-$/g, "") || selectedDraft.key,
                              definitionJson: {
                                ...selectedDraft.definitionJson,
                                title: event.target.value,
                              },
                            })
                          }
                          className="mt-1 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        detailTitle
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Mô tả</dt>
                    <dd className="text-slate-700">
                      {selectedDraft ? (
                        <textarea
                          value={selectedDraft.description ?? ""}
                          onChange={(event) =>
                            patchSelectedDraft({
                              description: event.target.value || null,
                              definitionJson: {
                                ...selectedDraft.definitionJson,
                                description: event.target.value || null,
                              },
                            })
                          }
                          className="mt-1 min-h-20 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        selectedBlueprint?.description ?? "-"
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Mục đích</dt>
                    <dd className="font-medium text-slate-900">
                      {selectedDraft && detailBlueprintJson ? (
                        <textarea
                          value={detailBlueprintJson.purpose}
                          onChange={(event) =>
                            patchBlueprintJson({ purpose: event.target.value })
                          }
                          className="mt-1 min-h-20 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        detailExperience.purpose
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Business Context</dt>
                    <dd className="text-slate-700">
                      {selectedDraft && detailBlueprintJson ? (
                        <input
                          value={detailBlueprintJson.businessContext}
                          onChange={(event) =>
                            patchBlueprintJson({
                              businessContext: event.target.value,
                            })
                          }
                          className="mt-1 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        selectedBlueprint?.businessContext
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Người phụ trách</dt>
                    <dd className="text-slate-700">
                      {selectedDraft && detailBlueprintJson ? (
                        <input
                          value={detailBlueprintJson.ownerLabel ?? ""}
                          onChange={(event) =>
                            patchBlueprintJson({
                              ownerLabel: event.target.value || null,
                            })
                          }
                          className="mt-1 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        detailExperience.ownerLabel || "Chưa gán"
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
              <div className="border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Ngữ cảnh sử dụng
                </h3>
                <dl className="mt-3 space-y-3 text-sm">
                  <div>
                    <dt className="text-slate-500">Khi nào dùng</dt>
                    <dd className="text-slate-700">
                      {selectedDraft && detailBlueprintJson ? (
                        <textarea
                          value={detailBlueprintJson.typicalUsage}
                          onChange={(event) =>
                            patchBlueprintJson({
                              typicalUsage: event.target.value,
                            })
                          }
                          className="mt-1 min-h-20 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        detailExperience.typicalUsage
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Kết quả mong đợi</dt>
                    <dd className="text-slate-700">
                      {selectedDraft && detailBlueprintJson ? (
                        <textarea
                          value={detailBlueprintJson.expectedResult}
                          onChange={(event) =>
                            patchBlueprintJson({
                              expectedResult: event.target.value,
                            })
                          }
                          className="mt-1 min-h-20 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        detailExperience.expectedResult
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : null}

          {detailTab === "workspace" ? (
            <div className="mt-4 space-y-4">
              <div className="grid gap-3 md:grid-cols-4">
                {[
                  ["defaultName", "Tên mặc định", detailWorkspaceDefinition.defaultName],
                  ["workspaceType", "Loại Workspace", detailWorkspaceDefinition.workspaceType],
                  ["itemLabel", "Tên gọi Item", detailWorkspaceDefinition.itemLabel],
                ].map(([field, label, value]) => (
                  <div key={label} className="border border-slate-200 bg-slate-50 p-4">
                    <div className="text-xs font-medium uppercase text-slate-500">
                      {label}
                    </div>
                    <div className="mt-2 text-sm font-semibold text-slate-950">
                      {selectedDraft ? (
                        <input
                          value={value}
                          onChange={(event) =>
                            patchWorkspaceDefinition({
                              [field]: event.target.value,
                            })
                          }
                          className="w-full border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-slate-400"
                        />
                      ) : (
                        value
                      )}
                    </div>
                  </div>
                ))}
                <div className="border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium uppercase text-slate-500">
                    View mặc định
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-950">
                    {selectedDraft ? (
                      <select
                        value={detailWorkspaceDefinition.defaultView}
                        onChange={(event) =>
                          patchWorkspaceDefinition({
                            defaultView: event.target.value as BlueprintWorkspaceDefinition["defaultView"],
                          })
                        }
                        className="w-full border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-slate-400"
                      >
                        <option value="items">Items</option>
                        <option value="activity">Activity</option>
                        <option value="workflow">Workflow</option>
                        <option value="discussion">Discussion</option>
                        <option value="attachments">Attachments</option>
                        <option value="checklist">Checklist</option>
                        <option value="priority">Priority</option>
                        <option value="info">Info</option>
                      </select>
                    ) : (
                      detailWorkspaceDefinition.defaultView
                    )}
                  </div>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Mô tả Workspace mặc định
                  </h3>
                  <p className="mt-2 text-sm text-slate-600">
                    {selectedDraft ? (
                      <textarea
                        value={detailWorkspaceDefinition.defaultDescription ?? ""}
                        onChange={(event) =>
                          patchWorkspaceDefinition({
                            defaultDescription: event.target.value || null,
                          })
                        }
                        className="min-h-24 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                      />
                    ) : (
                      detailWorkspaceDefinition.defaultDescription || "Chưa có mô tả mặc định."
                    )}
                  </p>
                </div>
                <div className="border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Ghi chú khi tạo Workspace
                  </h3>
                  <p className="mt-2 text-sm text-slate-600">
                    {selectedDraft ? (
                      <textarea
                        value={detailWorkspaceDefinition.instantiationNotes ?? ""}
                        onChange={(event) =>
                          patchWorkspaceDefinition({
                            instantiationNotes: event.target.value || null,
                          })
                        }
                        className="min-h-24 w-full border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                      />
                    ) : (
                      detailWorkspaceDefinition.instantiationNotes || "Chưa có ghi chú khi tạo Workspace."
                    )}
                  </p>
                </div>
              </div>
              <div className="border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Blueprint này trở thành công việc như thế nào
                </h3>
                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  {detailExperience.workspacePreview.steps.map((step, index) => (
                    <div key={step} className="border border-slate-200 p-3 text-sm text-slate-700">
                      <span className="mr-2 font-semibold text-slate-950">
                        {index + 1}.
                      </span>
                      {step}
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-sm text-slate-600">
                  Blueprint chỉ định nghĩa. Workspace mới là nơi thực thi. Item
                  runtime vẫn sở hữu trạng thái Workflow.
                </p>
              </div>
            </div>
          ) : null}

          {detailTab === "capabilities" ? (
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {workspaceCapabilityCards(detailWorkspaceDefinition).map((capability) => (
                <div key={capability.key} className="border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {selectedDraft &&
                      capability.key in detailWorkspaceDefinition.enabledCapabilities ? (
                        <input
                          type="checkbox"
                          disabled={
                            capability.key === "workflow" &&
                            !detailWorkspaceDefinition.enabledCapabilities.items
                          }
                          checked={
                            normalizeWorkspaceCapabilities(
                              detailWorkspaceDefinition.enabledCapabilities,
                            )[
                              capability.key as keyof BlueprintWorkspaceDefinition["enabledCapabilities"]
                            ]
                          }
                          onChange={(event) =>
                            patchWorkspaceCapabilities({
                              [capability.key]: event.target.checked,
                            })
                          }
                          className="h-4 w-4 disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      ) : null}
                      <h3 className="text-sm font-semibold text-slate-900">
                        {capability.key === "workflow"
                          ? "Item Workflow"
                          : capability.label}
                      </h3>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-medium ${capabilityTone(capability.status)}`}
                    >
                      {capabilityStatusLabel(capability.status)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {capability.description}
                  </p>
                  {capability.key === "workflow" ? (
                    <p className="mt-2 text-xs font-medium text-slate-500">
                      Requires Items. Turn on Items first, then choose whether
                      Items run Workflow.
                    </p>
                  ) : null}
                  {capability.summary ? (
                    <p className="mt-3 text-sm font-medium text-slate-900">
                      {capability.summary}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {detailTab === "workflow" ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Các bước trạng thái
                  </h3>
                  {selectedDraft ? (
                    <AdminButton variant="secondary" density="compact"
                      type="button"
                      onClick={addStage}
                      className="border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Thêm stage
                    </AdminButton>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Các bước trạng thái mô tả tiến độ nhìn thấy được của Item trong Workspace.
                </p>
                <div className="mt-3 space-y-2">
                  {(detailDefinition?.states ?? []).map((state, index) => (
                    <div key={state.key} className="border border-slate-200 p-2">
                      {selectedDraft ? (
                        <div className="space-y-2">
                          <input
                            value={state.title}
                            onChange={(event) =>
                              updateStage(index, { title: event.target.value })
                            }
                            className="w-full border border-slate-200 px-2 py-1.5 text-sm font-medium outline-none focus:border-slate-400"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-500">{state.key}</span>
                            <AdminButton variant="danger" density="compact"
                              type="button"
                              onClick={() => deleteStage(index)}
                              disabled={(detailDefinition?.states.length ?? 0) <= 1}
                              className="text-xs font-medium text-rose-700 disabled:text-slate-300"
                            >
                              Xóa
                            </AdminButton>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="text-sm font-medium text-slate-900">
                            {state.title}
                          </div>
                          <div className="text-xs text-slate-500">{state.key}</div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Cách công việc chuyển bước
                  </h3>
                  {selectedDraft ? (
                    <AdminButton variant="secondary" density="compact"
                      type="button"
                      onClick={addTransition}
                      className="border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Thêm transition
                    </AdminButton>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Công việc có thể chuyển bước bằng thao tác thủ công, phản ứng từ BusinessEvent hoặc điều kiện.
                </p>
                <div className="mt-3 space-y-2">
                  {(detailDefinition?.transitions ?? []).map((transition, index) => (
                    <div
                      key={`${transition.fromState}-${transition.toState}-${index}`}
                      className="border border-slate-200 p-2"
                    >
                      {selectedDraft ? (
                        <div className="space-y-2">
                          <div className="grid gap-2 md:grid-cols-2">
                            <select
                              value={transition.fromState}
                              onChange={(event) =>
                                updateTransition(index, {
                                  fromState: event.target.value,
                                })
                              }
                              className="border border-slate-200 px-2 py-1.5 text-sm"
                            >
                              {(detailDefinition?.states ?? []).map((state) => (
                                <option key={state.key} value={state.key}>
                                  Từ: {state.title}
                                </option>
                              ))}
                            </select>
                            <select
                              value={transition.toState}
                              onChange={(event) =>
                                updateTransition(index, {
                                  toState: event.target.value,
                                })
                              }
                              className="border border-slate-200 px-2 py-1.5 text-sm"
                            >
                              {(detailDefinition?.states ?? []).map((state) => (
                                <option key={state.key} value={state.key}>
                                  Đến: {state.title}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid gap-2 md:grid-cols-2">
                            <select
                              value={transition.triggerType}
                              onChange={(event) => {
                                const triggerType = event.target.value as WorkflowTransitionDefinition["triggerType"];
                                const manualActionLabel =
                                  transition.manualActionLabel ?? "Thao tác mới";

                                updateTransition(index, {
                                  triggerType,
                                  triggerValue:
                                    triggerType === "MANUAL"
                                      ? actionKeyFromLabel(manualActionLabel, index)
                                      : null,
                                  manualActionLabel:
                                    triggerType === "MANUAL"
                                      ? manualActionLabel
                                      : null,
                                });
                              }}
                              className="border border-slate-200 px-2 py-1.5 text-sm"
                            >
                              <option value="MANUAL">Manual action</option>
                              <option value="EVENT">BusinessEvent</option>
                              <option value="CONDITION">Condition</option>
                            </select>
                            {transition.triggerType === "EVENT" ? (
                              <select
                                value={transition.triggerValue ?? ""}
                                onChange={(event) =>
                                  updateTransition(index, {
                                    triggerValue: event.target.value || null,
                                  })
                                }
                                className="border border-slate-200 px-2 py-1.5 text-sm"
                              >
                                <option value="">Chọn BusinessEvent</option>
                                {businessEvents.map((event) => (
                                  <option key={event.eventKey} value={event.eventKey}>
                                    {event.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                value={
                                  transition.triggerType === "MANUAL"
                                    ? transition.manualActionLabel ?? ""
                                    : transition.triggerValue ?? ""
                                }
                                onChange={(event) =>
                                  updateTransition(
                                    index,
                                    transition.triggerType === "MANUAL"
                                      ? {
                                          manualActionLabel:
                                            event.target.value || null,
                                          triggerValue: actionKeyFromLabel(
                                            event.target.value,
                                            index,
                                          ),
                                        }
                                      : { triggerValue: event.target.value || null },
                                  )
                                }
                                placeholder={
                                  transition.triggerType === "MANUAL"
                                    ? "Tên thao tác"
                                    : "Condition key"
                                }
                                className="border border-slate-200 px-2 py-1.5 text-sm"
                              />
                            )}
                          </div>
                          <AdminButton variant="danger" density="compact"
                            type="button"
                            onClick={() => deleteTransition(index)}
                            className="text-xs font-medium text-rose-700"
                          >
                            Xóa transition
                          </AdminButton>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              {transition.fromState} {"->"} {transition.toState}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${triggerTone(transition.triggerType)}`}
                            >
                              {transition.triggerType}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {transition.manualActionLabel ||
                              transition.triggerValue ||
                              "Chưa có trigger value"}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {detailTab === "operation" ? (
            <div className="mt-4 space-y-4">
              <section className="overflow-hidden rounded-2xl border border-sky-100 bg-gradient-to-b from-sky-50/70 to-[#f3f8ff]">
                <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.06em] text-violet-700">
                      Block cấu hình
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-950">
                      1. Cấu hình Space/Workspace runtime
                    </h3>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                      Đây là bản thiết kế quyết định Space sẽ có Workspace nào,
                      nhận item/event nào, và người dùng bấm được action gì.
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      operationValidation.ok
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {operationValidation.ok ? "Cấu hình hợp lệ" : "Cần cấu hình"}
                  </span>
                </div>
                <div className="mt-3 border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                  Sau khi cấu hình đúng, phần bên dưới mới lưu version và tạo
                  runtime. Các tab trong khu này chỉ chỉnh/xem Blueprint, chưa
                  tạo dữ liệu runtime.
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-sky-100 pt-4">
                  {[
                    ["model", "Cấu hình model"],
                    ["workspace-plan", "Kết quả sẽ tạo"],
                    ["adapter", "Action/adapter"],
                    ["version", "Version"],
                    ["json", "JSON kỹ thuật"],
                  ].map(([tab, label]) => (
                    <AdminButton variant="secondary" density="compact"
                      key={tab}
                      type="button"
                      onClick={() => setOperationInspectTab(tab as OperationInspectTab)}
                      className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${
                        operationInspectTab === tab
                          ? "border-violet-200 bg-violet-50 text-violet-700"
                          : "border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700"
                      }`}
                    >
                      {label}
                    </AdminButton>
                  ))}
                </div>

                <div className="mt-4">
                  {operationInspectTab === "workspace-plan" ? (
                    <div className="space-y-4">
                      <OperationWorkspaceMap operation={detailOperation} />
                      <OperationSpaceCreationPlan
                        blueprintKey={detailKey}
                        blueprintName={detailTitle}
                        blueprintSource={selectedDraft ? "DRAFT" : selectedBlueprint?.source ?? "REGISTRY"}
                        workspaceDefinition={detailWorkspaceDefinition}
                        operation={detailOperation}
                      />
                    </div>
                  ) : null}

                  {operationInspectTab === "adapter" ? (
                    <OperationAdapterBindings operation={detailOperation} />
                  ) : null}

                  {operationInspectTab === "version" ? (
                    <OperationPublishPlan
                      blueprintKey={detailKey}
                      blueprintName={detailTitle}
                      blueprintSource={selectedDraft ? "DRAFT" : selectedBlueprint?.source ?? "REGISTRY"}
                      workspaceDefinition={detailWorkspaceDefinition}
                      operation={detailOperation}
                      publishedVersions={detailPublishedVersions}
                      canPublish={Boolean(selectedDraft)}
                      isPublishing={busyKey === "publish"}
                      onPublish={selectedDraft ? publishDraft : undefined}
                    />
                  ) : null}

                  {operationInspectTab === "model" ? (
                    <div className="grid gap-4 xl:grid-cols-2">
                      <div data-admin-keep-border className="border border-slate-300 bg-white p-4">
                        <div className="text-xs font-semibold uppercase text-slate-500">
                          Thao tác cấu hình
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-slate-900">
                          Chỉnh Space/Workspace sẽ làm được gì
                        </h3>
                        <div className="mt-1 text-xs text-slate-500">
                          Đây là khu vực thao tác. Các thay đổi ở đây quyết định
                          runtime sau này có Workspace, event, action và workflow
                          nào. Chưa tạo Space runtime cho tới khi bạn lưu version
                          và bấm nút tạo ở bước 2.
                        </div>
                        {selectedDraft ? (
                          <div className="mt-3">
                            <OperationModelAuthoringPanel
                              operation={detailOperation}
                              operationEditorText={operationEditorText}
                              parsedOperationEditor={parsedOperationEditor}
                              templates={operationTemplates}
                              sourceOperation={sourceBlueprint?.operation ?? null}
                              onOperationChange={updateOperation}
                              onOperationEditorTextChange={updateOperationEditorText}
                              onTemplateSelect={selectOperationTemplate}
                            />
                          </div>
                        ) : (
                          <div className="mt-3 border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                            Operation từ registry chỉ đọc. Hãy tạo draft nếu cần chỉnh mô hình.
                          </div>
                        )}
                      </div>
                      <div className="space-y-4">
                        <div className="border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                          Đây là khu vực xem lại kết quả cấu hình. Muốn thay đổi
                          model, hãy dùng khu thao tác chính bên trái.
                        </div>
                        <OperationModelPanel
                          operation={detailOperation}
                          validation={operationValidation}
                        />
                      </div>
                    </div>
                  ) : null}

                  {operationInspectTab === "json" ? (
                    <div className="space-y-3">
                      <div className="border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                        JSON dành cho kiểm tra kỹ thuật hoặc copy snapshot. Người
                        dùng thường không cần chỉnh trực tiếp ở đây.
                      </div>
                      {selectedDraft ? (
                        <textarea
                          value={operationEditorText}
                          spellCheck={false}
                          onChange={(event) =>
                            updateOperationEditorText(event.target.value)
                          }
                          className="h-[520px] w-full resize-y border border-slate-300 bg-slate-950 p-3 font-mono text-xs leading-5 text-slate-100 outline-none"
                        />
                      ) : (
                        <pre className="max-h-[520px] overflow-auto border border-slate-300 bg-slate-950 p-3 font-mono text-xs leading-5 text-slate-100">
                          {fmtJson(detailOperation)}
                        </pre>
                      )}
                      {!parsedOperationEditor.ok ? (
                        <div className="text-sm text-rose-700">
                          {parsedOperationEditor.error}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                </div>
              </section>

              <OperationModelWizard
                blueprintKey={detailKey}
                blueprintName={detailTitle}
                blueprintSource={selectedDraft ? "DRAFT" : selectedBlueprint?.source ?? "REGISTRY"}
                workspaceDefinition={detailWorkspaceDefinition}
                operation={detailOperation}
                templates={operationTemplates}
                publishedVersions={detailPublishedVersions}
                canPublish={Boolean(selectedDraft)}
                isPublishing={busyKey === "publish"}
                creatingSpaceVersionId={creatingSpaceVersionId}
                spaceCreationNotice={spaceCreationNotice}
                spaceRuntimeTaskId={spaceRuntimeTaskId}
                onTemplateSelect={selectOperationTemplate}
                onBuildStarter={buildStarterOperation}
                onPublish={selectedDraft ? publishDraft : undefined}
                onCreateSpace={createSpaceFromVersion}
              />
            </div>
          ) : null}

          {detailTab === "developer" ? (
            <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Definition JSON
                  </h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                      selectedDraft
                        ? parsedEditor.ok
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    {selectedDraft ? (parsedEditor.ok ? "JSON ok" : "JSON lỗi") : "Chỉ đọc"}
                  </span>
                </div>
                {selectedDraft ? (
                  <>
                    <textarea
                      value={editorText}
                      readOnly
                      spellCheck={false}
                      className="h-[620px] w-full resize-y border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-5 text-slate-100 outline-none"
                    />
                    {!parsedEditor.ok ? (
                      <div className="mt-2 text-sm text-rose-700">
                        {parsedEditor.error}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <pre className="max-h-[620px] overflow-auto border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-5 text-slate-100">
                    {fmtJson({
                      identity: {
                        key: detailKey,
                        name: detailTitle,
                        status: detailStatus,
                      },
                      workspaceDefinition: detailWorkspaceDefinition,
                      operation: detailOperation,
                      workflow: detailDefinition,
                      experience: detailExperience,
                    })}
                  </pre>
                )}
              </div>

              <div className="space-y-4">
                <div className="border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Validation
                  </h3>
                  <div className="mt-2">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${validationTone(
                        Boolean(
                          selectedDraft
                            ? selectedDraft.validationJson?.valid
                            : selectedBlueprint?.workflow.validation?.valid,
                        ),
                      )}`}
                    >
                      {(selectedDraft
                        ? selectedDraft.validationJson?.valid
                        : selectedBlueprint?.workflow.validation?.valid)
                        ? "Hợp lệ"
                        : "Có lỗi"}
                    </span>
                  </div>
                  <div className="mt-3 space-y-1 text-sm">
                    {((selectedDraft
                      ? selectedDraft.validationJson?.issues
                      : selectedBlueprint?.workflow.validation?.issues) ?? []).length ? (
                      ((selectedDraft
                        ? selectedDraft.validationJson?.issues
                        : selectedBlueprint?.workflow.validation?.issues) ?? []).map((issue) => (
                        <div key={issue} className="text-rose-700">
                          {issue}
                        </div>
                      ))
                    ) : (
                      <div className="text-slate-500">Không có lỗi chặn.</div>
                    )}
                  </div>
                </div>

                <div className="border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Nguồn registry
                  </h3>
                  <div className="mt-3 space-y-1 text-sm text-slate-600">
                    {selectedDraft ? (
                      summarizeDiff(selectedDraft, sourceDefinition).map((line) => (
                        <div key={line}>{line}</div>
                      ))
                    ) : (
                      <div>{selectedBlueprint?.registrySource ?? "Registry"}</div>
                    )}
                  </div>
                </div>

                <div className="border border-slate-200 p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Event Binding Matrix
                      </h3>
                      <div className="mt-1 text-xs text-slate-500">
                        {activeEventBindingCount} active, {eventBindingConflictCount} conflict
                      </div>
                    </div>
                  </div>
                  <div className="max-h-[260px] space-y-2 overflow-auto">
                    {eventBindingAudit.map((binding, index) => (
                      <div
                        key={`${binding.source}:${binding.conflictKey}:${binding.workTypeKey}:${index}`}
                        className={`border p-2 ${
                          binding.hasConflict
                            ? "border-amber-200 bg-amber-50"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-slate-900">
                              {binding.eventKey}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {binding.targetType} / {binding.consumer} / {binding.scopeContext}
                            </div>
                          </div>
                          <span className="shrink-0 border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {binding.mode}
                          </span>
                        </div>
                        <div className="mt-2 grid gap-1 text-[11px] text-slate-500">
                          <div>
                            Source: <span className="font-medium text-slate-700">{binding.source}</span>
                          </div>
                          <div>
                            Work type: <span className="font-medium text-slate-700">{binding.workTypeKey}</span>
                          </div>
                          <div>
                            Blueprint: <span className="font-medium text-slate-700">{binding.sourceBlueprint ?? "none"}</span>
                          </div>
                          <div>
                            Conflict key: <span className="font-medium text-slate-700">{binding.conflictKey}</span>
                          </div>
                          {binding.hasConflict ? (
                            <div className="font-medium text-amber-700">
                              {binding.conflictCount} active bindings claim this event scope
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Catalog BusinessEvent
                  </h3>
                  <div className="mt-3 max-h-[260px] space-y-2 overflow-auto">
                    {businessEvents.map((event) => (
                      <div key={event.eventKey} className="border border-slate-200 p-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-slate-900">
                              {event.label}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              {event.eventKey}
                            </div>
                          </div>
                          <span className={`shrink-0 border px-1.5 py-0.5 text-[10px] font-semibold ${eventStatusTone(event.status)}`}>
                            {event.status}
                          </span>
                        </div>
                        {event.businessMeaning ? (
                          <div className="mt-2 text-xs text-slate-600">
                            {event.businessMeaning}
                          </div>
                        ) : null}
                        <div className="mt-2 grid gap-1 text-[11px] text-slate-500">
                          <div>
                            Producer: <span className="font-medium text-slate-700">{event.producer ?? "TBD"}</span>
                          </div>
                          <div>
                            Emit point: <span className="font-medium text-slate-700">{event.emitPoint ?? "TBD"}</span>
                          </div>
                          <div>
                            Payload: <span className="font-medium text-slate-700">{event.payloadContract ?? "TBD"}</span>
                          </div>
                          <div>
                            Consumers: <span className="font-medium text-slate-700">{event.knownConsumers.length ? event.knownConsumers.join(", ") : "none"}</span>
                          </div>
                          <div>
                            Route: <span className="font-medium text-slate-700">{event.routeStatus}</span>
                          </div>
                          {event.autoBindingScope ? (
                            <div>
                              Scope: <span className="font-medium text-slate-700">{event.autoBindingScope}</span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Workspace Definition JSON
                  </h3>
                  <pre className="mt-3 max-h-[220px] overflow-auto border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-700">
                    {fmtJson(detailWorkspaceDefinition)}
                  </pre>
                </div>

                <div className="border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Metadata
                  </h3>
                  <div className="mt-2 text-sm text-slate-600">
                    Movement dạng EVENT phải dùng một trong {eventKeys.size} key của catalog.
                    Event không xác định sẽ làm draft không hợp lệ.
                  </div>
                </div>
              </div>
            </div>
          ) : null}
          </div>
            </article>
          </section>
        </section>
      </div>
    </div>
  );
}
