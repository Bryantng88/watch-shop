export type MediaIntakeBatchItem = {
  watchId: string;
  productId: string;
  stage: "photography" | "media-processing";
  status: "ACCEPTED" | "SKIPPED" | "FAILED";
  projectionDeliveryKey?: string;
  reason?: string;
};

export function mediaIntakeBatchId(actorId: string, requestId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))
    throw new Error("Mã batch Media không hợp lệ.");
  return `${actorId}_${requestId.toLowerCase()}`;
}
