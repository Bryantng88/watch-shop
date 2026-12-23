import type { ReactNode } from "react";
import { ADMIN_OPERATION_CONTENT_BASE_CLASS } from "@/domains/shared/ui/layout/admin-content";
import styles from "./BusinessListShell.module.css";

export default function BusinessListShell({
    header,
    filters,
    children,
    pagination,
    className = "",
}: {
    header: ReactNode;
    filters?: ReactNode;
    children: ReactNode;
    pagination?: ReactNode;
    className?: string;
}) {
    return (
        <div data-admin-business-list className={`${ADMIN_OPERATION_CONTENT_BASE_CLASS} ${styles.flow} ${className}`}>
            {header}
            {filters ? (
                <div className={styles.filters}>
                    {filters}
                    {children}
                </div>
            ) : (
                children
            )}
            {pagination}
        </div>
    );
}
