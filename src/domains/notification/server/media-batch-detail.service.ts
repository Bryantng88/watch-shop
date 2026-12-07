import { prisma } from "@/server/db/client";

/** Membership belongs to this recipient's inbox, not a broad watch-name search or a client-supplied list. */
export async function getMediaInboxBatch(userId: string, batchId: string) {
  if (!/^[\w-]{1,200}$/.test(batchId)) return [];
  const notifications = await prisma.notification.findMany({
    where: { userId, metadata: { path: ["batchId"], equals: batchId } },
    select: { metadata: true },
  });
  const watchIds = [...new Set(notifications.flatMap(row => {
    const metadata = row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata) ? row.metadata : {};
    return Array.isArray(metadata.watchIds) ? metadata.watchIds.filter((id): id is string => typeof id === "string") : [];
  }))];
  if (!watchIds.length) return [];
  return prisma.watch.findMany({ where: { id: { in: watchIds } }, select: { id: true, productId: true, product: { select: { title: true, sku: true } } }, orderBy: { id: "asc" } });
}
