"use client";
import {AdminLinkAction} from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";
import {useRouter} from "next/navigation";
import {useOperationsNavigation,useUnpaidCaseCount} from "@/domains/shared/ui/navigation/OperationsNavigationProvider";
import {isUnpaidArea,operationAreaForMode,UNPAID_AREAS,unpaidAreaHref} from "@/domains/shared/ui/navigation/operations-navigation";
import {AdminWorkspaceChromeProvider} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceChrome";

import { useAdminWorkspaceNavigationStyle } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceNavigation";
import { AdminWorkspaceNavigationHeader } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useId, type ReactNode } from "react";
import { systemOperationWorkspaceIcon } from "@/domains/shared/ui/icons/system-workspace-icons";
import { AdminWorkspaceIconProvider } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceIcon";
import { ADMIN_SPLIT_WORKSPACE as split, ADMIN_SPLIT_WORKSPACE_STYLE, useAdminSplitWorkspace } from "@/domains/shared/ui/admin-design-contract/AdminSplitWorkspace";
import { ADMIN_SPLIT_RESIZE as resize, useAdminSplitResize } from "@/domains/shared/ui/admin-design-contract/AdminSplitResize";
import styles from "./OperationWorkspaceLayout.module.css";

export type OperationNavigationGroup = {
  key: string;
  label: string;
  domainKey?: string;
  href?: string;
};

export type OperationNavigationStage = {
  key: string;
  label: string;
  count?: number | string;
};

type Props = {
  enabled?: boolean;
  groups: OperationNavigationGroup[];
  activeGroup: string;
  onGroupChange: (key: string) => void;
  stages: OperationNavigationStage[];
  activeStage: string;
  onStageChange: (key: string) => void;
  children: ReactNode;
};

function countLabel(count: number | string) {
  return typeof count === "number" ? count.toLocaleString("vi-VN") : count;
}

/** Presentation only: navigation reuses domain selection callbacks, never mutations. */
export function OperationWorkspaceLayout({
  enabled = true, groups, activeGroup, onGroupChange, stages, activeStage, onStageChange, children,
}: Props) {
  const layoutRef = useAdminSplitWorkspace<HTMLDivElement>(enabled);
  const pane = useAdminSplitResize(layoutRef, "admin:operations:menu-width:v1", enabled);
  const navigationId = useId();
  const navigationStyle = useAdminWorkspaceNavigationStyle();
  const router=useRouter();
  const navigation=useOperationsNavigation();
  const area=operationAreaForMode(activeGroup);
  const unpaid=useUnpaidCaseCount(enabled?area:undefined);
  const routeGroups=navigation?.entries.filter(entry=>["order","acquisition","consignment"].includes(entry.key)).map(entry=>({...entry}))??[];
  const groupOrder=new Map(navigation?.entries.map((entry,index)=>[entry.key,index]));
  const orderedGroups=navigation?[...groups].sort((a,b)=>(groupOrder.get(operationAreaForMode(a.key)!)??99)-(groupOrder.get(operationAreaForMode(b.key)!)??99)):groups;
  const visibleGroups=[...routeGroups,...orderedGroups];
  const unpaidLink=unpaid.allowed&&isUnpaidArea(area)?{href:unpaidAreaHref(area),label:UNPAID_AREAS[area].unpaidLabel}:null;
  if (!enabled) return <>{children}</>;
  const selected = groups.find((group) => group.key === activeGroup);
  return <AdminWorkspaceChromeProvider><div ref={layoutRef} data-admin-workspace className={`${styles.layout} ${split.layout} ${resize.layout}`} data-sidebar-collapsed={pane.width === 0} data-resizing={pane.resizing} style={{ ...ADMIN_SPLIT_WORKSPACE_STYLE, ...pane.style }}>
      <aside id={navigationId} data-admin-pane="sidebar" className={styles.desktop} style={navigationStyle} aria-label="Điều hướng vận hành">
        <AdminWorkspaceNavigationHeader title="Vận hành"/>
        <nav aria-label="Khu vực vận hành">
          {visibleGroups.map((group) => {
            const active = group.key === activeGroup;
            return <div key={group.key} className={styles.group}>
              {group.href?<AdminLinkAction variant="contextual" href={group.href} className={`${split.navigationLink} ${styles.groupButton}`} data-navigation-level="area"><span>{group.label}</span></AdminLinkAction>:<AdminButton variant="contextual" type="button" aria-current={active ? "page" : undefined}
                className={`${split.navigationLink} ${styles.groupButton}`} data-navigation-level="area" data-has-stages={active && (stages.length > 0 || unpaidLink) ? true : undefined}
                onClick={() => onGroupChange(group.key)}>
                <span>{group.label}</span>
              </AdminButton>}
              {active && (stages.length > 0 || unpaidLink) && <div className={styles.stages} role="group" aria-label={`Giai đoạn ${group.label}`}>
                {stages.map((stage) => <AdminButton variant="contextual" key={stage.key} type="button"
                  className={`${split.navigationLink} ${styles.stageButton}`} aria-pressed={stage.key === activeStage}
                  onClick={() => onStageChange(stage.key)}>
                  <span>{stage.label}</span>
                  {stage.count !== undefined && <span className={styles.count}>{countLabel(stage.count)}</span>}
                </AdminButton>)}
                {unpaidLink&&<AdminLinkAction variant="contextual" href={unpaidLink.href} className={`${split.navigationLink} ${styles.stageButton}`} data-navigation-level="filter"><span>{unpaidLink.label}</span>{unpaid.count!==undefined&&<span className={styles.count}>{countLabel(unpaid.count)}</span>}</AdminLinkAction>}
              </div>}
            </div>;
          })}
        </nav>
      </aside>
      <div className={styles.mobile} style={navigationStyle}>
        <label>Khu vực vận hành
          <select value={activeGroup} onChange={(event) => {const group=visibleGroups.find(candidate=>candidate.key===event.target.value);if(group?.href)router.push(group.href);else onGroupChange(event.target.value);}}>
            {visibleGroups.map((group) => <option key={group.key} value={group.key}>{group.label}</option>)}
          </select>
        </label>
        {(stages.length > 0 || unpaidLink) && <label>Giai đoạn {selected?.label}
          <select value={activeStage} onChange={(event) => {if(event.target.value==="unpaid"&&unpaidLink)router.push(unpaidLink.href);else onStageChange(event.target.value);}}>
            {stages.length===0&&<option value={activeStage}>Tất cả</option>}
            {stages.map((stage) => <option key={stage.key} value={stage.key}>
              {stage.label}{stage.count !== undefined ? ` (${countLabel(stage.count)})` : ""}
            </option>)}
            {unpaidLink&&<option value="unpaid">{unpaidLink.label}{unpaid.count!==undefined?` (${countLabel(unpaid.count)})`:""}</option>}
          </select>
        </label>}
      </div>
      <div {...pane.separatorProps} aria-controls={navigationId} className={resize.separator} />
      <div data-admin-pane="content" className={styles.content}><AdminWorkspaceIconProvider iconId={systemOperationWorkspaceIcon(selected?.domainKey ?? activeGroup)}>{children}</AdminWorkspaceIconProvider></div>
  </div></AdminWorkspaceChromeProvider>;
}
