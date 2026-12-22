"use client";
import {AdminWorkspaceIconProvider} from "./AdminWorkspaceIcon";
import { createContext, useContext, type ReactNode } from "react";
const ShellHeadingContext = createContext(false);
export function AdminShellHeadingProvider({children, enabled = true, pathname}: {children: ReactNode; enabled?: boolean;pathname?:string}) { return <AdminWorkspaceIconProvider pathname={pathname}><ShellHeadingContext.Provider value={enabled}>{children}</ShellHeadingContext.Provider></AdminWorkspaceIconProvider>; }
export function useAdminShellHeading() { return useContext(ShellHeadingContext); }
/** Standalone/embedded pages retain their heading; the admin shell owns it otherwise. */
export function AdminPageHeading({children, className}: {children: ReactNode; className?: string}) { const shell = useAdminShellHeading(); return shell ? null : <h1 className={className}>{children}</h1>; }
