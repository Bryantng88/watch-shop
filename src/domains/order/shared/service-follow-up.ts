export type OrderTechnicalIssue = {
  id: string;
  title: string;
  status: string;
  serviceRequestId: string;
  serviceRefNo: string | null;
  billing: "INCLUDED" | "PENDING" | "ADDED";
  chargeOrderId: string | null;
  chargeOrderRef: string | null;
};
export type ServiceFollowUpContext = {
  version: string;
  issue: OrderTechnicalIssue;
  order: {
    id: string;
    refNo: string | null;
    customerName: string | null;
    itemTitle: string;
    itemId: string;
  } | null;
  charge: { orderId: string; refNo: string | null; price: number } | null;
  mode: "APPEND" | "SUPPLEMENT" | "BLOCKED";
  reason: string | null;
  candidates: Array<{
    id: string;
    orderId: string;
    refNo: string | null;
    customerName: string | null;
    title: string;
    watchNote: string | null;
  }>;
  canLink: boolean;
  canCharge: boolean;
};
export const technicalIssueLabel = (status: string) =>
  ({
    OPEN: "Đang mở",
    CONFIRMED: "Sẵn sàng xử lý",
    IN_PROGRESS: "Đang xử lý",
    DONE: "Hoàn tất",
    COMPLETED: "Hoàn tất",
    CANCELED: "Đã hủy",
  })[status] || status;
