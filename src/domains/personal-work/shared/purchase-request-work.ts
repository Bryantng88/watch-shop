/** Stable system work identity; usable by inbox, legacy routes and replay. */
import { createHash } from "node:crypto";
export function purchaseRequestWorkId(requestId: string) {
  const hash = createHash("sha256").update("purchase-request-work:v1:" + requestId).digest("hex");
  return `${hash.slice(0,8)}-${hash.slice(8,12)}-5${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`;
}
