import { Suspense } from "react";
import { PersonalWorkFrame } from "@/domains/personal-work/ui/PersonalWorkFrame";
import { PersonalWorkPanelState } from "@/domains/personal-work/ui/PersonalWorkPanelState";
import type { PersonalWorkPageData } from "@/domains/personal-work/shared/personal-work.types";
import { WorkChatLayout } from "@/domains/internal-chat/ui/WorkChatLayout";
import { redirect } from "next/navigation";
import { getCurrentUserPermissions, requirePermission } from "@/server/auth/requirePermission";
import { PERMISSIONS } from "@/constants/permissions";
import { getPersonalWorkPageData } from "@/domains/personal-work";
import { PersonalWorkClient } from "@/domains/personal-work/ui/PersonalWorkClient";
import {getWorkListPage} from "@/domains/personal-work/server/work-list-page";
import {scheduleDate} from "@/domains/personal-work/shared/personal-work-schedule";
import type {WorkListQuery} from "@/domains/personal-work/shared/work-list-query";
import type { Metadata, Viewport } from "next";

export const metadata:Metadata={title:"Tin nhắn và Công việc",appleWebApp:{capable:true,title:"Ben",statusBarStyle:"default"},icons:{icon:"/ben/icon-192.png",apple:"/ben/apple-touch-icon.png"}};
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",interactiveWidget:"resizes-content",themeColor:"#4338ca"};

export const dynamic = "force-dynamic";

export default async function PersonalWorkPage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const {user: current,permissions}=await getCurrentUserPermissions();
  if(!current)redirect("/login");
  const params=await searchParams;
  if(!current.roles.includes("ADMIN")&&!permissions.includes(PERMISSIONS.TASK_VIEW)) {
    // Chat has its own staff/membership checks. Do not load any Work data here.
    if(params.view==="list"||params.section==="work"||params.item||params.work)await requirePermission(PERMISSIONS.TASK_VIEW);
    return <><link rel="manifest" href="/ben.webmanifest" crossOrigin="use-credentials"/><WorkChatLayout userId={current.id} canViewWork={false}>{null}</WorkChatLayout></>;
  }
  const user = await requirePermission(PERMISSIONS.TASK_VIEW);
  const compact = params.view === "list";
  const work = <Suspense fallback={<PersonalWorkPanelState compact={compact} />}>
    <PersonalWorkContent user={user} params={params} compact={compact} />
  </Suspense>;
  return <><link rel="manifest" href="/ben.webmanifest" crossOrigin="use-credentials" />{compact ? work : <PersonalWorkFrame userId={current.id}>{work}</PersonalWorkFrame>}</>;
}

async function PersonalWorkContent({ user, params, compact }: {
  user: Awaited<ReturnType<typeof requirePermission>>;
  params: Record<string, string | string[] | undefined>;
  compact: boolean;
}) {
  let data: PersonalWorkPageData;
  try {
    data = await getPersonalWorkPageData(user, {
      summary: true,
      // The redirect graph is only consumed when opening a linked/merged item.
      includeMergedRedirects: Boolean(params.item || params.work),
    });
  } catch {
    // A work outage must not tear down the independently authorized chat pane.
    return <PersonalWorkPanelState failed compact={compact} />;
  }
  const query: WorkListQuery = {view: compact ? "ALL" : "TODAY", scope: "ALL", domain: "ALL", day: scheduleDate(new Date())};
  try {
    const page = await getWorkListPage(query, user, data);
    return <PersonalWorkClient embedded={!compact} data={{...data, initialList: {query, page}}} />;
  } catch {
    // Keep the authorized overview available; the list owns a single retry state.
    return <PersonalWorkClient embedded={!compact} data={data} />;
  }
}
