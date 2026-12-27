import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PERMISSIONS } from "@/constants/permissions";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { processWatchCoverMask, readWatchCoverMaskImage } from "@/domains/watch/application/process-watch-cover-mask.application";
import { COVER_MASK_LIMITS, CoverMaskInputError, parseCoverMaskStrokes } from "@/domains/watch/shared/cover-mask";
import { WatchCoverMaskSourceError } from "@/domains/media/application";
import { parseCoverImageAdjustment } from "@/domains/watch/shared/parse-cover-image-adjustment";
export const runtime = "nodejs";
export const maxDuration = 30;
const key = z.string().trim().min(1).max(2048);
const keys = z.object({ sourceStorageKey: key, storageKey: key });
const headers = { "Cache-Control": "private, no-store" };
function failure(error: unknown, fallback: string) {
  if (error instanceof CoverMaskInputError || error instanceof WatchCoverMaskSourceError)
    return NextResponse.json({ error: error.message }, { status: 400, headers });
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return NextResponse.json({ error: "Dữ liệu chỉnh ảnh chưa hợp lệ. Hãy thử lại." }, { status: 400, headers });
  return NextResponse.json({ error: fallback }, { status: 502, headers });
}
async function jsonBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) throw new CoverMaskInputError("Thiếu dữ liệu nét cọ.");
  const chunks: Uint8Array[] = []; let size = 0;
  try { for (;;) { const next = await reader.read(); if (next.done) break;
    size += next.value.length;
    if (size > COVER_MASK_LIMITS.bodyBytes) { await reader.cancel(); throw new CoverMaskInputError("Dữ liệu nét cọ quá lớn. Hãy áp dụng từng đợt nhỏ."); }
    chunks.push(next.value);
  }} finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE); if (auth instanceof Response) return auth;
  try {
    const input = keys.extend({ image: z.enum(["source", "cutout"]) }).strict().parse(Object.fromEntries(request.nextUrl.searchParams));
    const { id } = await context.params;
    const bytes = await readWatchCoverMaskImage({ productId: id, sourceStorageKey: input.sourceStorageKey, cutoutStorageKey: input.storageKey, image: input.image });
    return new NextResponse(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/png" } });
  } catch (error) { return failure(error, "Chưa tải được ảnh để chỉnh. Hãy thử lại."); }
}
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE); if (auth instanceof Response) return auth;
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ error: "Yêu cầu không cùng website." }, { status: 403, headers });
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return NextResponse.json({ error: "Dữ liệu phải là JSON." }, { status: 415, headers });
  try {
    const body = keys.extend({ action: z.enum(["preview", "apply"]), strokes: z.unknown(), adjustment: z.unknown() }).strict().parse(await jsonBody(request));
    const { id } = await context.params;
    const adjustment = parseCoverImageAdjustment(body.adjustment);
    if (!adjustment) throw new CoverMaskInputError("Thiếu thiết lập Cover.");
    const result = await processWatchCoverMask({ productId: id, sourceStorageKey: body.sourceStorageKey, cutoutStorageKey: body.storageKey, action: body.action, strokes: parseCoverMaskStrokes(body.strokes), adjustment });
    if (Buffer.isBuffer(result)) return new NextResponse(new Uint8Array(result), { headers: { ...headers, "Content-Type": "image/png" } });
    return NextResponse.json({ ok: true, data: result }, { headers });
  } catch (error) { return failure(error, "Chưa áp dụng được nét cọ. Hãy thử lại."); }
}
