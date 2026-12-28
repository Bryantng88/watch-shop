"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminAvatarImage } from "@/domains/shared/ui/admin-design-contract/AdminAvatarImage";
import { Watch } from "lucide-react";
import type { ChatReferenceInput, ChatReferenceSearchResult } from "../shared/chat.types";
import styles from "./InternalChat.module.css";
const kinds = { WORK: "Công việc", WATCH: "Đồng hồ", ORDER: "Đơn hàng", SERVICE: "Phiếu dịch vụ" };
export function ChatReferencePicker({ search, onSelect, busy, kind, initialQuery = "", onDismiss }: {
  search: (query: string, signal: AbortSignal, kind?: ChatReferenceInput["type"]) => Promise<ChatReferenceSearchResult[]>;
  onSelect: (result: ChatReferenceSearchResult) => Promise<void>;
  busy: boolean;
  kind?: ChatReferenceInput["type"];
  initialQuery?: string;
  onDismiss?: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<ChatReferenceSearchResult[]>([]);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setResults([]); setError(""); setSelected(0);
    if (!kind && query.trim().length < 2) { setLoading(false); return; }
    setLoading(true);
    const timer = setTimeout(() => {
      void search(query.trim(), controller.signal, kind).then(rows => {
        if (!controller.signal.aborted) setResults(rows);
      }).catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Chưa tìm được nghiệp vụ.");
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, search, kind]);
  return <div className={styles.refFields} onKeyDown={event => {
    if(event.key === "Escape") {event.preventDefault();event.stopPropagation();onDismiss?.();}
    if(event.key === "ArrowDown" || event.key === "ArrowUp") {event.preventDefault();setSelected(index => results.length ? (index + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length : 0);}
    if(event.key === "Enter" && !event.nativeEvent.isComposing) {event.preventDefault();if(!busy && results[selected]) void onSelect(results[selected]);}
  }}>
    <label>Tìm nghiệp vụ<input autoFocus value={query} maxLength={120} disabled={busy}
      onChange={event => setQuery(event.target.value)} placeholder={kind ? `Tìm ${kinds[kind].toLowerCase()} theo tên hoặc mã…` : "Tên hoặc mã công việc, đồng hồ, đơn hàng…"} /></label>
    {!kind && <p className={styles.hint}>Chọn kết quả để gắn vào tin nhắn. Người nhận cần quyền xem để mở.</p>}
    <div className={styles.referenceResults} aria-busy={loading}>
      {results.map((result,index) => <AdminButton key={result.type + result.id} variant="contextual" density="compact" disabled={busy} data-highlighted={selected===index}
        onClick={() => void onSelect(result)} className={styles.referenceResult}>
        {result.type === "WATCH" && <span className={styles.referenceThumbnail} aria-hidden="true">
          {result.imageUrl ? <AdminAvatarImage src={result.imageUrl} loading="lazy" fallback={<Watch size={20}/>}/> : <Watch size={20}/>}
        </span>}
        <span className={styles.referenceResultCopy}><strong>{result.title}</strong><small>{kinds[result.type]}{result.code ? " · " + result.code : ""}</small></span>
      </AdminButton>)}
      <p role="status" className={styles.hint}>{busy ? "Đang gắn…" : loading ? "Đang tìm…" : error || (!kind && query.trim().length < 2 ? "Nhập ít nhất 2 ký tự để tìm kiếm." : results.length ? "" : "Không có kết quả phù hợp trong phạm vi bạn được xem.")}</p>
    </div>
  </div>;
}
