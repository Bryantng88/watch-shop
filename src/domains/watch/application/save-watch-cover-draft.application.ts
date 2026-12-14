import { MediaBindingLifecycle, MediaOwnerType, MediaRole } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { ingestSelectedMedia } from "@/domains/media/application/media-ingest.service";
import { bindMedia } from "@/domains/media/application/media-binding.service";

/** Persist a selection without changing the confirmed/public Cover or publishing. */
export async function saveWatchCoverDraftApplication(productId: string, storageKey: string) {
  const watch = await prisma.watch.findUnique({ where: { productId }, select: { id: true, audienceSegment: true, mediaPipelineKey: true } });
  if (!watch) throw new Error("Không tìm thấy Watch.");
  const object = await ingestSelectedMedia({ storageKey });
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`watch-cover:${productId}`}, 0))`;
    const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { storefrontImageKey: true } });
    if (product.storefrontImageKey === object.storageKey) return;
    await tx.mediaBinding.updateMany({ where: { ownerType: MediaOwnerType.WATCH, ownerId: watch.id, role: MediaRole.COVER, lifecycle: MediaBindingLifecycle.DRAFT }, data: { lifecycle: MediaBindingLifecycle.REMOVED } });
    await bindMedia({ mediaObjectId: object.id, ownerType: MediaOwnerType.WATCH, ownerId: watch.id, role: MediaRole.COVER,
      audienceSegment: watch.audienceSegment, pipelineKey: watch.mediaPipelineKey, lifecycle: MediaBindingLifecycle.DRAFT }, tx);
  });
  return { storageKey: object.storageKey };
}
