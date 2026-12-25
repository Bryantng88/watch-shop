"use client";

import { createContext, createElement, useContext, useCallback, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import "./AdminAppearance.css";
import "./AdminSimpleInteractions.css";
import {ADMIN_SIMPLE_PALETTES,normalizeSimplePalette,simplePaletteColors,type AdminSimplePalette} from "./AdminSimplePalette";
import { ADMIN_DARK_COLORS, ADMIN_UI_FOUNDATION } from "./admin-ui.foundation";
import { ADMIN_CHAT_BUBBLE_STYLES, normalizeChatBubbleStyle, type AdminChatBubbleStyle } from "./AdminChatBubbleStyle";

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

const paletteChoices=new Map<string,AdminSimplePalette>();
export function useAdminSimplePalette(userId?:string){
 const key=`admin:simple-palette:v1:${userId??"anonymous"}`;
 const snapshot=useCallback(()=>{if(paletteChoices.has(key))return paletteChoices.get(key)!;try{return normalizeSimplePalette(localStorage.getItem(key));}catch{return "gray" as const;}},[key]);
 const subscribe=useCallback((notify:()=>void)=>{const storage=(event:StorageEvent)=>{if(event.key===key||event.key===null){paletteChoices.delete(key);notify();}};window.addEventListener(changed,notify);window.addEventListener("storage",storage);return()=>{window.removeEventListener(changed,notify);window.removeEventListener("storage",storage);};},[key]);
 const palette=useSyncExternalStore(subscribe,snapshot,()=>"gray" as const);
 const setPalette=(value:AdminSimplePalette)=>{const next=normalizeSimplePalette(value);try{localStorage.setItem(key,next);paletteChoices.delete(key);}catch{paletteChoices.set(key,next);}window.dispatchEvent(new Event(changed));};
 return {palette,setPalette};
}

const desktopPaletteQuery="(min-width: 761px)";
const bubbleChoices = new Map<string, AdminChatBubbleStyle>();
export function useAdminChatBubbleStyle(userId?: string) {
  const key = `admin:chat-bubbles:v1:${userId ?? "anonymous"}`;
  const snapshot = useCallback(() => {
    if (bubbleChoices.has(key)) return bubbleChoices.get(key)!;
    try { return normalizeChatBubbleStyle(localStorage.getItem(key)); } catch { return "soft" as const; }
  }, [key]);
  const subscribe = useCallback((notify: () => void) => {
    const storage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) { bubbleChoices.delete(key); notify(); }
    };
    window.addEventListener(changed, notify);
    window.addEventListener("storage", storage);
    return () => { window.removeEventListener(changed, notify); window.removeEventListener("storage", storage); };
  }, [key]);
  const bubbleStyle = useSyncExternalStore(subscribe, snapshot, () => "soft" as const);
  const setBubbleStyle = (value: AdminChatBubbleStyle) => {
    const next = normalizeChatBubbleStyle(value);
    try { localStorage.setItem(key, next); bubbleChoices.delete(key); } catch { bubbleChoices.set(key, next); }
    window.dispatchEvent(new Event(changed));
  };
  return { bubbleStyle, setBubbleStyle };
}

const subscribeDesktopPalette=(notify:()=>void)=>{const query=window.matchMedia(desktopPaletteQuery);query.addEventListener("change",notify);return()=>query.removeEventListener("change",notify);};
/** Simple palette choices belong to desktop; mobile retains its existing blue UI. */
export function useAdminDesktopPalette(){return useSyncExternalStore(subscribeDesktopPalette,()=>window.matchMedia(desktopPaletteQuery).matches,()=>false);}

const NavigationProfileContext = createContext<{profile:NavigationProfile;palette:AdminSimplePalette;desktop:boolean}>({profile:"simple",palette:"gray",desktop:false});

/** One user-scoped preference drives every navigation surface in the shell. */
export function AdminNavigationProfileProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { profile } = useAdminNavigationProfile(userId);
  const { palette } = useAdminSimplePalette(userId);
  const { bubbleStyle } = useAdminChatBubbleStyle(userId);
  const desktop=useAdminDesktopPalette();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-admin-chat-bubbles");
    const tokens = ADMIN_CHAT_BUBBLE_STYLES[bubbleStyle];
    const keys = ["surface", "text", "muted", "link"] as const;
    const prior = keys.map(key => root.style.getPropertyValue(`--admin-chat-own-${key}`));
    root.setAttribute("data-admin-chat-bubbles", bubbleStyle);
    keys.forEach(key => root.style.setProperty(`--admin-chat-own-${key}`, tokens[key]));
    return () => {
      if (previous === null) root.removeAttribute("data-admin-chat-bubbles");
      else root.setAttribute("data-admin-chat-bubbles", previous);
      keys.forEach((key, index) => {
        if (prior[index]) root.style.setProperty(`--admin-chat-own-${key}`, prior[index]);
        else root.style.removeProperty(`--admin-chat-own-${key}`);
      });
    };
  }, [bubbleStyle, userId]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-admin-appearance");
    const colors:Record<string,string>=profile==="dark"?ADMIN_DARK_COLORS:desktop?simplePaletteColors(palette):{};
    const keys=Array.from(new Set([...Object.keys(ADMIN_DARK_COLORS),...Object.keys(simplePaletteColors(palette))]));
    const previousPalette=root.getAttribute("data-admin-palette");
    if(profile==="simple"&&desktop)root.setAttribute("data-admin-palette",palette);else root.removeAttribute("data-admin-palette");
    const prior = keys.map(key => root.style.getPropertyValue(`--admin-color-${key}`));
    root.setAttribute("data-admin-appearance", profile);
    for (const key of keys) {
      if (colors[key]) root.style.setProperty(`--admin-color-${key}`, colors[key]);
      else root.style.removeProperty(`--admin-color-${key}`);
    }
    return () => {
      if(previousPalette===null)root.removeAttribute("data-admin-palette");else root.setAttribute("data-admin-palette",previousPalette);
      if (previous === null) root.removeAttribute("data-admin-appearance");
      else root.setAttribute("data-admin-appearance", previous);
      keys.forEach((key, index) => {
        if (prior[index]) root.style.setProperty(`--admin-color-${key}`, prior[index]);
        else root.style.removeProperty(`--admin-color-${key}`);
      });
    };
  }, [profile,palette,desktop]);
  return createElement(NavigationProfileContext.Provider, { value: {profile,palette,desktop} }, children);
}

export function useAdminNavigationTheme() {
  const {profile,palette,desktop} = useContext(NavigationProfileContext);
  const p=ADMIN_SIMPLE_PALETTES[palette];
  return { profile, palette, theme: profile==="dark"?ADMIN_UI_FOUNDATION.navigationProfiles.dark:!desktop?ADMIN_UI_FOUNDATION.navigationProfiles.simple:{...ADMIN_UI_FOUNDATION.navigationProfiles.simple,active:p.accent,selected:p.selected,hover:p.hover} };
}


/** Only the global header gets the saturated surface. Workspace navigation stays on the canvas. */
export function useAdminHeaderTheme(userId?:string){
 const {profile}=useAdminNavigationProfile(userId),{palette}=useAdminSimplePalette(userId),p=ADMIN_SIMPLE_PALETTES[palette];
 const desktop=useAdminDesktopPalette();
 const dark=ADMIN_UI_FOUNDATION.navigationProfiles.dark;
 const mobile=ADMIN_UI_FOUNDATION.navigationProfiles.simple;
 if(profile==="simple"&&!desktop)return {...mobile,indicator:mobile.active,hoverLine:"transparent",indicatorHeight:"2px",hoverText:mobile.active,focus:mobile.active,search:"transparent",selectedSurface:"transparent"};
 return profile==="dark"?{...dark,indicator:dark.active,hoverLine:"transparent",indicatorHeight:"2px",hoverText:dark.active,focus:dark.active,search:"transparent",selectedSurface:"transparent"}:{background:p.header,text:p.headerText,muted:p.headerMuted,active:p.headerActive,indicator:p.headerActive,hoverLine:p.headerHoverLine,indicatorHeight:p.indicatorHeight,hoverText:p.headerHoverText,hover:p.headerHover,border:p.headerBorder,scheme:"light",focus:p.headerFocus,search:p.search,selectedSurface:"transparent"};
}

