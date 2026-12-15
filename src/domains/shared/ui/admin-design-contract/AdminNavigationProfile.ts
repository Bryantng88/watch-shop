"use client";

import { createContext, createElement, useContext, useCallback, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import "./AdminAppearance.css";
import { ADMIN_DARK_COLORS, ADMIN_UI_FOUNDATION } from "./admin-ui.foundation";

export type NavigationProfile = "simple" | "dark";
const changed = "admin-navigation-profile-changed";
const sessionChoices = new Map<string, NavigationProfile>();
const normalize = (value: string | null): NavigationProfile => value === "dark" ? "dark" : "simple";

/** Browser preference only; never changes account permissions or server configuration. */
export function useAdminNavigationProfile(userId?: string) {
  const key = `admin:navigation-profile:v1:${userId ?? "anonymous"}`;
  const snapshot = useCallback((): NavigationProfile => {
    if (sessionChoices.has(key)) return sessionChoices.get(key)!;
    try { return normalize(localStorage.getItem(key)); } catch { return "simple"; }
  }, [key]);
  const subscribe = useCallback((notify: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) { sessionChoices.delete(key); notify(); } };
    window.addEventListener(changed, notify);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(changed, notify); window.removeEventListener("storage", onStorage); };
  }, [key]);
  const profile = useSyncExternalStore(subscribe, snapshot, () => "simple" as const);
  const setProfile = (value: NavigationProfile) => {
    const next = normalize(value);
    try { localStorage.setItem(key, next); sessionChoices.delete(key); }
    catch { sessionChoices.set(key, next); }
    window.dispatchEvent(new Event(changed));
  };
  return { profile, setProfile };
}

const NavigationProfileContext = createContext<NavigationProfile>("simple");

/** One user-scoped preference drives every navigation surface in the shell. */
export function AdminNavigationProfileProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { profile } = useAdminNavigationProfile(userId);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-admin-appearance");
    const keys = Object.keys(ADMIN_DARK_COLORS) as (keyof typeof ADMIN_DARK_COLORS)[];
    const prior = keys.map(key => root.style.getPropertyValue(`--admin-color-${key}`));
    root.setAttribute("data-admin-appearance", profile);
    for (const key of keys) {
      if (profile === "dark") root.style.setProperty(`--admin-color-${key}`, ADMIN_DARK_COLORS[key]);
      else root.style.removeProperty(`--admin-color-${key}`);
    }
    return () => {
      if (previous === null) root.removeAttribute("data-admin-appearance");
      else root.setAttribute("data-admin-appearance", previous);
      keys.forEach((key, index) => {
        if (prior[index]) root.style.setProperty(`--admin-color-${key}`, prior[index]);
        else root.style.removeProperty(`--admin-color-${key}`);
      });
    };
  }, [profile]);
  return createElement(NavigationProfileContext.Provider, { value: profile }, children);
}

export function useAdminNavigationTheme() {
  const profile = useContext(NavigationProfileContext);
  return { profile, theme: ADMIN_UI_FOUNDATION.navigationProfiles[profile] };
}
