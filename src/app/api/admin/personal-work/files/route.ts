import { NextRequest, NextResponse } from "next/server";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { PERMISSIONS } from "@/constants/permissions";
import { workDocumentMediaService } from "@/domains/work-media/server/work-media.service";
import {
  authorizeWorkMedia,
  WorkMediaError,
} from "@/domains/work-media/server/work-media-access";
import {
  boundedWorkImageForm,
  checkWorkMediaOrigin,
} from "@/domains/work-media/server/work-media-http";
import { workDocumentFailure } from "@/domains/work-media/server/work-document-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const target = (request: NextRequest) => ({
  workId: request.nextUrl.searchParams.get("workId") || "",
  entryId: request.nextUrl.searchParams.get("entryId") || undefined,
});
export async function GET(request: NextRequest) {
  const auth = await requirePermissionApi(PERMISSIONS.TASK_VIEW);
  if (auth instanceof Response) return auth;
  try {
    checkWorkMediaOrigin(request);
    return NextResponse.json(
      await workDocumentMediaService.list(target(request), auth),
      { headers },
    );
  } catch (error) {
    return workDocumentFailure(error);
  }
}
export async function POST(request: NextRequest) {
  const auth = await requirePermissionApi(PERMISSIONS.TASK_VIEW);
  if (auth instanceof Response) return auth;
  try {
    checkWorkMediaOrigin(request);
    const owner = target(request);
    await authorizeWorkMedia(owner, auth, true);
    const form = await boundedWorkImageForm(request),
      file = form.get("file");
    if (!(file instanceof File))
      throw new WorkMediaError("Chọn tài liệu cần đính kèm.");
    const item = await workDocumentMediaService.upload(owner, auth, {
      uploadId: String(form.get("uploadId") || ""),
      bytes: new Uint8Array(await file.arrayBuffer()),
      mimeType: file.type,
      name: file.name,
    });
    return NextResponse.json({ item }, { headers });
  } catch (error) {
    return workDocumentFailure(error);
  }
}
