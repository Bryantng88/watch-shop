"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminDetailSection } from "@/domains/shared/ui/admin-design-contract/AdminDetail";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";

type Account = { userId: string; vendorId: string; isActive: boolean; user: { email: string; name: string | null } };
export default function VendorTechnicalAccountPanel({ vendorId }: { vendorId: string }) {
  const [account, setAccount] = useState<Account | null>(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [email, setEmail] = useState(""), [name, setName] = useState(""), [password, setPassword] = useState("");
  const endpoint = `/api/admin/vendors/${encodeURIComponent(vendorId)}/technical-access`;
  useEffect(() => { const controller = new AbortController(); void fetch(endpoint, { cache: "no-store", signal: controller.signal }).then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.message); setAccount(result.account); }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Chưa tải được tài khoản."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [endpoint]);
  async function save(isActive?: boolean) {
    if (busy) return; setBusy(true); setError("");
    try {
      const response = await fetch(endpoint, { method: account ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(account ? { isActive: isActive ?? account.isActive, ...(password ? { password } : {}) } : { email, name, password }) });
      const result = await response.json();
      if (!response.ok) { setError(result.message || "Chưa lưu được tài khoản."); return; }
      setAccount(result.account); setPassword("");
    } catch { setError("Chưa xác nhận được kết quả. Tải lại trước khi thử lại."); }
    finally { setBusy(false); }
  }
  const input = ADMIN_UI.input + " mt-1.5 min-h-11 w-full px-3 text-sm";
  return <AdminDetailSection title="Tài khoản kỹ thuật ngoài">
    <p className={ADMIN_UI.sectionDescription}>Một tài khoản riêng cho vendor, chỉ truy cập phiếu kỹ thuật đang được giao. Shop nghiệm thu và chốt tiền.</p>
    {loading ? <p className="mt-3 text-sm text-slate-500">Đang tải...</p> : <form className="mt-4 max-w-2xl space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {account ? <p className="text-sm text-slate-700">{account.user.name} · {account.user.email} · {account.isActive ? "Đang hoạt động" : "Đã khóa"}</p> : <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs text-slate-600">Tên người sử dụng<input required value={name} onChange={event => setName(event.target.value)} maxLength={100} className={input} /></label><label className="text-xs text-slate-600">Email đăng nhập<input type="email" required value={email} onChange={event => setEmail(event.target.value)} className={input} autoComplete="off" /></label></div>}
      <label className="block text-xs text-slate-600">{account ? "Mật khẩu mới (để trống nếu giữ nguyên)" : "Mật khẩu đăng nhập"}<input type="password" required={!account} minLength={12} maxLength={72} value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" className={input} /></label>
      <div className="flex flex-wrap gap-2"><AdminButton type="submit" variant="primary" disabled={busy}>{account ? "Lưu tài khoản" : "Tạo tài khoản vendor"}</AdminButton>{account && <AdminButton type="button" variant="secondary" disabled={busy} onClick={() => void save(!account.isActive)}>{account.isActive ? "Khóa truy cập" : "Mở truy cập"}</AdminButton>}</div>
      {account && <p className={ADMIN_UI.metadata}>Đăng nhập tại /login để mở danh sách /vendor/technical.</p>}
    </form>}
  </AdminDetailSection>;
}

