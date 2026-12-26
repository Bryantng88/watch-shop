import type { DB } from "@/server/db/client";
import type { Evidence } from "../live-contract";
import { hasAssistantPermission, type AssistantAuthority } from "../capabilities";
import { AssistantError } from "./access";

/** Resolve product references into the existing Work WATCH target identity, on prepare AND apply. */
export async function resolveAssistantWorkWatch(db: DB, actor: AssistantAuthority, domain: string, productId: string, entries: Evidence[]) {
  if (!hasAssistantPermission(actor, "PRODUCT_VIEW")) throw new AssistantError("Không có quyền xem đồng hồ liên kết.", 403);
  if (!["TECHNICAL", "SALES"].includes(domain)) throw new AssistantError("Chọn nhóm Kỹ thuật hoặc Bán hàng để liên kết đồng hồ; Media dùng luồng xử lý Media hiện có.", 409);
  if (!entries.some(e => e.request.tool === "watches.detail" && e.request.productId === productId && e.result.id === productId)) throw new AssistantError("Cần tra cứu lại đồng hồ liên kết trong lượt này.", 409);
  const watch = await db.watch.findUnique({ where: { productId }, select: { id: true, productId: true, product: { select: { title: true, sku: true } } } });
  if (!watch) throw new AssistantError("Đồng hồ liên kết không còn khả dụng.", 409);
  return { id: watch.id, productId: watch.productId, title: watch.product.title, sku: watch.product.sku };
}
