"use server";

import { PERMISSIONS } from "@/constants/permissions";
import { requirePermission } from "@/server/auth/requirePermission";
import { prisma } from "@/server/db/client";
import { getProjectionDeliveryStatus, getProjectionDeliveryStatuses } from "../server";

export async function getProjectionDeliveryStatusAction(input: {
  projectionDeliveryKey: string;
}) {
  const user = await requirePermission(PERMISSIONS.TASK_VIEW);
  if (!user?.id) throw new Error("AUTHENTICATED_ACTOR_REQUIRED");
  const key = String(input.projectionDeliveryKey ?? "").trim();
  if (!key) return null;
  return getProjectionDeliveryStatus(prisma, key);
}

/** Same authorization as the existing single-status endpoint; no raw payload is returned. */
export async function getProjectionDeliveryStatusesAction(input: { projectionDeliveryKeys: string[] }) {
  const user = await requirePermission(PERMISSIONS.TASK_VIEW);
  if (!user?.id) throw new Error("AUTHENTICATED_ACTOR_REQUIRED");
  if (!Array.isArray(input.projectionDeliveryKeys) || input.projectionDeliveryKeys.length > 100)
    throw new Error("Tối đa 100 delivery mỗi lần kiểm tra.");
  return getProjectionDeliveryStatuses(prisma, input.projectionDeliveryKeys);
}
