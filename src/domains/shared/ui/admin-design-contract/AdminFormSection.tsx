"use client";

import { useId, type ReactNode } from "react";
import { AdminButton } from "./AdminButton";
import { ChevronDown } from "lucide-react";
import { ADMIN_UI_FOUNDATION as F } from "./admin-ui.foundation";
import styles from "./AdminFormSection.module.css";

/** Layout only: callers retain validation, permissions, async guards and form submission. */
export function AdminFormSection({
  title,
  description,
  leading,
  actions,
  children,
  open = true,
  onToggle,
  surface = "panel",
}: {
  title: ReactNode;
  description?: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  open?: boolean;
  onToggle?: () => void;
  surface?: "panel" | "flat";
}) {
  const id = useId();
  return (
    <section
      className={styles.section}
      data-surface={surface}
      data-admin-form-section
      data-admin-form-panel
      style={{ fontFamily: F.fontFamily }}
      aria-labelledby={id + "-title"}
    >
      <header className={styles.header}>
        <div className={styles.identity}>
          {leading && <span className={styles.leading}>{leading}</span>}
          <div>
            <h2 id={id + "-title"} className={styles.title}>
              {title}
            </h2>
            {description && (
              <div className={styles.description}>{description}</div>
            )}
          </div>
        </div>
        <div className={styles.actions}>
          {actions}
          {onToggle && (
            <AdminButton variant="contextual" iconOnly density="compact"
              type="button"
              className={styles.toggle}
              aria-label={
                (open ? "Thu gọn " : "Mở rộng ") +
                (typeof title === "string" ? title : "nội dung")
              }
              aria-expanded={open}
              aria-controls={id}
              onClick={onToggle}
            >
              <ChevronDown
                size={16}
                style={{ transform: open ? "rotate(180deg)" : undefined }}
              />
            </AdminButton>
          )}
        </div>
      </header>
      {open && (
        <div id={id} className={styles.body}>
          {children}
        </div>
      )}
    </section>
  );
}
export function AdminFormFields({
  children,
  columns = 2,
  className,
}: {
  children: ReactNode;
  columns?: 1 | 2 | 3 | 4;
  className?: string;
}) {
  return (
    <div
      className={[styles.fields, className].filter(Boolean).join(" ")}
      data-columns={columns}
    >
      {children}
    </div>
  );
}
export function AdminFormActions({
  children,
  leading,
  divider = true,
}: {
  children: ReactNode;
  leading?: ReactNode;
  divider?: boolean;
}) {
  return (
    <div className={styles.footer} data-divider={divider || undefined}>
      {leading && <div className={styles.footerLeading}>{leading}</div>}
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
