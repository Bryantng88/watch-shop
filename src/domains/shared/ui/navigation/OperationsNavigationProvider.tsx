"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { canReadUnpaidArea, isUnpaidArea, operationsEntries, type OperationsActor, type OperationsArea } from "./operations-navigation";

const Actor = createContext<OperationsActor | null>(null);
export function OperationsNavigationProvider({ actor, children }: { actor: OperationsActor; children: ReactNode }) {
  return <Actor.Provider value={actor}>{children}</Actor.Provider>;
}
export function useOperationsNavigation() {
  const actor = useContext(Actor);
  return actor ? { actor, entries: operationsEntries(actor) } : null;
}
/** One bounded read for the visible module; no polling or financial mutations. */
export function useUnpaidCaseCount(area?: OperationsArea, enabled = true) {
  const actor = useContext(Actor);
  const allowed = !!actor && isUnpaidArea(area) && canReadUnpaidArea(actor, area);
  const [result, setResult] = useState<{ area: string; count: number } | null>(null);
  useEffect(() => {
    if (!enabled || !allowed || !area) return;
    let controller: AbortController | undefined;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      controller?.abort(); const request = new AbortController(); controller = request;
      void fetch(`/api/admin/payments/unpaid-cases?area=${area}&summary=1`, { cache: "no-store", signal: request.signal })
        .then(async response => { if (!response.ok) throw Error("Unavailable count"); const data = await response.json(); if (!request.signal.aborted && Number.isSafeInteger(data.allCount) && data.allCount >= 0) setResult({ area, count: data.allCount }); })
        .catch(() => { if (!request.signal.aborted) setResult(null); });
    };
    load(); window.addEventListener("focus", load);
    return () => { controller?.abort(); window.removeEventListener("focus", load); };
  }, [area, allowed, enabled]);
  return { allowed, count: result && result.area === area ? result.count : undefined };
}
