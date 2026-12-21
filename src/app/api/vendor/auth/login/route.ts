import { NextResponse } from "next/server";
import { vendorLoginService } from "@/app/(admin)/admin/auth/_server/auth.service";
import { assertVendorMutationOrigin, vendorPortalResponseError } from "@/domains/service/server/vendor-portal/vendor-portal-http";

export async function POST(request: Request) {
  try {
    assertVendorMutationOrigin(request);
    if (Number(request.headers.get("content-length") || 0) > 4096) return NextResponse.json({ message: "Dữ liệu quá lớn." }, { status: 413 });
    try {
      const identity = await vendorLoginService(await request.json(),request.headers.get("user-agent")||undefined);
      return NextResponse.json({ homePath: identity.homePath }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ message: "Tên đăng nhập hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
  } catch (error) { return vendorPortalResponseError(error); }
}
