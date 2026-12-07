import { prisma } from "@/server/db/client";
import { invalidatePublicCatalogFacets } from "@/domains/storefront/server/public-catalog-facet-cache";
import { normalizeWatchSpecInput } from "../shared";
import type { UpsertWatchSpecInput } from "../shared";
import { upsertWatchSpecRepo } from "./watch-spec.repo";

export async function updateWatchSpec(input: UpsertWatchSpecInput) {
  const normalized = normalizeWatchSpecInput(input);

  if (normalized.boxIncluded !== undefined) {
    await prisma.watch.updateMany({
      where: { productId: normalized.productId },
      data: {
        hasBox: Boolean(normalized.boxIncluded),
        updatedAt: new Date(),
      },
    });
  }

  const result = await upsertWatchSpecRepo(prisma as any, normalized);
  invalidatePublicCatalogFacets();
  return result;
}
