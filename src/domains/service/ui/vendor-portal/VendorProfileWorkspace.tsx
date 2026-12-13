"use client";
import { useEffect, useRef, useState } from "react";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract/admin-ui.tokens";
import { AdminAnchorAction, AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminPageCanvas, AdminPageHeader } from "@/domains/shared/ui/admin-design-contract/AdminPage";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import { Camera } from "lucide-react";
import { AdminGroupedPanel } from "@/domains/shared/ui/admin-design-contract/AdminGroupedPanel";
import type { VendorProfile } from "../../shared/vendor-account";

async function avatarFile(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) throw Error("Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.");
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 10000000) throw Error("Chọn ảnh nhỏ hơn 10 megapixel.");
    const canvas = document.createElement("canvas"); canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext("2d"); if (!ctx) throw Error("Chưa đọc được ảnh.");
    const size = Math.min(image.width, image.height);
    ctx.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 128, 128);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally { image.close(); }
}

export default function VendorProfileWorkspace({ initial }: { initial: VendorProfile }) {
  const [profile, setProfile] = useState(initial), [email, setEmail] = useState(initial.email), [phone, setPhone] = useState(initial.phone), [bankName, setBankName] = useState(initial.bankName), [bankAcc, setBankAcc] = useState(initial.bankAcc), [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [currentPassword, setCurrentPassword] = useState(""), [password, setPassword] = useState(""), [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false), [imageBusy, setImageBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const inFlight = useRef(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const dirty = email !== profile.email || phone !== profile.phone || bankName !== profile.bankName || bankAcc !== profile.bankAcc || avatar !== undefined;
  const draft = dirty || !!currentPassword || !!password || !!repeat;
  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  const disabled = busy || imageBusy;
  function apply(next: VendorProfile) { setProfile(next); setEmail(next.email); setPhone(next.phone); setBankName(next.bankName); setBankAcc(next.bankAcc); setAvatar(undefined); }
  async function save(changePassword = false) {
    if (inFlight.current || imageBusy) return;
    if (changePassword && (dirty || password !== repeat)) { setError(dirty ? "Lưu hồ sơ trước khi đổi mật khẩu." : "Hai mật khẩu mới chưa khớp."); return; }
    inFlight.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(changePassword ? "/api/vendor/profile/password" : "/api/vendor/profile", { method: changePassword ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changePassword ? { currentPassword, password } : { userVersion: profile.userVersion, vendorVersion: profile.vendorVersion, email, phone, bankName, bankAcc, ...(avatar !== undefined ? { avatar } : {}) }) });
      const result = await response.json(); if (!response.ok) throw Error(result.message || "Chưa lưu được hồ sơ.");
      if (changePassword) {
        setCurrentPassword(""); setPassword(""); setRepeat("");
        const updated = await fetch("/api/vendor/profile", { cache: "no-store" });
        if (!updated.ok) throw Error("Mật khẩu đã đổi. Tải lại để tiếp tục sửa hồ sơ.");
        apply((await updated.json()).profile);
      } else apply(result.profile);
      setMessage(changePassword ? "Đã đổi mật khẩu." : "Đã lưu hồ sơ.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Chưa xác nhận được kết quả. Tải lại trước khi thử lại."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  const input = ADMIN_UI.input + " mt-1.5 min-h-11 w-full px-3 text-sm";
  return <AdminPageCanvas className="px-4 py-5 sm:px-6">
    <div className="mx-auto w-full max-w-3xl space-y-6">
    <AdminPageHeader title="Hồ sơ của tôi" description={`${profile.name} · ${profile.username || ""}`} meta={<AdminAnchorAction href={profile.portalHome || "/vendor/technical"} variant="secondary" onClick={event => { if (draft && !window.confirm("Bạn có thay đổi chưa lưu. Rời trang?")) event.preventDefault(); }}>{profile.portalHome === "/vendor/reconciliation" ? "Đối chiếu công nợ" : "Phiếu kỹ thuật"}</AdminAnchorAction>} />
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}{message && <p role="status" className="text-sm text-slate-600">{message}</p>}
      <AdminGroupedPanel title="Thông tin liên hệ & ngân hàng">
        <form className="space-y-5" onSubmit={event => { event.preventDefault(); void save(); }}>
          <div className="flex flex-wrap items-center gap-4">
            <AdminUserAvatar user={{ name: profile.name, avatarUrl: avatar === undefined ? profile.avatarUrl : avatar }} className="!h-16 !w-16" />
            <div className="flex flex-wrap items-center gap-2">
              <AdminButton type="button" variant="secondary" disabled={disabled} onClick={() => avatarInput.current?.click()}><Camera aria-hidden="true" className={`h-4 w-4 ${ADMIN_UI.supportingActionIcon}`} />{imageBusy ? "Đang đọc ảnh…" : "Đổi ảnh đại diện"}</AdminButton>
              <input ref={avatarInput} aria-label="Ảnh đại diện" type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} className="sr-only" onChange={async event => { const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; setImageBusy(true); setError(""); try { setAvatar(await avatarFile(file)); } catch (cause) { setError(cause instanceof Error ? cause.message : "Chưa đọc được ảnh."); } finally { setImageBusy(false); } }} />
              {(avatar === undefined ? profile.avatarUrl : avatar) && <AdminButton type="button" variant="quiet" disabled={disabled} onClick={() => setAvatar(null)}>Bỏ ảnh</AdminButton>}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-slate-600">Số điện thoại<input aria-label="Số điện thoại" type="tel" autoComplete="tel" maxLength={30} disabled={disabled} value={phone} onChange={event => setPhone(event.target.value)} className={input} /></label>
            <label className="text-xs text-slate-600">Email<input aria-label="Email" type="email" autoComplete="email" maxLength={254} disabled={disabled} value={email} onChange={event => setEmail(event.target.value)} className={input} /></label>
            <label className="text-xs text-slate-600">Ngân hàng<select aria-label="Ngân hàng" disabled={disabled} value={bankName} onChange={event => setBankName(event.target.value)} className={input}><option value="">Chọn ngân hàng</option>{profile.banks.map(bank => <option key={bank} value={bank}>{bank}</option>)}</select></label>
            <label className="text-xs text-slate-600">Số tài khoản<input aria-label="Số tài khoản" autoComplete="off" maxLength={80} disabled={disabled} value={bankAcc} onChange={event => setBankAcc(event.target.value)} className={input} /></label>
          </div>
          <p className={ADMIN_UI.metadata}>Thông tin liên hệ và ngân hàng được đồng bộ với hồ sơ nhà cung cấp của shop.</p>
          <div className="flex justify-end"><AdminButton type="submit" variant="primary" disabled={disabled || !dirty}>Lưu hồ sơ</AdminButton></div>
        </form>
      </AdminGroupedPanel>
      <AdminGroupedPanel title="Đổi mật khẩu">
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(true); }}>
          <label className="block text-xs text-slate-600">Mật khẩu hiện tại<input aria-label="Mật khẩu hiện tại" required type="password" autoComplete="current-password" maxLength={256} disabled={disabled} value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} className={input} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-slate-600">Mật khẩu mới<input aria-label="Mật khẩu mới" required type="password" autoComplete="new-password" minLength={6} maxLength={72} disabled={disabled} value={password} onChange={event => setPassword(event.target.value)} className={input} /></label>
            <label className="text-xs text-slate-600">Nhập lại mật khẩu mới<input aria-label="Nhập lại mật khẩu mới" required type="password" autoComplete="new-password" minLength={6} maxLength={72} disabled={disabled} value={repeat} onChange={event => setRepeat(event.target.value)} className={input} /></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className={ADMIN_UI.metadata}>Tối thiểu 6 ký tự.</p><AdminButton type="submit" variant="primary" disabled={disabled || dirty}>Đổi mật khẩu</AdminButton></div>
        </form>
      </AdminGroupedPanel>
    </div>
  </AdminPageCanvas>;
}
