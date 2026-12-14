import { prisma } from "@/server/db/client";
import { getWatchCoverDraftRepo } from "../server/media/watch-cover-draft.repo";

export function getWatchCoverDraftApplication(productId: string) {
  return getWatchCoverDraftRepo(prisma, productId);
}
