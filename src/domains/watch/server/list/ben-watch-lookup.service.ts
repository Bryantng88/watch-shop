import { requirePermission } from "@/server/auth/requirePermission";
import { getAdminWatchList } from "./watch-list.service";
import { benWatchItem, type BenWatchList, type BenWatchSearch } from "../../shared/ben-watch-lookup";

export async function getBenWatchLookup(input: BenWatchSearch): Promise<BenWatchList> {
  const actor = await requirePermission("PRODUCT_VIEW");
  const read = (page: number) => getAdminWatchList({ view: "all", q: input.q, page, pageSize: 25, withTotal: true, meta: "lite",
    audienceSegment: input.segment === "ALL" ? undefined : input.segment,
    saleStatus: input.status === "ALL" ? undefined : input.status });
  let result = await read(input.page);
  const totalPages = Math.max(1, Math.ceil(result.total / 25));
  const page = Math.min(input.page, totalPages);
  if (page !== input.page) result = await read(page);
  // Explicit allow-list: never serialize cost/min prices or the rich admin row.
  return { ...input, page, pageSize: 25, total: result.total, totalPages,
    canQuickPreview: actor.roles.includes("ADMIN") || actor.permissions.includes("TASK_VIEW"),
    items: result.items.map(benWatchItem) };
}
