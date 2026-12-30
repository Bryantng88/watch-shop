import type { WatchListResult } from "@/domains/watch/ui/list/types";

export function scrubWatchListSensitivePrices(result: WatchListResult): WatchListResult {
    return {
        ...result,
        ...(result.priceTotals ? { priceTotals: {
            currency: result.priceTotals.currency,
            matchedCount: result.priceTotals.matchedCount,
            sale: result.priceTotals.sale,
        } } : {}),
        items: result.items.map((item) => ({
            ...item,
            costPrice: null,
            minPrice: null,
        })),
    };
}
