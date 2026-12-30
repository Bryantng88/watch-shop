"use client";
import {OperationsNavigationProvider} from "@/domains/shared/ui/navigation/OperationsNavigationProvider";
import {SystemHealthProvider} from "@/domains/system/client/SystemHealthProvider";
import {canViewSystemHealth} from "@/domains/system/shared/system-health";
import {AdminWorkspaceCreationPolicy} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";
import {UserActivityHeartbeat} from "@/domains/shared/ui/navigation/UserActivityHeartbeat";
import {AuthSessionKeeper} from "@/domains/shared/ui/navigation/AuthSessionKeeper";
import {MobileBusinessProvider,MobileBusinessShellNavigation,MobileChatReturn} from "@/domains/shared/ui/navigation/MobileBusinessNavigation";
import {useInternalChat} from "@/domains/internal-chat/ui/chat-store";
import {mobileBusinessSection,mobileBusinessReturn} from "@/domains/shared/ui/navigation/mobile-business-routes";
import BenPwaRuntime from "@/domains/ai-assistant/BenPwaRuntime";
import BenPushControls from "@/domains/ai-assistant/BenPushControls";
import { AdminNavigationProfileProvider } from "@/domains/shared/ui/admin-design-contract/AdminNavigationProfile";
import { AdminShellHeadingProvider } from "@/domains/shared/ui/admin-design-contract/AdminShellHeading";
import { adminRouteTitle } from "@/domains/shared/ui/admin-design-contract/admin-route-title";
import { ADMIN_CHAT_WORKSPACE_FRAME, ADMIN_WORKSPACE_FRAME, ADMIN_WORKSPACE_FRAME_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceFrame";
import type {BenEnvironment} from "@/domains/ai-assistant/environment";

import { usePathname, useSearchParams } from "next/navigation";
import type {ReactNode} from "react";
import AdminTopbar from "./AdminTopBar";
import { AdminTopNavigation } from "./AdmidSideBar";
import { AdminNavigationHistoryProvider } from "@/domains/shared/ui/navigation/AdminNavigationHistory";
import { InternalChatDock } from "@/domains/internal-chat/ui/InternalChatDock";
import { InternalChatAssistantContext } from "@/domains/internal-chat/ui/InternalChatAssistantContext";
import { BenAssistantConversation } from "@/domains/ai-assistant/AiAssistant";

type AdminShellUser = {
    id: string;
    permissions: string[];
    name?: string | null;
    roles?: string[];
    avatarUrl?: string | null;
};

type AdminShellProps = {
    assistantSimulation?: boolean;
    assistantLive?: boolean;
    assistantEnvironment?: BenEnvironment;
    assistantImageSearch?: boolean;
    user: AdminShellUser;
    children: ReactNode;
};

function BusinessNavigation({userId,active}:{userId:string;active:"messages"|"work"|NonNullable<ReturnType<typeof mobileBusinessSection>>}){
 // A navigation summary must not claim that a conversation is visible/read.
 const {state}=useInternalChat(userId,false);
 return <MobileBusinessShellNavigation active={active} unread={(state.bootstrap?.conversations.reduce((sum,c)=>sum+c.unreadCount,0)||0)+(state.notificationPage?.unreadCount||0)}/>;
}

export default function AdminShell({ user, children, assistantSimulation = false, assistantLive = false, assistantEnvironment, assistantImageSearch = false }: AdminShellProps) {
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const isBen = pathname === "/admin/ben";
    const isRecordDetail = /^\/admin\/(?:watches|orders)\/[^/]+$/.test(pathname) && !pathname.endsWith("/new");
    const isAcquisitionCreation = /^\/admin\/acquisitions\/(?:watches|accessories)\/new$/.test(pathname);
    const hasSoftCanvas = isRecordDetail || isAcquisitionCreation;
    const isWorkWorkspace = pathname === "/admin/personal-work" && searchParams.get("view") !== "list";
    const isBenWorkList = pathname === "/admin/personal-work" && searchParams.get("view") === "list";
    const isTechnicianWorkspace = pathname === "/admin/services/technician";
    const isBenWatchList = pathname === "/admin/ben/watches";
    const isBenMediaList = pathname === "/admin/ben/media";
    const isBenMediaEditor = /^\/admin\/watches\/[^/]+\/edit$/.test(pathname) && searchParams.get("mode") === "media" && searchParams.get("source") === "ben-media";
    const mobileSection=mobileBusinessSection(pathname)||mobileBusinessReturn(searchParams.get("returnTo"))||(isBenMediaEditor?"media":null);
    const mobileBusiness=Boolean(mobileSection)&&searchParams.get("embedded")!=="1";
    const isEmbedded = searchParams.get("embedded") === "1";

    // The server page redirects this entry. Never mount the legacy assistant
    // while the streamed redirect is waiting for permissions or navigation.
    // Keep the page child mounted so Next can consume its redirect boundary.
    if (isBen) {
        return <main className="flex h-[100dvh] items-center justify-center bg-white text-sm text-slate-500" aria-busy="true"><p role="status">Đang mở tin nhắn…</p>{children}</main>;
    }

    return (
        <SystemHealthProvider key={user.id} userId={user.id} allowed={canViewSystemHealth(user)}><OperationsNavigationProvider actor={user}><MobileBusinessProvider navigationInShell key={user.id} permissions={user.permissions} admin={Boolean(user.roles?.includes("ADMIN"))} pushControls={<BenPushControls menuItem label="Thông báo chat"/>}><UserActivityHeartbeat/><AuthSessionKeeper/><AdminNavigationProfileProvider userId={user.id}><AdminNavigationHistoryProvider>
        {isEmbedded || isBenWorkList || isBenWatchList || isBenMediaList || isBenMediaEditor ? <main className="min-h-[100dvh] min-w-0 bg-slate-50">
            {mobileBusiness&&!isBenWatchList&&!isBenMediaList&&<div className="min-[761px]:hidden"><MobileChatReturn className="mx-4"/></div>}{children}
            
        </main> : (
        <div className={`relative flex h-[100dvh] min-w-0 flex-col overflow-hidden ${hasSoftCanvas ? "bg-slate-50" : "bg-white"}`}>
            <AdminWorkspaceCreationPolicy actor={user} pathname={pathname}><AdminShellHeadingProvider pathname={pathname} enabled={!isTechnicianWorkspace}><div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <div className={isTechnicianWorkspace ? "hidden lg:block" : (isWorkWorkspace||mobileBusiness) ? "hidden min-[761px]:block" : undefined}>
                <AdminTopbar
                    title={adminRouteTitle(pathname)}
                    navigation={<AdminTopNavigation user={user} />}
                    user={{
                        id: user.id,
                        name: user.name,
                        roles: user.roles,
                        avatarUrl: user.avatarUrl,
                    }}
                />
                </div>

                <main className={`min-h-0 min-w-0 flex-1 ${isWorkWorkspace ? "overflow-hidden" : "overflow-y-auto"} ${hasSoftCanvas ? "bg-slate-50" : "bg-white"} ${isTechnicianWorkspace ? "w-full" : isWorkWorkspace ? ADMIN_CHAT_WORKSPACE_FRAME : ADMIN_WORKSPACE_FRAME}`} style={isTechnicianWorkspace ? undefined : ADMIN_WORKSPACE_FRAME_STYLE}>
                    {mobileBusiness&&!isTechnicianWorkspace&&<div className="min-[761px]:hidden"><MobileChatReturn/></div>}
                    <InternalChatAssistantContext.Provider value={active => (assistantSimulation || assistantLive) ? <BenAssistantConversation userId={user.id} userProfile={{name:user.name,avatarUrl:user.avatarUrl}} live={assistantLive} environment={assistantEnvironment} imageSearch={assistantImageSearch} canViewWatches={!!user.roles?.includes("ADMIN") || user.permissions.includes("PRODUCT_VIEW")} canViewMedia={!!user.roles?.includes("ADMIN") || user.permissions.includes("TASK_VIEW")} canViewTechnical={!!user.roles?.includes("ADMIN") || user.permissions.includes("SERVICE_VIEW")} canManage={!!user.roles?.includes("ADMIN") || user.permissions.includes("TASK_MANAGE")} embedded visible={active}/> : <p>Trợ lý Ben chưa được bật.</p>}>{children}</InternalChatAssistantContext.Provider>
                </main>
            </div></AdminShellHeadingProvider></AdminWorkspaceCreationPolicy>
        </div>)}
        <div hidden={isWorkWorkspace || isEmbedded || isBenWorkList || isTechnicianWorkspace || isBenWatchList || isBenMediaList}>
        {!isWorkWorkspace && <InternalChatDock userId={user.id} live={assistantLive} assistant={active=>(assistantSimulation||assistantLive)?<BenAssistantConversation userId={user.id} userProfile={{name:user.name,avatarUrl:user.avatarUrl}} live={assistantLive} environment={assistantEnvironment} imageSearch={assistantImageSearch} canViewWatches={!!user.roles?.includes("ADMIN")||user.permissions.includes("PRODUCT_VIEW")} canViewMedia={!!user.roles?.includes("ADMIN")||user.permissions.includes("TASK_VIEW")} canViewTechnical={!!user.roles?.includes("ADMIN")||user.permissions.includes("SERVICE_VIEW")} canManage={!!user.roles?.includes("ADMIN")||user.permissions.includes("TASK_MANAGE")} embedded visible={active}/>:<p hidden={!active} className="p-6 text-sm">Trợ lý Ben chưa được bật ở môi trường này. Bạn vẫn có thể trao đổi trong Chung và Riêng.</p>}/>}

        </div>
        {(isWorkWorkspace||mobileBusiness&&mobileSection&&(isBenWatchList||isBenMediaList||isTechnicianWorkspace))&&<BusinessNavigation userId={user.id} active={isWorkWorkspace?(searchParams.get("section")==="work"?"work":"messages"):mobileSection!}/>}
        {(isWorkWorkspace||mobileBusiness)&&<BenPwaRuntime/>}
        </AdminNavigationHistoryProvider></AdminNavigationProfileProvider></MobileBusinessProvider></OperationsNavigationProvider></SystemHealthProvider>
    );
}

