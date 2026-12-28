import type { DB } from "@/server/db/client";
import type { ChatActor } from "./chat-access";
import { assertChatStaff } from "./chat-access";
import { resolveProductDisplayImage } from "@/domains/shared/media/server/display-image";
import { personalWorkScopeWhere, personalWorkViewAccessWhere, isPersonalWorkAdmin } from "@/domains/personal-work/server/personal-work-access";
import type { ChatReferenceInput, ChatReferenceSearchResult } from "../shared/chat.types";

export async function searchChatReferences(db: DB, actor: ChatActor, query: string, kind?: ChatReferenceInput["type"]): Promise<ChatReferenceSearchResult[]> {
  await assertChatStaff(db, actor);
  const q = query.trim();
  if (q.length < 2 && !kind) return [];
  const include = (type: ChatReferenceInput["type"]) => !kind || kind === type;
  const permitted = (permission: string) => actor.roles.includes("ADMIN") || actor.permissions.includes(permission);
  const contains = { contains: q, mode: "insensitive" as const };
  const number = /^(?:CV[- ]?)?(\d+)$/i.exec(q)?.[1];
  const workAccess = include("WORK") && permitted("TASK_VIEW") ? await isPersonalWorkAdmin(db, actor.id) : false;
  const [work, watches, orders, services] = await Promise.all([
    include("WORK") && permitted("TASK_VIEW") ? db.taskItem.findMany({
      where: { AND: [workAccess ? personalWorkScopeWhere : personalWorkViewAccessWhere(actor.id), { OR: [{ title: contains }, ...(number && Number(number) <= 2147483647 ? [{ personalWorkNumber: Number(number) }] : [])] }] },
      select: { id: true, title: true, personalWorkNumber: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6,
    }) : [],
    include("WATCH") && permitted("PRODUCT_VIEW") ? db.product.findMany({
      where: { watch: { isNot: null }, OR: [{ title: contains }, { sku: contains }] },
      select: {
        id: true, title: true, sku: true, primaryImageUrl: true, storefrontImageKey: true,
        productImage: { where: { role: "INLINE" }, select: { fileKey: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }], take: 1 },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: 6,
    }) : [],
    include("ORDER") && permitted("ORDER_VIEW") ? db.order.findMany({ where: { OR: [{ refNo: contains }, { customerName: contains }] }, select: { id: true, refNo: true, customerName: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6 }) : [],
    include("SERVICE") && permitted("SERVICE_VIEW") ? db.serviceRequest.findMany({ where: { OR: [{ refNo: contains }, { product: { title: contains } }, { skuSnapshot: contains }] }, select: { id: true, refNo: true, product: { select: { title: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6 }) : [],
  ]);
  return [
    ...work.map(r => ({ type: "WORK" as const, id: r.id, title: r.title, code: r.personalWorkNumber ? "CV-" + r.personalWorkNumber : null })),
    ...watches.map(r => ({ type: "WATCH" as const, id: r.id, title: r.title || "Đồng hồ", code: r.sku, imageUrl: resolveProductDisplayImage(r) })),
    ...orders.map(r => ({ type: "ORDER" as const, id: r.id, title: r.customerName || r.refNo || "Đơn hàng", code: r.refNo })),
    ...services.map(r => ({ type: "SERVICE" as const, id: r.id, title: r.product?.title || r.refNo || "Phiếu dịch vụ", code: r.refNo })),
  ];
}
