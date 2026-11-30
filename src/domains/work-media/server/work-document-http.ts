import { WorkMediaError } from "../shared/work-media-error";
import { workMediaFailure } from "./work-media-http";
export function workDocumentFailure(error: unknown) {
  if (error instanceof WorkMediaError) {
    return workMediaFailure(
      new WorkMediaError(
        error.message
          .replaceAll("Ảnh", "Tài liệu")
          .replaceAll("ảnh", "tài liệu"),
        error.status,
      ),
    );
  }
  const status =
    error && typeof error === "object" && "status" in error
      ? Number(error.status)
      : 500;
  return workMediaFailure(
    new WorkMediaError(
      status === 403
        ? "Bạn không có quyền truy cập tài liệu công việc này."
        : "Không thể xử lý tài liệu công việc. Vui lòng thử lại.",
      status,
    ),
  );
}
