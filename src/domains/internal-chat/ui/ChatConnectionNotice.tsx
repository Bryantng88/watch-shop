"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type { ChatConnection } from "../shared/chat-connection";
import styles from "./InternalChat.module.css";

/** A brief retry stays silent; a sustained outage has one calm, actionable status. */
export function ChatConnectionNotice({ connection, onRetry }: { connection: ChatConnection; onRetry: () => Promise<void> }) {
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setShown(false);
    if (connection !== "reconnecting") return;
    const timer = setTimeout(() => setShown(true), 1500);
    return () => clearTimeout(timer);
  }, [connection]);
  if (connection === "online" || connection === "reconnecting" && !shown) return null;
  return <div className={styles.connectionNotice} role="status" aria-live="polite">
    <span className={styles.connectionDot} aria-hidden="true" />
    <span>{connection === "offline" ? "Đang ngoại tuyến" : "Đang kết nối lại…"}</span>
    <AdminButton variant="quiet" density="compact" disabled={busy} onClick={() => { setBusy(true); void onRetry().catch(() => {}).finally(() => setBusy(false)); }} aria-label="Thử kết nối lại hội thoại">{busy ? "Đang thử…" : "Thử lại"}</AdminButton>
  </div>;
}
