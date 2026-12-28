"use client";

import { useId } from "react";
import styles from "./AdminUrgentIcon.module.css";

/** Small static priority accent; its parent owns the accessible priority label. */
export function AdminUrgentIcon({ size = 14 }: { size?: number }) {
  const gradient = `urgent-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return <svg className={styles.icon} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <defs><linearGradient id={gradient} x1="5" y1="2" x2="14" y2="18" gradientUnits="userSpaceOnUse">
      <stop stopColor="#fff4b0"/><stop offset=".4" stopColor="#fbbf24"/><stop offset="1" stopColor="#f97316"/>
    </linearGradient></defs>
    <path d="M12.8 1.5 3.5 10h6l-1 8.5L17 7h-6Z" fill={`url(#${gradient})`} stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round"/>
    <path d="m11.8 4-5 5h4.1l-.5 5.1" fill="none" stroke="#fff9df" strokeWidth=".8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
