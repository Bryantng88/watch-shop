import { NextRequest, NextResponse } from "next/server";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { PERMISSIONS } from "@/constants/permissions";
import { workDocumentMediaService } from "@/domains/work-media/server/work-media.service";
import { checkWorkMediaOrigin } from "@/domains/work-media/server/work-media-http";
import { workDocumentFailure } from "@/domains/work-media/server/work-document-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: NextRequest, context: Context) {
  const auth = await requirePermissionApi(PERMISSIONS.TASK_VIEW);
  if (auth instanceof Response) return auth;
  try {
    checkWorkMediaOrigin(request);
    const file = await workDocumentMediaService.readFile(
      (await context.params).id,
      auth,
    );
    return new NextResponse(Buffer.from(file.bytes), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.bytes.length),
        "Content-Disposition": `${request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="work-document"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/'/g, "%27")}`,
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    return workDocumentFailure(error);
  }
}
export async function DELETE(request: NextRequest, context: Context) {
  const auth = await requirePermissionApi(PERMISSIONS.TASK_VIEW);
  if (auth instanceof Response) return auth;
  try {
    checkWorkMediaOrigin(request);
    await workDocumentMediaService.remove((await context.params).id, auth);
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return workDocumentFailure(error);
  }
}
