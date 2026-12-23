import mobileHeader from "../navigation/MobileTabHeader.module.css";

import {AdminWorkspaceManagementMenu,AdminWorkspaceControlsTarget} from "./AdminWorkspaceChrome";
import {useId,type CSSProperties,type ReactNode} from "react";
import {AdminWorkspaceIcon} from "./AdminWorkspaceIcon";
import type {SystemIdentityIconId} from "../icons/SystemIdentityIcon";
import clsx from "clsx";
import { ADMIN_UI_FOUNDATION as f } from "./admin-ui.foundation";
import s from "./AdminWorkspaceHeading.module.css";

const headingStyle = {
  "--workspace-heading-height": `${f.controls.height}px`,
  "--workspace-heading-touch-height": `${f.controls.touchMinHeight}px`,
  fontFamily: f.fontFamily,
} as CSSProperties;

/** Actions may wrap independently; the title itself stays on one line. */
export function AdminWorkspaceHeadingRow({ children, className, primary = false }: { children: ReactNode; className?: string; primary?: boolean }) {
  return <div data-admin-workspace-heading data-admin-primary-workspace-heading={primary || undefined} className={clsx(s.row, className)} style={headingStyle}>{children}<AdminWorkspaceControlsTarget/></div>;
}

export function AdminWorkspaceHeading({ children, navigation = false, compact = false, level, iconId, description }: {
  children: ReactNode; navigation?: boolean; compact?: boolean; level?: "area" | "workspace" | "section" | "filter"; iconId?:SystemIdentityIconId | false; description?:ReactNode;
}) {
  const descriptionId=useId();
  const role = level ?? (compact ? "filter" : navigation ? "area" : "workspace");
  const type = role === "area" ? f.typography.areaTitle : role === "workspace" ? f.typography.workspaceTitle : role === "section" ? f.typography.sectionTitle : f.typography.badge;
  return <h2 data-admin-heading={role} aria-label={typeof children === "string" ? children : undefined} aria-describedby={description ? descriptionId : undefined} className={clsx(s.heading, navigation && s.navigation)}
    title={typeof children === "string" ? children : undefined}
    style={{ ...headingStyle, fontSize: type.size, fontWeight: type.weight, lineHeight: `${type.lineHeight}px`, color: `var(--workspace-heading-color, ${role === "workspace" ? f.colors.body : f.colors.text})`, ...(role === "filter" ? {minHeight:24} : {}) }}>
    {role === "workspace" && iconId!==false && <AdminWorkspaceIcon iconId={iconId||undefined}/>}
    <span className={s.copy}><span className={s.text}>{children}</span>{description&&<small id={descriptionId} className={s.description} title={typeof description==="string"?description:undefined}>{description}</small>}</span>
  </h2>;
}

/** Same boundary and gutters as a top-level business workspace heading. */
export function AdminWorkspaceHeader({children,className}:{children:ReactNode;className?:string}){return <header data-admin-workspace-heading className={clsx(s.paneHeader,className)} style={headingStyle}>{children}</header>;}

export function AdminWorkspaceNavigationHeader({title,actions,className,mobileTab=false}:{title:ReactNode;actions?:ReactNode;className?:string;mobileTab?:boolean}){return <header data-admin-navigation-header data-mobile-tab-header={mobileTab||undefined} className={clsx(s.navigationHeader,className,mobileTab&&mobileHeader.root)} style={headingStyle}><AdminWorkspaceHeading navigation>{title}</AdminWorkspaceHeading><div data-mobile-header-actions className={s.navigationActions}>{actions&&<div className={s.additionalActions}>{actions}</div>}<AdminWorkspaceManagementMenu/></div></header>;}

