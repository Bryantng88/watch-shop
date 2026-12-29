import type { DB } from "@/server/db/client";

export async function getStorefrontPublicationStatus(db: DB, productId: string) {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      publishedAt: true,
      storefrontImageKey: true,
      productImage: { where: { role: "COVER", isForStorefront: true }, select: { id: true }, take: 1 },
    },
  });
  return product ? {
    published: Boolean(product.publishedAt),
    hasCover: Boolean(product.storefrontImageKey || product.productImage.length),
  } : null;
}
