import { prisma } from "@/server/db/client";
import { mediaStorage } from "@/domains/media/storage";
import { isWorkMediaKey } from "@/domains/media/core/work-media-privacy";
import { getProfileRoot } from "@/server/lib/product-image-storage";
import { copyWebsiteImage } from "./copy-website-image";

/** Cross-domain reads authorize the source; no Watch/Media operational records are written. */
export async function copyWatchImageToWebsite(
  productId: string,
  sourceKey: string,
) {
  if (
    !productId ||
    !sourceKey ||
    sourceKey.length > 1000 ||
    sourceKey.startsWith("/") ||
    sourceKey.includes(String.fromCharCode(92)) ||
    sourceKey.split("/").some((part) => part === "." || part === "..") ||
    [...sourceKey].some((char) => char.charCodeAt(0) < 32) ||
    isWorkMediaKey(sourceKey)
  )
    throw new Error("Ảnh nguồn không hợp lệ.");
  const watch = await prisma.watch.findUnique({
    where: { productId },
    select: { id: true, audienceSegment: true },
  });
  if (!watch) throw new Error("Không tìm thấy Watch.");
  const [image, binding, legacy] = await Promise.all([
    prisma.productImage.findFirst({
      where: { productId, fileKey: sourceKey, role: "GALLERY" },
      select: { id: true },
    }),
    prisma.mediaBinding.findFirst({
      where: {
        ownerType: "WATCH",
        ownerId: watch.id,
        role: "GALLERY",
        lifecycle: { not: "REMOVED" },
        mediaObject: {
          storageKey: sourceKey,
          availability: { notIn: ["MISSING", "QUARANTINED", "DELETED"] },
        },
      },
      select: { id: true },
    }),
    prisma.mediaAsset.findFirst({
      where: { productId, key: sourceKey, status: "CHOSEN", isMissing: false },
      select: { id: true },
    }),
  ]);
  // A newly selected, not-yet-saved photo may still be in the readable Gallery inbox.
  // Reading that inbox is already allowed to PRODUCT_UPDATE staff. Never ingest it.
  const roots = [
    getProfileRoot("edit", watch.audienceSegment),
    getProfileRoot("edit"),
  ].map((root) => (root.endsWith("/") ? root : root + "/"));
  if (
    !image &&
    !binding &&
    !legacy &&
    !roots.some((root) => sourceKey.startsWith(root))
  )
    throw new Error("Ảnh không thuộc gallery hoặc thư viện ảnh được phép.");
  return copyWebsiteImage(sourceKey, mediaStorage);
}
