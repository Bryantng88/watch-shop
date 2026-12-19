import type { WatchDecisionSnapshot } from "@/domains/watch/server/decision";
import type { TaskItemActivityViewModel } from "@/domains/task/server/activity";

export type BusinessEntityType =
    | "WATCH"
    | "ORDER"
    | "SHIPMENT"
    | "SERVICE"
    | "TECHNICAL_ISSUE"
    | "PAYMENT"
    | "ACQUISITION";

export function businessEntityTargetType(type: BusinessEntityType) {
    return type === "SERVICE" ? "SERVICE_REQUEST" : type;
}

export type BusinessEntityFact = {
    label: string;
    value: string | number | null;
    href?: string | null;
};

export type BusinessEntityPreviewAction = {
    label: string;
    href?: string;
    command?: "CREATE_SERVICE";
};

export type BusinessEntityPreviewItem = {
    id?: string | null;
    title: string;
    subtitle?: string | null;
    status?: string | null;
    href?: string | null;
    facts?: BusinessEntityFact[];
};

export type BusinessEntityPreviewSection = {
    title: string;
    subtitle?: string | null;
    items: BusinessEntityPreviewItem[];
};

export type BusinessEntityPreviewNote = {
    label: string;
    body: string;
    tone?: "neutral" | "info" | "warning";
};

export type BusinessEntityPreviewActivity = {
    taskItemId: string;
    discussionEnabled: boolean;
    items: TaskItemActivityViewModel[];
    viewerUserId?: string | null;
    mentionableUsers?: Array<{
        id: string;
        label: string;
        avatarUrl?: string | null;
    }>;
};

export type BusinessPreviewImage = { id: string; url: string; alt: string; label: string; thumbnailUrl?: string; selected?: boolean };
export type WatchPreviewMediaReview = {
    productId?: string;
    pool: BusinessPreviewImage[];
    selected: BusinessPreviewImage[];
    unselectedCount: number;
    selectionHref: string;
    canSelect: boolean;
    canSchedule: boolean;
};

export type BusinessEntityPreview = {
    type: BusinessEntityType;
    id: string;
    refNo?: string | null;
    title: string;
    subtitle?: string | null;
    status?: string | null;
    imageUrl?: string | null;
    images?: BusinessPreviewImage[];
    mediaReview?: WatchPreviewMediaReview;
    activityDeferred?: boolean;
    activityLoading?: boolean;
    activityError?: string | null;
    href?: string | null;
    facts?: BusinessEntityFact[];
    notes?: BusinessEntityPreviewNote[];
    activity?: BusinessEntityPreviewActivity;
    sections?: BusinessEntityPreviewSection[];
    actions?: BusinessEntityPreviewAction[];
    paymentSource?: { type: "ORDER" | "ACQUISITION"; id: string };
    watchDecision?: WatchDecisionSnapshot;
    watchWork?: { canCreate: boolean; items: Array<{id: string; href?: string; title: string; status: string; assignee: string | null}> };

    costCorrection?: { actualCost: string; missing: boolean };
    edit?: {
        kind: "TECHNICAL_ISSUE";
        values: {
            summary: string;
            note: string;
            area: string;
            actionMode: string;
            vendorId: string;
            estimatedCost: string;
            expectedWorkingDays: string;
            machine: {
                enabled: boolean;
                mechanical: boolean;
                movementCalibre: string;
                before: {
                    rate: string;
                    amplitude: string;
                    beatError: string;
                };
                after: {
                    rate: string;
                    amplitude: string;
                    beatError: string;
                };
            };
        };
        vendorOptions: Array<{ id: string; name: string }>;
    };
};
