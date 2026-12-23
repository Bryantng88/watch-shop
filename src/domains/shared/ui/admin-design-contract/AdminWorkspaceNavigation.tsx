"use client";

import { useAdminNavigationTheme } from "./AdminNavigationProfile";
import { ADMIN_UI_FOUNDATION as f } from "./admin-ui.foundation";
import { useRef, type ReactNode, type CSSProperties } from "react";
import { AdminWorkspaceHeading,AdminWorkspaceNavigationHeader } from "./AdminWorkspaceHeading";
import Link from "next/link";
import { AdminButton } from "./AdminButton";
import { SystemIdentityIcon } from "../icons/SystemIdentityIcon";
import { systemWorkspaceIcon } from "../icons/system-workspace-icons";
import { ADMIN_SPLIT_WORKSPACE as s } from "./AdminSplitWorkspace";

export const ADMIN_WORKSPACE_NAVIGATION_STYLE = { "--admin-nav-size": `${f.typography.navigation.size}px` } as CSSProperties;

export function useAdminWorkspaceNavigationStyle(): CSSProperties {
  const { theme } = useAdminNavigationTheme();
  return { ...ADMIN_WORKSPACE_NAVIGATION_STYLE,
    "--admin-nav-accent": theme.active, "--admin-nav-selected": theme.selected,
    "--am-text": f.colors.text, "--am-body": f.colors.body, "--am-muted": f.colors.muted,
    "--am-soft": f.colors.softSurface, "--am-ring": f.colors.focusRing, "--am-canvas": f.colors.canvas,
    "--am-border": f.colors.controlBorder,
  } as CSSProperties;
}

/** Route links are shared by desktop and native narrow selection, including dirty guards. */
export function AdminWorkspaceNavigation({ label, entries, selected, compact = false, showGroupLabel = false, selectedNavigation, nestedWide = true }: { selectedNavigation?: ReactNode; nestedWide?: boolean; compact?: boolean; showGroupLabel?:boolean; label: string; entries: { href: string; label: string; icon?: ReactNode; count?: number }[]; selected: string }) {
  const ref = useRef<HTMLElement>(null);
  const navigationStyle = useAdminWorkspaceNavigationStyle();
  return <nav ref={ref} aria-label={label} className={compact ? s.filterNavigation : undefined} style={navigationStyle}>
    {!compact && <AdminWorkspaceNavigationHeader title={label}/>}
    <div className={s.navigationLinks}>{compact && (showGroupLabel ? <h3 className={s.navigationGroupLabel}>{label}</h3> : <AdminWorkspaceHeading navigation compact>{label}</AdminWorkspaceHeading>)}{entries.map(entry => <div key={entry.href}><Link href={entry.href} className={s.navigationLink} data-has-navigation={selected === entry.href && Boolean(selectedNavigation) || undefined} aria-current={selected === entry.href ? "page" : undefined}>{!compact && <span className={s.navigationIcon} aria-hidden="true"><SystemIdentityIcon iconId={systemWorkspaceIcon(entry.href.split(/[?#]/)[0])} size={24}/></span>}<span>{entry.label}</span>{entry.count !== undefined && <span className={s.navigationCount}>{entry.count.toLocaleString("vi-VN")}</span>}</Link>{nestedWide && selected === entry.href && selectedNavigation ? <div className={s.nestedNavigation}>{selectedNavigation}</div> : null}</div>)}</div>
    <label className={s.navigationSelect}>{compact ? label : <span className={s.hiddenLabel}>{label}</span>}<select value={selected} onChange={event => {
      const link = Array.from(ref.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? []).find(item => item.getAttribute("href") === event.target.value);
      link?.click();
    }}>{entries.map(entry => <option value={entry.href} key={entry.href}>{entry.label}{entry.count !== undefined ? ` (${entry.count.toLocaleString("vi-VN")})` : ""}</option>)}</select></label>
    {!nestedWide && selectedNavigation ? <div className={s.nestedMobile}>{selectedNavigation}</div> : null}
  </nav>;
}

/** In-place workspace views share route navigation styling without a server round trip. */
export function AdminWorkspaceViewNavigation<T extends string>({ label, items, value, onChange, selectedNavigation, nestedWide = true, disabled = false }: {
  label: string; items: readonly { value: T; label: string; count?: number }[]; value: T; onChange: (value: T) => void;
  selectedNavigation?: ReactNode; nestedWide?: boolean; disabled?: boolean;
}) {
  const navigationStyle = useAdminWorkspaceNavigationStyle();
  return <nav aria-label={label} className={s.filterNavigation} style={navigationStyle}>
    <AdminWorkspaceHeading navigation>{label}</AdminWorkspaceHeading>
    <div className={s.navigationLinks}>
      {items.map(item => {
        const button = <AdminButton key={item.value} variant="contextual" type="button" className={s.navigationLink} disabled={disabled}
          data-has-navigation={value === item.value && Boolean(selectedNavigation) || undefined}
          aria-pressed={value === item.value} onClick={() => onChange(item.value)}><span>{item.label}</span>{item.count !== undefined && <span className={s.navigationCount}>{item.count.toLocaleString("vi-VN")}</span>}</AdminButton>;
        return selectedNavigation ? <div key={item.value}>{button}{nestedWide && value === item.value ? <div className={s.nestedNavigation}>{selectedNavigation}</div> : null}</div> : button;
      })}
    </div>
    <label className={s.navigationSelect}><span className={s.hiddenLabel}>{label}</span><select value={value} disabled={disabled} onChange={event => onChange(event.target.value as T)}>
      {items.map(item => <option key={item.value} value={item.value}>{item.label}{item.count !== undefined ? ` (${item.count.toLocaleString("vi-VN")})` : ""}</option>)}
    </select></label>
    {!nestedWide && selectedNavigation ? <div className={s.nestedMobile}>{selectedNavigation}</div> : null}
  </nav>;
}
