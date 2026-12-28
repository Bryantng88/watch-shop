import { TriangleAlert } from "lucide-react";
import styles from "./AdminOverdueIcon.module.css";

/** Compact overdue signal shared by work and technical case lists. */
export function AdminOverdueIcon({ size }: { size?: number } = {}) {
  return <span role="img" aria-label="Quá hạn" title="Quá hạn" className={styles.icon} style={size ? {width:size,height:size} : undefined}>
    <TriangleAlert aria-hidden="true" size={size ?? 10} strokeWidth={2} fill="currentColor" />
  </span>;
}
