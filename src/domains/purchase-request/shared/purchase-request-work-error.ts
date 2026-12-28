const messages = {
  PURCHASE_REQUEST_RESULT_REQUIRED: "Hãy lập đơn hoặc chốt kết quả yêu cầu khách hàng trước khi hoàn tất công việc.",
  PURCHASE_REQUEST_ALREADY_CLOSED: "Yêu cầu khách hàng đã chốt kết quả; không mở lại công việc nguồn.",
};

/** Only these expected source-state errors may cross the action boundary. */
export class PurchaseRequestWorkStateError extends Error {
  constructor(readonly code: keyof typeof messages) {
    super(messages[code]);
    this.name = "PurchaseRequestWorkStateError";
  }
}
