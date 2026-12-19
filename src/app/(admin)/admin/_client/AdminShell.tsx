"use client";
import {MobileBusinessProvider,MobileBusinessNavigation,MobileChatReturn} from "@/domains/shared/ui/navigation/MobileBusinessNavigation";
import {useInternalChat} from "@/domains/internal-chat/ui/chat-store";
import {benChatEntry,mobileBusinessSection,mobileBusinessReturn} from "@/domains/shared/ui/navigation/mobile-business-routes";
import BenPwaRuntime from "@/domains/ai-assistant/BenPwaRuntime";
import BenPushControls from "@/domains/ai-assistant/BenPushControls";
import { AdminNavigationProfileProvider } from "@/domains/shared/ui/admin-design-contract/AdminNavigationProfile";
import { AdminShellHeadingProvider } from "@/domains/shared/ui/admin-design-contract/AdminShellHeading";
import { adminRouteTitle } from "@/domains/shared/ui/admin-design-contract/admin-route-title";
import { ADMIN_WORKSPACE_FRAME, ADMIN_WORKSPACE_FRAME_STYLE } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceFrame";
import type {BenEnvironment} from "@/domains/ai-assistant/environment";

import { usePathname, useSearchParams } from "next/navigation";
import {type ReactNode} from "react";
import AdminTopbar from "./AdminTopBar";
import { AdminTopNavigation } from "./AdmidSideBar";
import { AdminNavigationHistoryProvider } from "@/domains/shared/ui/navigation/AdminNavigationHistory";
import { InternalChatDock } from "@/domains/internal-chat/ui/InternalChatDock";
import { InternalChatAssistantContext } from "@/domains/internal-chat/ui/InternalChatAssistantContext";
import AiAssistant, { BenAssistantConversation } from "@/domains/ai-assistant/AiAssistant";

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

function BusinessNavigation({userId,active}:{userId:string;active:NonNullable<ReturnType<typeof mobileBusinessSection>>}){
 const {state}=useInternalChat(userId,false);
 return <MobileBusinessNavigation active={active} unread={state.bootstrap?.conversations.reduce((sum,c)=>sum+c.unreadCount,0)||0}/>;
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
    if (isBen && benChatEntry({}, user.permissions.includes("TASK_VIEW"))) {
        return <main className="flex h-[100dvh] items-center justify-center bg-white text-sm text-slate-500" aria-busy="true"><p role="status">Đang mở tin nhắn…</p></main>;
    }

    return (
        <MobileBusinessProvider key={user.id} permissions={user.permissions} admin={Boolean(user.roles?.includes("ADMIN"))} pushControls={<BenPushControls label="Thông báo chat"/>}><AdminNavigationProfileProvider userId={user.id}><AdminNavigationHistoryProvider>
        {isBen || isEmbedded || isBenWorkList || isBenWatchList || isBenMediaList || isBenMediaEditor ? <main className="min-h-[100dvh] min-w-0 bg-slate-50">
            {mobileBusiness&&!isBenWatchList&&!isBenMediaList&&<div className="min-[761px]:hidden"><MobileChatReturn className="mx-4"/></div>}{children}
            
        </main> : (
        <div className={`relative flex h-[100dvh] min-w-0 flex-col overflow-hidden ${hasSoftCanvas ? "bg-slate-50" : "bg-white"}`}>
            <AdminShellHeadingProvider enabled={!isTechnicianWorkspace}><div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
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

                <main className={`min-h-0 min-w-0 flex-1 ${isWorkWorkspace ? "overflow-hidden" : "overflow-y-auto"} ${hasSoftCanvas ? "bg-slate-50" : "bg-white"} ${isTechnicianWorkspace ? "w-full" : ADMIN_WORKSPACE_FRAME}`} style={isTechnicianWorkspace ? undefined : ADMIN_WORKSPACE_FRAME_STYLE}>
                    {mobileBusiness&&!isTechnicianWorkspace&&<div className="min-[761px]:hidden"><MobileChatReturn/></div>}
                    <InternalChatAssistantContext.Provider value={active => (assistantSimulation || assistantLive) ? <BenAssistantConversation userId={user.id} userProfile={{name:user.name,avatarUrl:user.avatarUrl}} live={assistantLive} environment={assistantEnvironment} imageSearch={assistantImageSearch} canViewWatches={!!user.roles?.includes("ADMIN") || user.permissions.includes("PRODUCT_VIEW")} canViewMedia={!!user.roles?.includes("ADMIN") || user.permissions.includes("TASK_VIEW")} canViewTechnical={!!user.roles?.includes("ADMIN") || user.permissions.includes("SERVICE_VIEW")} canManage={!!user.roles?.includes("ADMIN") || user.permissions.includes("TASK_MANAGE")} embedded visible={active}/> : <p>Trợ lý Ben chưa được bật.</p>}>{children}</InternalChatAssistantContext.Provider>
                </main>
            </div></AdminShellHeadingProvider>
        </div>)}
        <div hidden={isWorkWorkspace || isEmbedded || isBenWorkList || isTechnicianWorkspace || isBenWatchList || isBenMediaList}>
        {!isWorkWorkspace && (assistantSimulation || assistantLive) && <AiAssistant key={`${user.id}:${assistantLive?"live":"simulation"}`} userId={user.id} userProfile={{name:user.name,avatarUrl:user.avatarUrl}} live={assistantLive} environment={assistantEnvironment} imageSearch={assistantImageSearch} fullPage={isBen && assistantLive} canViewWatches={!!user.roles?.includes("ADMIN") || user.permissions.includes("PRODUCT_VIEW")} canViewMedia={!!user.roles?.includes("ADMIN") || user.permissions.includes("TASK_VIEW")} canViewTechnical={!!user.roles?.includes("ADMIN") || user.permissions.includes("SERVICE_VIEW")} canManage={!!user.roles?.includes("ADMIN") || user.permissions.includes("TASK_MANAGE")} />}
        {!isWorkWorkspace && !assistantSimulation && !assistantLive && <InternalChatDock userId={user.id} live fullPage={isBen} assistant={active=><p hidden={!active} className="p-6 text-sm">Trợ lý Ben chưa được bật ở môi trường này. Bạn vẫn có thể trao đổi trong Chung và Riêng.</p>}/>}
        </div>
        {mobileBusiness&&mobileSection&&(isBenWatchList||isBenMediaList||isTechnicianWorkspace)&&<BusinessNavigation userId={user.id} active={mobileSection}/>}
        {(isWorkWorkspace||mobileBusiness)&&<BenPwaRuntime/>}
        </AdminNavigationHistoryProvider></AdminNavigationProfileProvider></MobileBusinessProvider>
    );
}
