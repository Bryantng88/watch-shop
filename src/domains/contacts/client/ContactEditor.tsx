"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";
import { uiFeedbackMessage } from "@/domains/shared/feedback/read-ui-response";
import { PageEditingState } from "@/domains/shared/feedback/PageFeedback";
import { AdminManagementButton as Button, AdminManagementField as Field, ADMIN_MANAGEMENT as s, ADMIN_MANAGEMENT_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import { VENDOR_BUSINESS_ROLES, VENDOR_BUSINESS_ROLE_LABELS, vendorBusinessRoles, type VendorBusinessRole } from "@/domains/vendor/shared/vendor-business-roles";
import type { ContactKind, DirectoryContact } from "../shared/contact-directory";
type Draft = { id?: string; updatedAt?: string; name: string; phone: string; email: string; address: string; businessRoles?: VendorBusinessRole[]; bankName?: string; bankAcc?: string };
const empty = (): Draft => ({ name: "", phone: "", email: "", address: "" });
export function useContactEditor(kind: ContactKind) {
  const dialog = useAppDialog();
  const notify = useNotify();
  const router = useRouter();
  const [reload, setReload] = useState(0);
  const [savedContact, setSavedContact] = useState<DirectoryContact | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [initial, setInitial] = useState("");
  const [saveError, setSaveError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string,string[]>>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const editor = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState("");
  const dirty = draft !== null && JSON.stringify(draft) !== initial;
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", guard); return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const canLeave = useCallback(async () => !dirty || await dialog.confirm({ title: "Bỏ thay đổi chưa lưu?", message: "Nội dung liên hệ đang sửa chưa được lưu.", confirmText: "Bỏ thay đổi", cancelText: "Tiếp tục sửa" }), [dirty, dialog]);
  useEffect(() => {
    if (!dirty) return;
    const navigate = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin || (destination.pathname === window.location.pathname && destination.search === window.location.search)) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (savingRef.current) return;
      void (async () => { if (await canLeave()) { setDraft(null); router.push(destination.pathname + destination.search + destination.hash); } })();
    };
    document.addEventListener("click", navigate, true);
    return () => document.removeEventListener("click", navigate, true);
  }, [dirty, canLeave, router]);
  async function open(item?: DirectoryContact) {
    if (savingRef.current || !await canLeave()) return;
    const value = item ? { id: item.id, updatedAt: item.updatedAt, name: item.name, phone: item.phone || "", email: item.email || "", address: item.address || "", ...(kind === "vendors" ? { businessRoles: vendorBusinessRoles(item), ...(item.bankName !== undefined ? {bankName:item.bankName || ""} : {}), ...(item.bankAcc !== undefined ? {bankAcc:item.bankAcc || ""} : {}) } : {}) } : { ...empty(), ...(kind === "vendors" ? { businessRoles: ["TRADE" as const], bankName:"", bankAcc:"" } : {}) };
    setDraft(value); setInitial(JSON.stringify(value)); setSaveError(""); setFieldErrors({}); setMessage("");
    requestAnimationFrame(() => { editor.current?.scrollIntoView({ block: "nearest" }); editor.current?.querySelector<HTMLInputElement>("input")?.focus(); });
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || savingRef.current) return;
    savingRef.current = true; setSaving(true); setSaveError(""); setFieldErrors({});
    try {
      const response = await fetch("/api/admin/contacts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ...draft }) });
      const result = await response.json().catch(() => { throw new Error("Không lưu được liên hệ. Vui lòng thử lại."); });
      if (!response.ok) { setFieldErrors(result.fields || {}); requestAnimationFrame(() => editor.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()); throw new Error(result.error || "Không lưu được liên hệ."); }
      setSavedContact(result.item); setDraft(null); notify.success("Đã lưu thông tin liên hệ."); setReload(value => value + 1);
    } catch (reason) { setSaveError(uiFeedbackMessage(reason, "Không lưu được liên hệ. Vui lòng thử lại.")); }
    finally { savingRef.current = false; setSaving(false); }
  }
  return {kind, draft, setDraft, dirty, saving, editor, fieldErrors, saveError, message, reload, canLeave, open, save, setReload, savedContact};
}
export function ContactEditorForm({state}: {state: ReturnType<typeof useContactEditor>}) {
  const {kind, draft, setDraft, dirty, saving, editor, fieldErrors, saveError, canLeave, save, setReload} = state;
  const [message, setMessage] = useState("");
  if (!draft) return null;
  return <div style={ADMIN_MANAGEMENT_STYLE} className={s.editorHost}>
    {draft && <form ref={editor} data-admin-form className={`${s.form} ${s.editor}`} aria-label={draft.id ? "Sửa liên hệ" : "Thêm liên hệ"} onSubmit={event => void save(event)}>
      <div className={s.editorHeading}><h3 className={s.sectionTitle}>{draft.id ? `Sửa ${draft.name}` : "Thêm liên hệ"}</h3><PageEditingState dirty={dirty} saving={saving} /></div>
      <fieldset disabled={saving}><div className={s.grid}>
        {([['name','Tên liên hệ'],['phone','Số điện thoại'],['email','Email'],['address','Địa chỉ']] as const).map(([key,label]) => <Field key={key} label={label} type={key === "email" ? "email" : key === "phone" ? "tel" : "text"} required={key === "name" || (kind === "customers" && key === "phone")} maxLength={key === "name" ? 200 : key === "phone" ? 32 : key === "email" ? 254 : 1000} value={draft[key]} error={fieldErrors[key]?.[0]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />)}
        {kind === "vendors" && draft.bankAcc !== undefined && <>
          <Field label="Ngân hàng" maxLength={200} value={draft.bankName || ""} error={fieldErrors.bankName?.[0]} onChange={event => setDraft({...draft,bankName:event.target.value})}/>
          <Field label="Số tài khoản ngân hàng" type="text" maxLength={100} value={draft.bankAcc} error={fieldErrors.bankAcc?.[0]} onChange={event => setDraft({...draft,bankAcc:event.target.value})}/>
        </>}
      </div>
        {kind === "vendors" && <fieldset className="mt-4" aria-describedby={fieldErrors.businessRoles ? "vendor-role-error" : undefined}>
          <legend className="text-xs font-medium text-slate-600">Vai trò nhà cung cấp</legend>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-3">{VENDOR_BUSINESS_ROLES.map(role => <label key={role} className="flex min-h-11 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={draft.businessRoles?.includes(role) || false} onChange={event => setDraft({ ...draft, businessRoles: event.target.checked ? [...(draft.businessRoles || []), role] : draft.businessRoles?.filter(value => value !== role) })} />{VENDOR_BUSINESS_ROLE_LABELS[role]}</label>)}</div>
          {fieldErrors.businessRoles && <p id="vendor-role-error" className={s.error}>{fieldErrors.businessRoles[0]}</p>}
        </fieldset>}
      </fieldset>
      {saveError && <p role="alert" className={s.error}>{saveError} {draft.id && <Button disabled={saving} onClick={() => { setReload(v => v + 1); setMessage("Đã yêu cầu tải lại danh sách. Bản đang sửa vẫn được giữ để đối chiếu."); }}>Tải lại danh sách</Button>}</p>}
      <div className={s.actions}><Button disabled={saving} onClick={() => { void (async () => { if (await canLeave()) setDraft(null); })(); }}>Hủy</Button><Button type="submit" primary pending={saving} pendingLabel="Đang lưu…">Lưu liên hệ</Button></div>
    </form>}
    {message && <p role="status" className={s.metadata}>{message}</p>}
  </div>;
}

