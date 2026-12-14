import { MediaBindingLifecycle, MediaObjectAvailability, MediaOwnerType, MediaRole } from "@prisma/client";
import { dbOrTx, type DB } from "@/server/db/client";

/** Read durable, watch-owned drafts only. Never promote a draft into the public Cover. */
export async function getWatchCoverDraftRepo(db: DB, productId: string) {
  const client = dbOrTx(db);
  const watch = await client.watch.findUnique({
    where: { productId }, select: { id: true, product: { select: { storefrontImageKey: true } } },
  });
  if (!watch) throw new Error("Không tìm thấy Watch.");
  const binding = await client.mediaBinding.findFirst({
    where: {
      ownerType: MediaOwnerType.WATCH, ownerId: watch.id, role: MediaRole.COVER,
      lifecycle: MediaBindingLifecycle.DRAFT,
      mediaObject: { availability: MediaObjectAvailability.AVAILABLE,
        ...(watch.product.storefrontImageKey ? { storageKey: { not: watch.product.storefrontImageKey } } : {}) },
    },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    select: { mediaObject: { select: { storageKey: true, sourceMediaObject: { select: { storageKey: true, availability: true } } } } },
  });
  if (!binding) return null;
  const object = binding.mediaObject;
  return {
    storageKey: object.storageKey,
    sourceStorageKey: object.sourceMediaObject?.availability === MediaObjectAvailability.AVAILABLE ? object.sourceMediaObject.storageKey : null,
  };
}
