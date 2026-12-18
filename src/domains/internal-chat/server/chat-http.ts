import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getCurrentUserPermissions } from "@/server/auth/requirePermission";
import { ChatError, type ChatActor } from "./chat-access";
export const chatHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};
export async function chatHttpActor(): Promise<ChatActor> {
  const { user } = await getCurrentUserPermissions();
  if (!user) throw new ChatError("Phiên đăng nhập đã hết hạn.", 401);
  return { id: user.id, roles: user.roles, permissions: user.permissions };
}
export function checkChatOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site")
    throw new ChatError("Nguồn yêu cầu không hợp lệ.", 403);
  const origin = request.headers.get("origin");
  const allowed = new Set([new URL(request.url).origin]);
  if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).origin);
  if (!origin || !allowed.has(origin))
    throw new ChatError("Nguồn yêu cầu không hợp lệ.", 403);
}
export async function boundedChatBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length") || 0) > limit)
    throw new ChatError("Yêu cầu quá lớn.", 413);
  if (!request.body) throw new ChatError("Thiếu nội dung.");
  const reader = request.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new ChatError("Yêu cầu quá lớn.", 413);
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
export function chatFailure(error: unknown) {
  const status =
    error instanceof ChatError
      ? error.status
      : error instanceof ZodError || error instanceof SyntaxError
        ? 400
        : 500;
  return NextResponse.json(
    {
      error:
        error instanceof ChatError
          ? error.message
          : status === 400
            ? "Thông tin chat không hợp lệ."
            : "Chưa thực hiện được yêu cầu. Vui lòng thử lại.",
    },
    { status, headers: chatHeaders },
  );
}
