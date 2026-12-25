"use client";
import {AdminWorkspaceCreate,AdminWorkspaceControls,AdminWorkspaceManagement} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";

import {roleDisplayName,roleDisplayNames} from "@/domains/shared/identity/role-presentation";
import {AdminSearchField} from "@/domains/shared/ui/admin-design-contract/AdminSearchField";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {UserAvatarField} from "@/domains/user/ui/UserAvatarField";
import { userListStatus } from "@/domains/user/shared/user-list-filter";
import {accountEmailInput,isPlaceholderAccountEmail} from "@/domains/user/shared/login-identity";
import { AdminListFooter } from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import { AdminLinkAction } from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";


import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useRouter } from "next/navigation";
import { AdminRefreshAction } from "@/domains/shared/ui/admin-design-contract/AdminToolbarControls";
import { Plus, Shield, Search } from "lucide-react";

import { AdminManagementSection, AdminManagementField as Field, AdminManagementButton as Button, ADMIN_MANAGEMENT as s } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import { useAppDialog } from "@/domains/shared/feedback/AppDialogProvider";
import { useNotify } from "@/domains/shared/feedback/AppToastProvider";

import { PageNotice, PageEditingState } from "@/domains/shared/feedback/PageFeedback";
import { uiFeedbackMessage } from "@/domains/shared/feedback/read-ui-response";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";

type Role = { id: string; name: string; description: string | null; permissions: string[] };
type UserItem = {
    avatarUrl?:string|null;
    collaboration:{manageGroups:boolean;quotaMb:number};
    id: string;
    email: string;
    username?: string | null;
    isVendorAccount?: boolean;
    name: string | null;
    roles: Array<{ id: string; name: string }>;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
};
type EditorState = {
    avatarUrl?:string|null;
    avatarFile?:File|null;
    collaboration?:{manageGroups:boolean;quotaMb:number};
    id?: string;
    username: string;
    email: string;
    name: string;
    password: string;
    roleIds: string[];
    isActive: boolean;
};
type PageProps = {
    items: UserItem[];
    roles: Role[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    rawSearchParams: Record<string, string | string[] | undefined>;
    canCreate: boolean;
    canUpdate: boolean;
    canManageRoles: boolean;
    canManageCollaboration:boolean;
    canManageAvatar?:boolean;
};

function dateText(value: string) {
    return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value));
}

function paramsFromRecord(raw: PageProps["rawSearchParams"]) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
        if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
        else if (value !== undefined) params.set(key, value);
    }
    return params;
}

function UserEditor({ state, roles, busy, dirty, error, onChange, onClose, onSave, passwordMinimum = 8, focusStorage = false,canManageAvatar=false }: {
    state: EditorState; roles: Role[]; busy: boolean; dirty: boolean; error: string;
    onChange: (patch: Partial<EditorState>) => void; onClose: () => void; onSave: () => void;
    passwordMinimum?: number; focusStorage?: boolean;canManageAvatar?:boolean;
}) {
    const editorRef = useRef<HTMLFormElement>(null);
    useEffect(() => { editorRef.current?.scrollIntoView({ block: "nearest" }); const input=editorRef.current?.querySelector<HTMLInputElement>(focusStorage?'input[name=personalStorageQuotaMb]':"input:not([type=file])");input?.focus();input?.scrollIntoView({block:"nearest"}); }, [state.id,focusStorage]);
    const selectedPermissions = useMemo(() => new Set(roles.filter(role => state.roleIds.includes(role.id)).flatMap(role => role.permissions)).size, [roles, state.roleIds]);
    return <form ref={editorRef} data-admin-form className={`${s.form} ${s.editor}`} aria-label={state.id ? "Chỉnh sửa người dùng" : "Tạo người dùng"} onSubmit={event => { event.preventDefault(); onSave(); }}>
        <div className={s.editorHeading}><h3 className={s.sectionTitle}>{state.id ? "Chỉnh sửa người dùng" : "Tạo người dùng"}</h3><PageEditingState dirty={dirty} saving={busy} /></div>
        <fieldset disabled={busy} className={s.form}>
            {canManageAvatar&&state.id&&<UserAvatarField name={state.name} avatarUrl={state.avatarUrl} file={state.avatarFile} disabled={busy} onChange={onChange}/>}
            <div className={s.grid}>
                <Field label="Tên hiển thị" value={state.name} onChange={event => onChange({ name: event.target.value })} autoComplete="off" />
                <Field label="Tên đăng nhập" value={state.username} onChange={event => onChange({ username: event.target.value })} autoComplete="off" />
                <Field label="Email người dùng" required={!state.id} placeholder="ten@gmail.com" type="email" value={state.email} onChange={event => onChange({ email: event.target.value })} autoComplete="off" />
                <Field label={state.id ? "Mật khẩu mới (để trống nếu giữ nguyên)" : "Mật khẩu (bắt buộc)"} type="password" required={!state.id} minLength={passwordMinimum} value={state.password} onChange={event => onChange({ password: event.target.value })} autoComplete="new-password" />
            </div>
            <p className={s.metadata}>Dùng email Google hoặc email đang sử dụng. Vẫn đăng nhập bằng email / tên đăng nhập và mật khẩu hiện tại; chưa liên kết Google.</p>
            <label className={s.checkRow}><input type="checkbox" checked={state.isActive} onChange={event => onChange({ isActive: event.target.checked })} /><span><strong>Tài khoản hoạt động</strong><span className={s.metadata}>Cho phép đăng nhập và sử dụng hệ thống.</span></span></label>
            {state.collaboration&&<>
            <div className={s.editorHeading}><h3 className={s.sectionTitle}>Trao đổi & Kho riêng</h3></div>
            <label className={s.checkRow}><input type="checkbox" checked={state.collaboration.manageGroups} onChange={e=>onChange({collaboration:{...state.collaboration!,manageGroups:e.target.checked}})}/><span><strong>Tạo và quản lý nhóm</strong><span className={s.metadata}>Chỉ quản lý nhóm người dùng này tạo. Admin quản lý tất cả nhóm.</span></span></label>
            <Field name="personalStorageQuotaMb" label="Dung lượng Kho riêng (MB)" type="number" min={0} max={1048576} step={1} required value={state.collaboration.quotaMb} onChange={e=>onChange({collaboration:{...state.collaboration!,quotaMb:e.target.valueAsNumber}})}/>
            <p className={s.metadata}>0 MB: chưa cho phép upload. Tệp đã lưu không tự xóa; giảm hạn mức chỉ chặn upload mới khi hết chỗ.</p>
            </>}
            <div className={s.editorHeading}><h3 className={s.sectionTitle}>Vai trò truy cập</h3><span className={s.metadata}>{state.roleIds.length} vai trò · {selectedPermissions} quyền hiệu lực</span></div>
            <div className={s.checkList}>{roles.map(role => <label key={role.id} className={s.checkRow}><input type="checkbox" checked={state.roleIds.includes(role.id)} onChange={event => onChange({ roleIds: event.target.checked ? [...state.roleIds, role.id] : state.roleIds.filter(id => id !== role.id) })} /><span><strong>{roleDisplayName(role.name,"Vai trò tùy chỉnh")}</strong><span className={s.metadata}>{role.description || `${role.permissions.length} quyền`}</span></span></label>)}</div>
        </fieldset>
        {error && <PageNotice title="Không thể lưu người dùng">{error}</PageNotice>}
        <div className={s.actions}><Button disabled={busy} onClick={onClose}>Hủy</Button><Button type="submit" primary pending={busy} pendingLabel="Đang lưu…">{state.id ? "Lưu thay đổi" : "Tạo tài khoản"}</Button></div>
    </form>;
}

export default function UserListPageClient(props: PageProps) {
    const { items, roles, total, page, totalPages, rawSearchParams, canCreate, canUpdate, canManageRoles } = props;
    const status = userListStatus(rawSearchParams.status);
    const clearSearchParams = paramsFromRecord(rawSearchParams);
    clearSearchParams.delete("q");
    clearSearchParams.delete("page");
    clearSearchParams.set("status", status);
    const router = useRouter();
    const notify = useNotify();
    const dialog = useAppDialog();
    const [editor, setEditor] = useState<EditorState | null>(() =>
        canCreate && rawSearchParams.create === "1"
            ? { username: "", email: "", name: "", password: "", roleIds: roles[0] ? [roles[0].id] : [], isActive: true,...(props.canManageCollaboration?{collaboration:{manageGroups:false,quotaMb:0}}:{}) }
            : null
    );
    const [focusStorage,setFocusStorage]=useState(false);
    const [busy, setBusy] = useState(false);
    const [saveError, setSaveError] = useState("");
    const busyRef = useRef(false);
    const initial = useRef(JSON.stringify(editor));
    const dirty = editor !== null && JSON.stringify(editor) !== initial.current;
    const canLeave = useCallback(async () => !busyRef.current && (!dirty || await dialog.confirm({ title: "Bỏ thay đổi chưa lưu?", message: "Thông tin người dùng đang sửa chưa được lưu.", confirmText: "Bỏ thay đổi", cancelText: "Tiếp tục sửa" })), [dirty, dialog]);
    useEffect(() => {
        if (!dirty) return;
        const guard = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", guard);
        return () => window.removeEventListener("beforeunload", guard);
    }, [dirty]);
    useEffect(() => {
        if (!editor) return;
        const navigate = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
            const link = event.target.closest<HTMLAnchorElement>("a[href]");
            if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
            const destination = new URL(link.href, location.href);
            if (destination.origin !== location.origin || (destination.pathname === location.pathname && destination.search === location.search)) return;
            event.preventDefault(); event.stopImmediatePropagation();
            void (async () => { if (await canLeave()) { setEditor(null); router.push(destination.pathname + destination.search + destination.hash); } })();
        };
        document.addEventListener("click", navigate, true);
        return () => document.removeEventListener("click", navigate, true);
    }, [editor, canLeave, router]);
    async function openEditor(value: EditorState, storage = false) { if (!await canLeave()) return; setFocusStorage(storage); initial.current = JSON.stringify(value); setSaveError(""); setEditor(value); }
    async function closeEditor() { if (await canLeave()) setEditor(null); }

    const currentQuery = Array.isArray(rawSearchParams.q) ? rawSearchParams.q[0] : rawSearchParams.q;

    function pageHref(nextPage: number) {
        const params = paramsFromRecord(rawSearchParams);
        params.set("page", String(nextPage));
        return `/admin/users?${params.toString()}`;
    }

    function createUser() {
        openEditor({ username: "", email: "", name: "", password: "", roleIds: roles[0] ? [roles[0].id] : [], isActive: true,...(props.canManageCollaboration?{collaboration:{manageGroups:false,quotaMb:0}}:{}) });
    }

    function editUser(user: UserItem, storage = false) {
        openEditor({ id: user.id, avatarUrl:user.avatarUrl??null,avatarFile:null,username: user.username || "", email: isPlaceholderAccountEmail(user.email)?"":user.email, name: user.name ?? "", password: "", roleIds: user.roles.map((role) => role.id), isActive: user.isActive,...(props.canManageCollaboration?{collaboration:user.collaboration}:{}) },storage);
    }

    async function saveUser() {
        if (!editor || busyRef.current) return;
        if ((!editor.id && !editor.email.trim()) || (!editor.id && editor.password.length < 8) || !editor.roleIds.length) {
            setSaveError("Vui lòng nhập email, mật khẩu tối thiểu 8 ký tự và chọn ít nhất một vai trò.");
            return;
        }
        const existing=items.find(user=>user.id===editor.id);
        const keepLegacy=Boolean(existing&&isPlaceholderAccountEmail(existing.email)&&!editor.email.trim());
        const email=keepLegacy?undefined:accountEmailInput.safeParse(editor.email);
        if(email&&!email.success){setSaveError(email.error.issues[0]?.message||"Email không hợp lệ.");return;}
        busyRef.current = true; setBusy(true); setSaveError("");
        try {
            let avatar=editor.avatarUrl;
            if(props.canManageAvatar&&editor.id&&editor.avatarFile){
                const form=new FormData();form.set("file",editor.avatarFile);
                const uploaded=await fetch(`/api/admin/users/${editor.id}/avatar`,{method:"POST",body:form});
                const result=await uploaded.json().catch(()=>null);
                if(!uploaded.ok||typeof result?.avatarUrl!=="string")throw new Error(result?.message||"Chưa tải được ảnh đại diện.");
                avatar=result.avatarUrl;
                setEditor(current=>current?{...current,avatarUrl:avatar,avatarFile:null}:current);
            }
            const {avatarFile:_file,avatarUrl:_avatar,...fields}=editor;
            void _file;void _avatar;
            const response = await fetch(editor.id ? `/api/admin/users/${editor.id}` : "/api/admin/users", {
                method: editor.id ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({...fields,email:email?.success?email.data:undefined,...(props.canManageAvatar&&editor.id?{avatarUrl:avatar}: {})}),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(data?.message || "Không thể lưu người dùng");
            notify.success(editor.id ? "Đã cập nhật người dùng" : "Đã tạo người dùng");
            setEditor(null);
            router.refresh();
        } catch (error) {
            setSaveError(uiFeedbackMessage(error, "Không thể lưu người dùng. Vui lòng thử lại."));
        } finally {
            busyRef.current = false; setBusy(false);
        }
    }

    return <AdminManagementSection title="Người dùng" actions={<>
        {canManageRoles && <AdminWorkspaceManagement><AdminLinkAction variant="secondary" href="/admin/users/roles" className={s.button}><Shield aria-hidden="true" /><span>Vai trò & quyền</span></AdminLinkAction></AdminWorkspaceManagement>}
        {canCreate && <AdminWorkspaceCreate><Button primary onClick={createUser}><Plus aria-hidden="true" />Tạo người dùng</Button></AdminWorkspaceCreate>}
    </>}>
        <AdminWorkspaceControls><form data-admin-form action="/admin/users" className={`${s.toolbar} ${s.plainToolbar}`} role="search">
            <AdminSearchField name="q" defaultValue={currentQuery??""} aria-label="Tìm người dùng" placeholder="Tìm tên, tên đăng nhập, email hoặc vai trò…" action={<AdminButton variant="quiet" iconOnly type="submit" aria-label="Tìm người dùng"><Search size={16}/></AdminButton>}/>
            <select key={status} name="status" aria-label="Trạng thái người dùng" defaultValue={status} className={s.input} style={{width:"auto",flexShrink:0}} onChange={event=>event.currentTarget.form?.requestSubmit()}>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="INACTIVE">Đã khóa</option>
                <option value="ALL">Tất cả tài khoản</option>
            </select>
            {currentQuery&&<AdminLinkAction variant="quiet" href={`/admin/users?${clearSearchParams}`}>Xóa tìm</AdminLinkAction>}
            <AdminRefreshAction onRefresh={() => router.refresh()} />
        </form></AdminWorkspaceControls>
        {editor && <UserEditor canManageAvatar={props.canManageAvatar} key={editor.id || "new"} state={editor} focusStorage={focusStorage} roles={roles} busy={busy} dirty={dirty} error={saveError} passwordMinimum={items.find(user => user.id === editor.id)?.isVendorAccount ? 6 : 8} onChange={patch => setEditor(current => current ? { ...current, ...patch } : current)} onClose={() => void closeEditor()} onSave={() => void saveUser()} />}
        <div aria-hidden="true" className={`${s.columnHeader} ${s.userRow} ${props.canManageCollaboration?s.userWithStorage:""}`}><span>Người dùng</span><span>Vai trò</span>{props.canManageCollaboration&&<span>Kho riêng</span>}<span>Trạng thái</span><span>{canUpdate ? "Thao tác" : ""}</span></div>
        {items.length ? <ul className={s.list} aria-label="Danh sách người dùng">{items.map(user => <li key={user.id} className={`${s.row} ${s.userRow} ${props.canManageCollaboration?s.userWithStorage:""}`}>
            <div className={s.identity}><AdminUserAvatar user={user} size="sm" /><div><h3 className={s.rowTitle}>{user.name || "Chưa đặt tên"}</h3><p className={`${s.metadata} ${s.secondaryText}`} title={isPlaceholderAccountEmail(user.email)?undefined:user.email}>{isPlaceholderAccountEmail(user.email)?"Chưa cập nhật email thật":user.email}</p>{user.username&&<p className={s.metadata}>Tên đăng nhập: {user.username}</p>}</div></div>
            <div className={s.roleList}>{user.roles.length?roleDisplayNames(user.roles,"Vai trò tùy chỉnh").map(label=><span key={label}>{label}</span>):<span className={s.metadata}>Chưa gán vai trò</span>}</div>
            {props.canManageCollaboration&&<div><p className={s.metadata}>{user.collaboration.quotaMb.toLocaleString("vi-VN")} MB</p>{canUpdate&&<AdminButton variant="quiet" density="compact" aria-label={`Cấp hoặc đổi dung lượng cho ${user.name||user.email}`} onClick={()=>editUser(user,true)}>Đổi dung lượng</AdminButton>}</div>}
            <div><p className={`${s.metadata} ${s.status}`} data-active={user.isActive}>{user.isActive ? "Hoạt động" : "Đã khóa"}</p><p className={s.metadata}>Cập nhật {dateText(user.updatedAt)}</p></div>
            {canUpdate && <Button className={s.rowAction} aria-label={`Sửa ${user.name || user.email}`} onClick={() => editUser(user)}>Sửa</Button>}
        </li>)}</ul> : <p className={s.metadata}>{currentQuery ? "Không tìm thấy người dùng phù hợp." : "Chưa có người dùng."}</p>}
        <AdminListFooter total={total} unit="người dùng" page={page} totalPages={totalPages} previousHref={pageHref(Math.max(1,page-1))} nextHref={pageHref(Math.min(totalPages,page+1))} />
    </AdminManagementSection>;
}

