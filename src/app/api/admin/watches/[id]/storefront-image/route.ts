import { after, NextRequest, NextResponse } from "next/server";

import { PERMISSIONS } from "@/constants/permissions";
import { returnWatchCoverApplication, setWatchCoverApplication } from "@/domains/watch/application";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { getWatchCoverDraftApplication } from "@/domains/watch/application/get-watch-cover-draft.application";
import { saveWatchCoverDraftApplication } from "@/domains/watch/application/save-watch-cover-draft.application";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => null);
  if (typeof body?.storageKey !== "string" || !body.storageKey.trim()) return NextResponse.json({ error: "Thiếu ảnh Cover." }, { status: 400 });
  try {
    const { id } = await params;
    return NextResponse.json({ data: await saveWatchCoverDraftApplication(id, body.storageKey.trim()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Chưa lưu được Cover nháp." }, { status: 400 });
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  try {
    const { id } = await params;
    const draft = await getWatchCoverDraftApplication(id);
    return NextResponse.json({ data: { draft } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Chưa tải được Cover đang làm dở. Vui lòng thử lại." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;

  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const result = await setWatchCoverApplication({
      productId: id,
      storageKey: String(body?.storageKey ?? body?.fileKey ?? "").trim(),
      entryPoint: body?.entryPoint === "WATCH_LIST_QUICK" ? "WATCH_LIST_QUICK" : null,
      actorUserId: auth.id ?? null,
      deferConsumers: (work) => after(work),
    });
    return NextResponse.json({ ok: true, data: result });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không thể cập nhật ảnh Cover." },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;

  try {
    const { id } = await params;
    const result = await returnWatchCoverApplication({
      productId: id,
      actorUserId: auth.id ?? null,
      deferConsumers: (work) => after(work),
    });
    return NextResponse.json({ ok: true, data: result });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không thể trả ảnh về kho Cover." },
      { status: 400 },
    );
  }
}
