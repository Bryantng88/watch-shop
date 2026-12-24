import type { ActivitySourceType, ActivityStatus, Prisma } from "@prisma/client";

export type TaskItemActivityUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
};

export type CreateActivityInput = {
  taskItemId: string;
  title: string;
  body?: string | null;
  actorUserId?: string | null;
  metadataJson?: Prisma.InputJsonValue;
};

export type CreateSystemActivityInput = CreateActivityInput & {
  sourceId?: string | null;
};

export type CreateBusinessEventActivityInput = {
  taskItemId: string;
  sourceId: string;
  title: string;
  body?: string | null;
  actorUserId?: string | null;
  metadataJson?: Prisma.InputJsonValue;
};

export type ListTaskItemActivitiesInput = {
  taskItemId: string;
};

export type TaskItemActivityScopeTarget = {
  targetType: string;
  targetId: string;
};

export type TaskItemActivityScope = {
  targets?: TaskItemActivityScopeTarget[];
  includeWorkspaceLevel?: boolean;
  workspaceWorkTypeKey?: string | null;
};

export type TaskItemActivitySourceIdentity = {
  taskItemId: string;
  sourceType: ActivitySourceType;
  sourceId: string;
};

export type TaskItemActivityFeedbackViewModel = {
  id: string;
  message: string;
};

export type TaskItemActivityViewModel = {
  id: string;
  sourceType: ActivitySourceType;
  sourceId: string | null;
  title: string;
  body: string | null;
  status: ActivityStatus;
  actorUserId: string | null;
  actorLabel: string;
  actorAvatarUrl: string | null;
  occurredAt: string;
  tone: "rose" | "green" | "blue" | "slate";
  icon: "event" | "message" | "system";
  feedback: TaskItemActivityFeedbackViewModel | null;
  metadataJson: Prisma.JsonValue | null;
};
