"use client";

import { forwardRef, type ButtonHTMLAttributes, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { AdminButton } from "./AdminButton";
import { ADMIN_UI_FOUNDATION as F } from "./admin-ui.foundation";
import styles from "./AdminTextAction.module.css";

const tokens = {
  "--admin-text-action-color": F.colors.link,
  "--admin-text-action-focus": F.colors.focusRing,
  "--admin-text-action-height": `${F.controls.compactHeight}px`,
  "--admin-text-action-touch": `${F.controls.touchMinHeight}px`,
  "--admin-text-action-disabled": F.controls.disabledOpacity,
} as CSSProperties;

/** Opens related content in place; retain native button semantics, not a navigation link. */
export const AdminTextAction = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
  function AdminTextAction({ children, className, style, type = "button", ...props }, ref) {
    return <AdminButton {...props} ref={ref} type={type} variant="contextual" className={[styles.action, className].filter(Boolean).join(" ")} style={{ ...style, ...tokens }}>
      {children}<ArrowUpRight className={styles.indicator} aria-hidden="true"/>
    </AdminButton>;
  },
);
