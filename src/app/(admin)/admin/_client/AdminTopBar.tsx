"use client";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { ArrowLeft, Bell, Search, LogOut } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useNotifications } from "../__hooks/useNotifications";
import { useAdminNavigationHistory } from "@/domains/shared/ui/navigation/AdminNavigationHistory";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract";
import { ADMIN_UI_FOUNDATION } from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";
import { ADMIN_WORKSPACE_FRAME, ADMIN_WORKSPACE_FRAME_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceFrame";

import styles from "./AdminTopBar.module.css";

import { useAdminNavigationProfile } from "@/domains/shared/ui/admin-design-contract/AdminNavigationProfile";

type AdminTopbarProps = {
    navigation?: ReactNode;
    title?: string;
    user?: {
        id?: string;
        name?: string | null;
        avatarUrl?: string | null;
        roles?: string[];
    };
};

function TopbarAvatar({ user }: { user?: AdminTopbarProps["user"] }) {
    return <AdminUserAvatar user={user ?? { name: "User" }} />;
}
export default function AdminTopbar({
    title = "Admin",
    navigation,
    user,
}: AdminTopbarProps) {
    const { profile } = useAdminNavigationProfile(user?.id);
    const navTheme = ADMIN_UI_FOUNDATION.navigationProfiles[profile];
    const navStyle = { "--nav-bg": navTheme.background, "--nav-text": navTheme.text, "--nav-muted": navTheme.muted, "--nav-active": navTheme.active, "--nav-hover": navTheme.hover, "--nav-border": navTheme.border, "--nav-scheme": navTheme.scheme } as CSSProperties;
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const { canGoBack, goBack } = useAdminNavigationHistory();

    const {unreadCount,error:notificationError}=useNotifications();

    const handleLogout = async () => {
        if (loading) return;
        setLoading(true);

        await fetch("/api/auth/logout", {
            method: "POST",
        });

        window.location.replace("/login");
    };


    return (
        <header className={`sticky top-0 z-40 shrink-0 ${styles.header}`} style={navStyle}>
            <div className={`flex items-center gap-3 px-4 py-3 ${ADMIN_WORKSPACE_FRAME}`} style={ADMIN_WORKSPACE_FRAME_STYLE}>
                {canGoBack ? (
                    <AdminButton variant="contextual" density="compact"
                        type="button"
                        onClick={goBack}
                        className={styles.tool}
                        aria-label="Quay lại trang trước"
                    >
                        <ArrowLeft size={16} />
                        <span className="hidden sm:inline">Quay lại</span>
                    </AdminButton>
                ) : null}
                <h1 className={navigation ? "sr-only" : "min-w-0 truncate text-lg font-semibold"} title={title}>{title}</h1>
                {navigation}

                <div className="ml-auto flex items-center gap-2">
                    <div className="relative hidden md:block">
                        <input
                            placeholder="Search…"
                            className={`w-40 rounded-md border px-3 py-1.5 pr-9 text-sm ${styles.search}`}
                        />
                        <Search
                            size={16}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                        />
                    </div>

                    <AdminButton iconOnly variant="contextual" density="compact" type="button"
                        aria-label={notificationError?"Thông báo · Chưa cập nhật được số chưa đọc":unreadCount===null?"Thông báo · Đang tải số chưa đọc":`Thông báo · ${unreadCount} chưa đọc`}
                        title={notificationError?"Số thông báo chưa cập nhật được. Bấm để mở Thông báo.":"Mở Thông báo"}
                        onClick={()=>router.push("/admin/notifications")} className={`relative h-9 w-9 ${styles.tool}`}>
                        <Bell size={16}/>
                        {unreadCount!==null&&unreadCount>0&&<span aria-hidden="true" className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-[18px] text-white">{unreadCount>99?"99+":unreadCount}</span>}
                    </AdminButton>

                    <div className={`flex items-center gap-2 rounded-full border px-3 py-1 ${styles.account}`}>
                        <Link
                            href="/admin/profile"
                            aria-label="Thông tin tài khoản"
                            className="flex items-center gap-2 hover:opacity-80"
                        >
                            <TopbarAvatar user={user} />
                            <div className="hidden sm:flex sm:flex-col leading-tight">
                                <span className="text-sm font-medium">
                                    {user?.name ?? "User"}
                                </span>
                                {user?.roles?.length ? (
                                    <span className={`text-[11px] ${styles.muted}`}>
                                        {user.roles.join(", ")}
                                    </span>
                                ) : null}
                            </div>
                        </Link>

                        <AdminButton variant="contextual" density="compact" aria-label="Đăng xuất" title="Đăng xuất"
                            onClick={handleLogout}
                            className={`ml-2 ${styles.tool}`}
                        >
                            <LogOut size={14} /><span className="hidden sm:inline">Logout</span>
                        </AdminButton>
                    </div>
                </div>
            </div>
        </header>
    );
}
