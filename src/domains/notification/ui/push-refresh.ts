"use client";

export const NOTIFICATION_REFRESH_MS = 5000;

// A push is only an invalidation hint. Never trust it for content, counts or
// read receipts: each subscriber reloads through its authenticated endpoint.
export function subscribeNotificationPush(refresh: (kind: string) => void) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => {};
  const changed = (event: MessageEvent) => {
    if (event.data?.type !== "BEN_NOTIFICATION_RECEIVED" || document.visibilityState !== "visible") return;
    refresh(typeof event.data.kind === "string" ? event.data.kind : "");
  };
  navigator.serviceWorker.addEventListener("message", changed);
  return () => navigator.serviceWorker.removeEventListener("message", changed);
}
