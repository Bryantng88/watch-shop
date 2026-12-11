import { NextResponse } from "next/server";
import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import { VendorPortalError } from "./vendor-portal-access";

export async function vendorRequestUser() {
  const user = await getVendorCurrentUser();
  if (!user) throw new VendorPortalError("Vui lòng đăng nhập.", 401);
  return user;
}

/** Bound profile/avatar payloads while reading, including chunked requests. */
export async function readVendorJson(request: Request, maxBytes: number) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new VendorPortalError("Dữ liệu không hợp lệ.", 415);
  if (Number(request.headers.get("content-length") || 0) > maxBytes) throw new VendorPortalError("Dữ liệu quá lớn.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new VendorPortalError("Dữ liệu không hợp lệ.");
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const part = await reader.read(); if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new VendorPortalError("Dữ liệu quá lớn.", 413); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

export function assertVendorMutationOrigin(request: Request) {
  try {
    const origin = new URL(request.headers.get("origin") || "");
    const host = request.headers.get("host") || new URL(request.url).host;
    if (!["http:", "https:"].includes(origin.protocol) || origin.host.toLowerCase() !== host.toLowerCase()
      || ["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site") || "")) throw new Error();
  } catch { throw new VendorPortalError("Yêu cầu không hợp lệ.", 403); }
}

export function vendorPortalResponseError(error: unknown) {
  if (error instanceof VendorPortalError) return NextResponse.json({ message: error.message }, { status: error.status });
  if (error instanceof SyntaxError) return NextResponse.json({ message: "Dữ liệu không hợp lệ." }, { status: 400 });
  console.error("[vendor-technical] request failed", { kind: error instanceof Error ? error.name : "Unknown" });
  return NextResponse.json({ message: "Chưa xác nhận được kết quả. Vui lòng tải lại để kiểm tra." }, { status: 500 });
}
