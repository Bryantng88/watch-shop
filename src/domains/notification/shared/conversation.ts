export const NOTIFICATION_CONVERSATION_ID = "system-notifications";
export const NOTIFICATION_CONVERSATION_HREF =
  "/admin/personal-work?chat=" + NOTIFICATION_CONVERSATION_ID;
export const NOTIFICATION_CATEGORIES = [
  { value: "all", label: "Tất cả" },
  { value: "work", label: "Công việc" },
  { value: "technical", label: "Kỹ thuật" },
  { value: "orders", label: "Đơn hàng" },
  { value: "media", label: "Media" },
  { value: "stock", label: "Kho hàng" },
  { value: "payments", label: "Thanh toán" },
  { value: "system", label: "Hệ thống" },
] as const;
