"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminManagementSection } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";

type Account = { userId: string; vendorId: string; isActive: boolean; user: { username: string | null; email: string | null; name: string | null } };
export default function VendorTechnicalAccountPanel({ vendorId, vendorName, eligible, embedded = false, onBusyChange }: { vendorId: string; vendorName?: string; eligible: boolean; embedded?: boolean; onBusyChange?: (busy: boolean) => void }) {
  const [account, setAccount] = useState<Account | null>(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [message,setMessage] = useState("");
  const [username, setUsername] = useState(""), [password, setPassword] = useState("");
  const endpoint = `/api/admin/vendors/${encodeURIComponent(vendorId)}/technical-access`;
  useEffect(() => { const controller = new AbortController(); void fetch(endpoint, { cache: "no-store", signal: controller.signal }).then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.message); setAccount(result.account); setUsername(result.account?.user.username || ""); }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Chưa tải được tài khoản."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [endpoint]);
  async function save(isActive?: boolean) {
    if (!eligible && (!account || isActive !== false)) {setError("NCC cần đang hoạt động và có vai trò Kỹ thuật để tạo hoặc mở tài khoản.");return;}
    if (busy) return; setBusy(true); onBusyChange?.(true); setError(""); setMessage("");
    try {
      const response = await fetch(endpoint, { method: account ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(account ? { isActive: isActive ?? account.isActive, ...(username ? {username} : {}), ...(password ? { password } : {}) } : { username, password }) });
      const result = await response.json();
      if (!response.ok) { setError(result.message || "Chưa lưu được tài khoản."); return; }
      setMessage(account ? "Đã cập nhật tài khoản." : "Đã tạo tài khoản.");
      setAccount(result.account); setUsername(result.account?.user.username || ""); setPassword("");
    } catch { setError("Chưa xác nhận được kết quả. Tải lại trước khi thử lại."); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  const input = ADMIN_UI.input + " mt-1.5 min-h-11 w-full px-3 text-sm";
  const content = <>
    <p className={ADMIN_UI.sectionDescription}>Chỉ truy cập phiếu kỹ thuật được giao. Shop nghiệm thu và chốt tiền.</p>
    {loading ? <p className="mt-3 text-sm text-slate-500">Đang tải...</p> : !eligible && !account ? <p className="mt-4 text-sm text-slate-600">NCC cần đang hoạt động và có vai trò Kỹ thuật mới được tạo tài khoản đăng nhập.</p> : <form className="mt-4 max-w-2xl space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      {!eligible && <p className="text-sm text-slate-600">Chỉ có thể khóa tài khoản. Cần vai trò Kỹ thuật và NCC đang hoạt động để mở lại.</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {account && <p className="text-sm text-slate-700">{account.isActive ? "Đang hoạt động" : "Đã khóa"}</p>}
      <label className="block text-xs text-slate-600">Tên đăng nhập<input disabled={!eligible || busy} required value={username} onChange={event => setUsername(event.target.value)} minLength={2} maxLength={40} className={input} autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
      <label className="block text-xs text-slate-600">{account ? "Mật khẩu mới (để trống nếu giữ nguyên)" : "Mật khẩu đăng nhập"}<input disabled={!eligible || busy} type="password" required={!account} minLength={12} maxLength={72} value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" className={input} /></label>
      <div className="flex flex-wrap gap-2">{eligible && <AdminButton type="submit" variant="primary" disabled={busy}>{account ? "Lưu tài khoản" : "Tạo tài khoản"}</AdminButton>}{account && (account.isActive || eligible) && <AdminButton type="button" variant="secondary" disabled={busy} onClick={() => void save(!account.isActive)}>{account.isActive ? "Khóa truy cập" : "Mở truy cập"}</AdminButton>}</div>
      {message && <p role="status" className="text-sm text-slate-600">{message}</p>}
      {account && <p className={ADMIN_UI.metadata}>Mỗi NCC dùng tài khoản riêng tại cổng kỹ thuật đối tác. Khóa truy cập sẽ chặn cả phiên đang đăng nhập; mở lại không đổi mật khẩu.</p>}
    </form>}
  </>;
  return embedded ? content : <AdminManagementSection title={vendorName ? `Tài khoản NCC · ${vendorName}` : "Tài khoản NCC"}>{content}</AdminManagementSection>;
}


