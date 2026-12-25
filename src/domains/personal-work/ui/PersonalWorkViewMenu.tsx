"use client";
import { Check, ListFilter } from "lucide-react";
import { AdminRowActionMenu } from "@/domains/shared/ui/admin-design-contract/AdminRowActionMenu";
import { PERSONAL_WORK_VIEWS, type WorkListView } from "./PersonalWorkListToolbar";
import { useMobileBusinessControls } from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";

export function PersonalWorkViewMenu({view,onView,counts,iconOnly=false}:{iconOnly?:boolean;view:WorkListView;onView:(value:WorkListView)=>void;counts?:Record<WorkListView,number>}) {
  const label=PERSONAL_WORK_VIEWS.find(([key])=>key===view)?.[1];
  const controls=useMobileBusinessControls();
  return <AdminRowActionMenu iconOnly={iconOnly} triggerIcon={iconOnly?<ListFilter aria-hidden="true"/>:undefined} label="Hiển thị công việc" status={<>{label}<span aria-label="Số công việc">{counts?.[view]??0}</span></>}
    actions={PERSONAL_WORK_VIEWS.map(([value,title])=>({key:value,label:`${title} · ${counts?.[value]??0}`,icon:value===view?<Check aria-hidden="true"/>:<span className="h-4 w-4" aria-hidden="true"/>,onSelect:()=>{onView(value);controls.closeAfterSelection();}}))}/>;
}

