import { expandPermissions } from "@/server/auth/permission-implications";

export const MEDIA_ACTIONABLE_EVENTS: Record<string, { label: string; workType: string; actionPermission: string }> = {
  "watch.media.photoshoot.requested": { label: "Có watch cần chụp ảnh", workType: "photography", actionPermission: "PRODUCT_UPDATE" },
  "watch.media.photoshoot.completed": { label: "Có watch cần xử lý Media", workType: "media-processing", actionPermission: "PRODUCT_UPDATE" },
  "watch.content.submitted": { label: "Nội dung cần duyệt", workType: "media-processing", actionPermission: "PRODUCT_APPROVE" },
  "watch.image.submitted": { label: "Hình ảnh cần duyệt", workType: "media-processing", actionPermission: "PRODUCT_APPROVE" },
  "watch.content.rejected": { label: "Nội dung cần sửa", workType: "media-processing", actionPermission: "PRODUCT_UPDATE" },
  "watch.image.rejected": { label: "Hình ảnh cần sửa", workType: "media-processing", actionPermission: "PRODUCT_UPDATE" },
  "watch.media.ready_for_publish": { label: "Có watch sẵn sàng đăng", workType: "publish", actionPermission: "PRODUCT_UPDATE" },
  "watch.media.recalled": { label: "Media cần xử lý lại", workType: "media-processing", actionPermission: "PRODUCT_UPDATE" },
};

export function isManagedMediaEvent(key: string) {
  return Boolean(MEDIA_ACTIONABLE_EVENTS[key]) || ["watch.content.approved", "watch.image.approved", "watch.saleStage.posted"].includes(key);
}

type Recipient = { id: string; roles: string[]; permissions: string[] };
export function mediaInboxRecipients(users: Recipient[], assignedIds: string[], actorId: string | null | undefined, actionPermission: string) {
  const eligible = users.filter(user => {
    const permissions = expandPermissions(user.permissions);
    return user.roles.includes("ADMIN") || permissions.has("MEDIA_VIEW") && permissions.has(actionPermission);
  });
  const assigned = eligible.filter(user => assignedIds.includes(user.id));
  const candidates = assigned.length ? assigned : eligible;
  // Keep the sole responsible actor: suppressing them would leave an unowned handoff invisible.
  const others = candidates.filter(user => user.id !== actorId);
  return others.length ? others : candidates;
}
