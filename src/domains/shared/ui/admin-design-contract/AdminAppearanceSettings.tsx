"use client";
import type {CSSProperties} from "react";
import {useAdminNavigationProfile,useAdminSimplePalette,useAdminDesktopPalette} from "./AdminNavigationProfile";
import {ADMIN_SIMPLE_PALETTES,type AdminSimplePalette} from "./AdminSimplePalette";
import styles from "./AdminAppearanceSettings.module.css";

export function AdminAppearanceSettings({userId}:{userId:string}){
 const {profile,setProfile}=useAdminNavigationProfile(userId),{palette,setPalette}=useAdminSimplePalette(userId);
 const desktop=useAdminDesktopPalette();
 return <div className={styles.settings}>
  <fieldset><legend>Giao diện</legend><div className={styles.modes}>{(["simple","dark"] as const).map(mode=><label key={mode}><input type="radio" name="admin-appearance" checked={profile===mode} onChange={()=>setProfile(mode)}/>{mode==="simple"?"Simple":"Midnight Blue"}</label>)}</div></fieldset>
  {profile==="simple"&&desktop&&<fieldset><legend>Màu header và tương tác trên máy tính</legend><div className={styles.palettes}>{(Object.keys(ADMIN_SIMPLE_PALETTES) as AdminSimplePalette[]).map(key=>{const p=ADMIN_SIMPLE_PALETTES[key];return <label key={key} className={styles.choice} data-selected={palette===key} style={{"--palette-header":p.header,"--palette-text":p.headerText,"--palette-ring":p.ring} as CSSProperties}>
   <input type="radio" name="admin-simple-palette" checked={palette===key} onChange={()=>setPalette(key)}/><span className={styles.swatch} aria-hidden="true">Aa</span><span>{p.label}</span>
  </label>;})}</div></fieldset>}
  <p className={styles.note}>{desktop?"Bộ màu áp dụng cho header, menu, hover và focus trên máy tính. ":""}Ghi nhớ riêng cho tài khoản trên trình duyệt này.</p>
 </div>;
}

