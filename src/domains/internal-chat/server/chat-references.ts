import { resolveProductDisplayImage } from "@/domains/shared/media/server/display-image";
import type { DB } from "@/server/db/client";
import type { ChatActor } from "./chat-access";
import { assertPersonalWorkAccess } from "@/domains/personal-work/server/personal-work.service";
import type { ChatReference, ChatReferenceInput } from "../shared/chat.types";

export async function resolveChatReference(
  db: DB,
  input: ChatReferenceInput,
  actor: ChatActor,
): Promise<ChatReference> {
  const unavailable: ChatReference = {
    ...input,
    title: "Nghiệp vụ không khả dụng",
    href: null,
    available: false,
  };
  const permitted = (code: string) =>
    actor.roles.includes("ADMIN") || actor.permissions.includes(code);
  if (input.type === "WORK") {
    try {
      if (!permitted("TASK_VIEW")) return unavailable;
      await assertPersonalWorkAccess(input.id, actor, "VIEW", db);
      const item = await db.taskItem.findUnique({
        where: { id: input.id },
        select: { title: true },
      });
      if (!item) return unavailable;
      return {
        ...input,
        title: item.title,
        href: `/admin/personal-work?item=${encodeURIComponent(input.id)}`,
        available: true,
      };
    } catch {
      return unavailable;
    }
  }
  if (input.type === "WATCH" && permitted("PRODUCT_VIEW")) {
    const product = await db.product.findUnique({
      where: { id: input.id },
      select: {
        id: true, title: true, watch: { select: { id: true } },
        primaryImageUrl: true, storefrontImageKey: true,
        productImage: { where: { role: "INLINE" }, select: { fileKey: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }], take: 1 },
      },
    });
    if (product?.watch)
      return {
        ...input,
        title: product.title || "Đồng hồ",
        imageUrl: resolveProductDisplayImage(product),
        href: `/admin/watches/${encodeURIComponent(input.id)}`,
        available: true,
      };
  }
  if (input.type === "ORDER" && permitted("ORDER_VIEW")) {
    const order = await db.order.findUnique({
      where: { id: input.id },
      select: { id: true, refNo: true },
    });
    if (order)
      return {
        ...input,
        title: order.refNo || "Đơn hàng",
        href: `/admin/orders/${encodeURIComponent(input.id)}`,
        available: true,
      };
  }
  if (input.type === "SERVICE" && permitted("SERVICE_VIEW")) {
    const service = await db.serviceRequest.findUnique({
      where: { id: input.id },
      select: { id: true, refNo: true },
    });
    if (service)
      return {
        ...input,
        title: service.refNo || "Phiếu dịch vụ",
        href: `/admin/services/${encodeURIComponent(input.id)}`,
        available: true,
      };
  }
  return unavailable;
}

