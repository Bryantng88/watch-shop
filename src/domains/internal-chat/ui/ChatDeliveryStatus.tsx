"use client";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminUserAvatar } from "@/domains/shared/ui/admin-design-contract/AdminUserAvatar";
import type { ChatReceipt } from "../shared/chat.types";
import { chatFullTime } from "../shared/chat-presentation";
import styles from "./InternalChat.module.css";

/** Recipient snapshots, rather than current membership, own this compact read indicator. */
export function ChatDeliveryStatus({
  label,
  receipts,
  interactive,
  onDetails,
}: {
  label: string;
  receipts: readonly ChatReceipt[];
  interactive: boolean;
  onDetails: () => void;
}) {
  if (!interactive)
    return <span className={styles.deliveryStatus}>{label}</span>;
  const seen = receipts.filter((row) => row.seen),
    visible = seen.slice(0, 3),
    remaining = seen.length - visible.length;
  const title = seen.length
    ? visible
        .map(
          (row) =>
            `${row.person.name}${row.readAt && Number.isFinite(Date.parse(row.readAt)) ? ` · ${chatFullTime(row.readAt)}` : ""}`,
        )
        .join("\n") + (remaining ? `\nVà ${remaining} người khác` : "")
    : "Xem trạng thái đọc của từng người";
  return (
    <AdminButton
      variant="quiet"
      density="compact"
      type="button"
      className={`${styles.deliveryStatus} ${styles.deliveryButton}`}
      aria-label={`${label}. Xem người nhận và thời điểm đọc`}
      title={title}
      onClick={onDetails}
    >
      {seen.length ? (
        <span className={styles.deliveryReaders}>
          {visible.map((row) => (
            <AdminUserAvatar
              key={row.person.id}
              user={row.person}
              size="xs"
              className={styles.deliveryAvatar}
            />
          ))}
          {remaining > 0 && (
            <span className={styles.deliveryRemaining}>+{remaining}</span>
          )}
        </span>
      ) : (
        label
      )}
    </AdminButton>
  );
}
