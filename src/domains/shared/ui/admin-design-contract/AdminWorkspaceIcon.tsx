"use client";
import {createContext,useContext,type ReactNode} from "react";
import {SystemIdentityIcon,type SystemIdentityIconId} from "../icons/SystemIdentityIcon";
import {systemWorkspaceIcon} from "../icons/system-workspace-icons";
import {ADMIN_UI_FOUNDATION as f} from "./admin-ui.foundation";
import styles from "./AdminWorkspaceHeading.module.css";

const WorkspaceIconContext=createContext<SystemIdentityIconId>("system");
export function AdminWorkspaceIconProvider({pathname,iconId,children}:{pathname?:string;iconId?:SystemIdentityIconId;children:ReactNode}){return <WorkspaceIconContext.Provider value={iconId ?? (pathname?systemWorkspaceIcon(pathname):"system")}>{children}</WorkspaceIconContext.Provider>;}

/** Module identity only; user/group avatars and action icons have separate owners. */
export function AdminWorkspaceIcon({iconId}:{iconId?:SystemIdentityIconId}){
 const current=useContext(WorkspaceIconContext);
 return <span data-workspace-icon className={styles.icon}><SystemIdentityIcon iconId={iconId||current} size={f.identityIcon.headerSize}/></span>;
}
