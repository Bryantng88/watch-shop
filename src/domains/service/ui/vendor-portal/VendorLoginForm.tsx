"use client";
import { useRef, useState } from "react";
import { ADMIN_UI, AdminPageCanvas, AdminPageHeader } from "@/domains/shared/ui/admin-design-contract";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
export default function VendorLoginForm() {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const pending = useRef(false);
  return <AdminPageCanvas><div className="mx-auto w-full max-w-sm py-8">
    <AdminPageHeader title="Kỹ thuật đối tác" description="Đăng nhập để xem và cập nhật phiếu shop giao cho bạn." />
    <form className="mt-6 space-y-4" onSubmit={async event => {
      event.preventDefault(); if (pending.current) return;
      const form = new FormData(event.currentTarget);
      pending.current = true; setBusy(true); setError("");
      try {
        const response = await fetch("/api/vendor/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier: form.get("identifier"), password: form.get("password") }) });
        if (response.ok) { window.location.assign("/vendor/technical"); return; }
        setError(response.status === 429 ? "Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi một phút." : "Thông tin đăng nhập không đúng hoặc tài khoản đã bị khóa.");
      } catch { setError("Chưa kết nối được. Vui lòng thử lại."); }
      finally { pending.current = false; setBusy(false); }
    }}>
      <label className="block text-sm">Tên đăng nhập<input name="identifier" required maxLength={254} autoComplete="username" disabled={busy} className={ADMIN_UI.input + " mt-2 min-h-11 w-full px-3"} /></label>
      <label className="block text-sm">Mật khẩu<input name="password" type="password" required maxLength={72} autoComplete="current-password" disabled={busy} className={ADMIN_UI.input + " mt-2 min-h-11 w-full px-3"} /></label>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <AdminButton type="submit" variant="primary" disabled={busy} className="w-full">{busy ? "Đang đăng nhập…" : "Đăng nhập"}</AdminButton>
      <p className={ADMIN_UI.metadata}>Liên hệ shop để được cấp tài khoản hoặc đặt lại mật khẩu.</p>
    </form>
  </div></AdminPageCanvas>;
}
