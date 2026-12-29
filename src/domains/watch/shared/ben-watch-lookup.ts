import type { WatchRow } from "../ui/list/types";
export type BenWatchSearch = { q: string; page: number; segment: "ALL" | "MEN" | "WOMEN" | "UNISEX"; status: "ALL" | "UNSOLD" | "READY" | "HOLD" | "SOLD" };
export type BenWatchList = BenWatchSearch & {
  total: number; totalPages: number; pageSize: number; canQuickPreview: boolean;
  items: { productId: string; title: string; sku: string; imageUrl: string | null; status: string; statusCode?:string|null; salePrice: number | null }[];
};
/** Pure allow-list mapping: cost/min prices and unrelated row metadata never cross this boundary. */
export function benWatchItem(row: WatchRow): BenWatchList["items"][number] {
  return { productId: row.productId, title: row.title || "Chưa có tên", sku: row.sku || "",
    imageUrl: row.imageUrl || null, status: row.v2Row?.saleStatusLabel || row.statusLabel || "",statusCode:row.v2Row?.saleStatus||row.saleState||null,
    salePrice: row.salePrice ?? row.listPrice ?? null };
}
export function benWatchSearch(params: Record<string, string | string[] | undefined>): BenWatchSearch {
  const first = (key: string) => { const value = params[key]; return (Array.isArray(value) ? value[0] : value) || ""; };
  const page = Number(first("page"));
  const segment = first("segment");
  const status = first("status");
  return { q: first("q").trim().slice(0, 120), page: Number.isSafeInteger(page) && page > 0 ? Math.min(page, 10000) : 1,
    segment: segment === "MEN" || segment === "WOMEN" || segment === "UNISEX" ? segment : "ALL",
    status: status === "UNSOLD" || status === "READY" || status === "HOLD" || status === "SOLD" ? status : "ALL" };
}
export function benWatchHref(input: BenWatchSearch) {
  const query = new URLSearchParams();
  if (input.q) query.set("q", input.q);
  if (input.segment !== "ALL") query.set("segment", input.segment);
  if (input.status !== "ALL") query.set("status", input.status);
  if (input.page > 1) query.set("page", String(input.page));
  return "/admin/ben/watches" + (query.size ? `?${query}` : "");
}
