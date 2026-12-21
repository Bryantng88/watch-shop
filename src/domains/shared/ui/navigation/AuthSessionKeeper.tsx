"use client";
import { useEffect } from "react";
export function AuthSessionKeeper({ vendor = false }: { vendor?: boolean }) {
  useEffect(() => {
    let disposed = false,
      controller: AbortController | undefined,
      nextAttempt = 0;
    const refresh = () => {
      if (
        disposed ||
        controller ||
        document.visibilityState !== "visible" ||
        !navigator.onLine ||
        Date.now() < nextAttempt
      )
        return;
      nextAttempt = Date.now() + 60000;
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 15000);
      void fetch(vendor ? "/api/vendor/auth/session" : "/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      })
        .then((response) => {
          // Network/Cloudflare failures never masquerade as an application logout.
          if (
            !disposed &&
            response.status === 401 &&
            response.headers.get("X-Watchshop-Session") === "1"
          ) {
            const login = vendor ? "/vendor/login" : "/login",
              next = location.pathname + location.search;
            location.assign(login + "?next=" + encodeURIComponent(next));
          }
        })
        .catch(() => {
          /* Retry on a later foreground visit; never log out for an offline failure. */
        })
        .finally(() => {
          clearTimeout(timeout);
          controller = undefined;
        });
    };
    refresh();
    const interval = setInterval(refresh, 5 * 60000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      clearInterval(interval);
      controller?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [vendor]);
  return null;
}
