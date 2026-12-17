"use client";
import { AdminDataTable } from "@/domains/shared/ui/admin-design-contract/AdminDataTable";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useState, useTransition } from "react";
import { Plus, Settings2, Trash2 } from "lucide-react";
import {
    deleteWorkflowTemplateAction,
    type WorkflowTemplateInput,
    saveWorkflowTemplateAction,
} from "../actions/workflow.actions";
import WorkflowTemplateModal from "../ui/WorkflowTemplateModal";

type WorkflowRow = Awaited<ReturnType<typeof saveWorkflowTemplateAction>>["workflow"];

export default function WorkflowListClient({ items = [] }: { items: WorkflowRow[] }) {
    const [localItems, setLocalItems] = useState<WorkflowRow[]>(items);
    const [editing, setEditing] = useState<WorkflowRow | null>(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [pending, startTransition] = useTransition();

    function openCreate() {
        setEditing(null);
        setModalOpen(true);
    }

    function openEdit(item: WorkflowRow) {
        setEditing(item);
        setModalOpen(true);
    }

    function save(input: WorkflowTemplateInput) {
        startTransition(async () => {
            const result = await saveWorkflowTemplateAction(input);
            const workflow = result.workflow;

            setLocalItems((prev) => {
                const exists = prev.some((x) => x.id === workflow.id);
                if (exists) return prev.map((x) => (x.id === workflow.id ? workflow : x));
                return [workflow, ...prev];
            });

            setModalOpen(false);
            setEditing(null);
        });
    }

    function remove(item: WorkflowRow) {
        if (!window.confirm(`Xóa workflow "${item.name}"?`)) return;

        startTransition(async () => {
            await deleteWorkflowTemplateAction(item.id);
            setLocalItems((prev) => prev.filter((x) => x.id !== item.id));
        });
    }

    return (
        <div className="mx-auto w-full max-w-[1360px] space-y-5 px-4 py-6 lg:px-5 xl:px-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-slate-950">
                        Workflow Templates
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Quản trị điều kiện và action tự động cho toàn hệ thống.
                    </p>
                </div>

                <AdminButton variant="primary"
                    type="button"
                    onClick={openCreate}
                    className="inline-flex h-10 items-center gap-2 rounded-2xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                >
                    <Plus className="h-4 w-4" />
                    Tạo workflow
                </AdminButton>
            </div>

              <AdminDataTable
                label="Workflow templates"
                items={localItems}
                rowKey={(item) => item.id}
                mobile="stack"
                loading={pending}
                empty="Chưa có workflow template."
                columns={[
                  {
                    key: "0",
                    label: "Workflow",
                    primary: true,
                    cell: (item) => (
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-950">
                          {item.name}
                        </div>
                        <div className="mt-1 truncate text-xs text-slate-500">
                          {item.description || "Không có mô tả"}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(item.conditions ?? []).map((condition) => (
                            <span
                              key={condition.id ?? condition.eventKey}
                              className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-600"
                            >
                              {condition.eventKey}
                            </span>
                          ))}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: "1",
                    label: "Strategy",
                    width: 120,
                    cell: (item) => (
                      <div className="text-sm font-semibold text-slate-700">
                        {item.strategy}
                      </div>
                    ),
                  },
                  {
                    key: "2",
                    label: "Điều kiện",
                    width: 120,
                    cell: (item) => (
                      <div className="text-sm text-slate-600">
                        {item.conditions?.length ?? 0}
                      </div>
                    ),
                  },
                  {
                    key: "3",
                    label: "Đang dùng",
                    width: 120,
                    cell: (item) => (
                      <div className="text-sm text-slate-600">
                        {item._count?.tags ?? 0} tag
                      </div>
                    ),
                  },
                  {
                    key: "4",
                    label: "Thao tác",
                    width: 100,
                    sticky: true,
                    align: "end",
                    cell: (item) => (
                      <div className="flex justify-end gap-1">
                        <AdminButton
                          iconOnly
                          variant="secondary"
                          density="compact"
                          type="button"
                          onClick={() => openEdit(item)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
                          title="Sửa"
                        >
                          <Settings2 className="h-4 w-4" />
                        </AdminButton>

                        <AdminButton
                          iconOnly
                          variant="secondary"
                          density="compact"
                          type="button"
                          disabled={pending}
                          onClick={() => remove(item)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-rose-500 hover:bg-rose-50 disabled:opacity-40"
                          title="Xóa"
                        >
                          <Trash2 className="h-4 w-4" />
                        </AdminButton>
                      </div>
                    ),
                  },
                ]}
              />

            <WorkflowTemplateModal
                open={modalOpen}
                workflow={editing}
                pending={pending}
                onClose={() => {
                    setModalOpen(false);
                    setEditing(null);
                }}
                onSave={save}
            />
        </div>
    );
}
