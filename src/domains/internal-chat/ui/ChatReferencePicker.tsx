"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type { ChatReferenceSearchResult } from "../shared/chat.types";
import styles from "./InternalChat.module.css";
const kinds = { WORK: "Công việc", WATCH: "Đồng hồ", ORDER: "Đơn hàng", SERVICE: "Phiếu dịch vụ" };
export function ChatReferencePicker({ search, onSelect, busy }: {
  search: (query: string, signal: AbortSignal) => Promise<ChatReferenceSearchResult[]>;
  onSelect: (result: ChatReferenceSearchResult) => Promise<void>;
  busy: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ChatReferenceSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setResults([]); setError("");
    if (query.trim().length < 2) { setLoading(false); return; }
    setLoading(true);
    const timer = setTimeout(() => {
      void search(query.trim(), controller.signal).then(rows => {
        if (!controller.signal.aborted) setResults(rows);
      }).catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Chưa tìm được nghiệp vụ.");
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, search]);
  return <div className={styles.refFields}>
    <label>Tìm nghiệp vụ<input autoFocus value={query} maxLength={120} disabled={busy}
      onChange={event => setQuery(event.target.value)} placeholder="Tên hoặc mã công việc, đồng hồ, đơn hàng…" /></label>
    <p className={styles.hint}>Chọn kết quả để gắn vào tin nhắn. Người nhận cần quyền xem để mở.</p>
    <div className={styles.referenceResults} aria-busy={loading}>
      {results.map(result => <AdminButton key={result.type + result.id} variant="contextual" density="compact" disabled={busy}
        onClick={() => void onSelect(result)} className={styles.referenceResult}>
        <strong>{result.title}</strong><small>{kinds[result.type]}{result.code ? " · " + result.code : ""}</small>
      </AdminButton>)}
      <p role="status" className={styles.hint}>{busy ? "Đang gắn…" : loading ? "Đang tìm…" : error || (query.trim().length < 2 ? "Nhập ít nhất 2 ký tự để tìm kiếm." : results.length ? "" : "Không có kết quả phù hợp trong phạm vi bạn được xem.")}</p>
    </div>
  </div>;
}
