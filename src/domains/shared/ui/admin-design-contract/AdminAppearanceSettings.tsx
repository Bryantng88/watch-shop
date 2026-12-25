"use client";
import type {CSSProperties} from "react";
import {useAdminNavigationProfile,useAdminSimplePalette,useAdminDesktopPalette,useAdminChatBubbleStyle} from "./AdminNavigationProfile";
import {ADMIN_CHAT_BUBBLE_STYLES,type AdminChatBubbleStyle} from "./AdminChatBubbleStyle";
import {ADMIN_SIMPLE_PALETTES,type AdminSimplePalette} from "./AdminSimplePalette";
import styles from "./AdminAppearanceSettings.module.css";

export function AdminAppearanceSettings({userId}:{userId:string}){
 const {profile,setProfile}=useAdminNavigationProfile(userId),{palette,setPalette}=useAdminSimplePalette(userId);
 const desktop=useAdminDesktopPalette();
 const {bubbleStyle,setBubbleStyle}=useAdminChatBubbleStyle(userId);
 return <div className={styles.settings}>
  <fieldset><legend>Giao diện</legend><div className={styles.modes}>{(["simple","dark"] as const).map(mode=><label key={mode}><input type="radio" name="admin-appearance" checked={profile===mode} onChange={()=>setProfile(mode)}/>{mode==="simple"?"Simple":"Midnight Blue"}</label>)}</div></fieldset>
  {profile==="simple"&&desktop&&<fieldset><legend>Màu header và tương tác trên máy tính</legend><div className={styles.palettes}>{(Object.keys(ADMIN_SIMPLE_PALETTES) as AdminSimplePalette[]).map(key=>{const p=ADMIN_SIMPLE_PALETTES[key];return <label key={key} className={styles.choice} data-selected={palette===key} style={{"--palette-header":p.header,"--palette-text":p.headerText,"--palette-ring":p.ring} as CSSProperties}>
   <input type="radio" name="admin-simple-palette" checked={palette===key} onChange={()=>setPalette(key)}/><span className={styles.swatch} aria-hidden="true">Aa</span><span>{p.label}</span>
  </label>;})}</div></fieldset>}
  <fieldset><legend>Bong bóng tin nhắn của bạn</legend><div className={styles.bubbles}>{(Object.keys(ADMIN_CHAT_BUBBLE_STYLES) as AdminChatBubbleStyle[]).map(key=>{const choice=ADMIN_CHAT_BUBBLE_STYLES[key];return <label key={key} className={`${styles.choice} ${styles.bubbleChoice}`} data-selected={bubbleStyle===key}>
   <span className={styles.bubbleLabel}><input type="radio" name="admin-chat-bubbles" checked={bubbleStyle===key} onChange={()=>setBubbleStyle(key)}/>{choice.label}</span>
   <span className={styles.bubblePreview} aria-hidden="true" style={{background:choice.surface,color:choice.text}}>Hẹn bạn lát nữa nhé.</span>
  </label>;})}</div><p className={styles.bubbleNote}>Dùng cho Simple và Midnight Blue, trên máy tính và điện thoại.</p></fieldset>
  <p className={styles.note}>{desktop?"Bộ màu áp dụng cho header, menu, hover và focus trên máy tính. ":""}Ghi nhớ riêng cho tài khoản trên trình duyệt này.</p>
 </div>;
}

