import { WorkMediaError } from "../shared/work-media-error";
import { workMediaFailure } from "./work-media-http";
export function workDocumentFailure(error: unknown) {
  return workMediaFailure(
    error instanceof WorkMediaError
      ? new WorkMediaError(
          error.message
            .replaceAll("Ảnh", "Tài liệu")
            .replaceAll("ảnh", "tài liệu"),
          error.status,
        )
      : error,
  );
}
