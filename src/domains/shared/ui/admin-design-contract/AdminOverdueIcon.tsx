import { TriangleAlert } from "lucide-react";
import styles from "./AdminOverdueIcon.module.css";

/** Compact overdue signal shared by work and technical case lists. */
export function AdminOverdueIcon() {
  return <span role="img" aria-label="Quá hạn" title="Quá hạn" className={styles.icon}>
    <TriangleAlert aria-hidden="true" size={10} strokeWidth={2} fill="currentColor" />
  </span>;
}
