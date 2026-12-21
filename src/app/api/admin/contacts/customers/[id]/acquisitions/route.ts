import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/getCurrentUser";
import { PERMISSIONS as P } from "@/constants/permissions";
import { contactAccess } from "@/domains/contacts/shared/contact-access";
import { resolveAcquisitionListScope } from "@/domains/acquisition/server/acquisition-access.service";
import { getCustomerAcquisitions } from "@/domains/acquisition/server/customer-acquisitions.service";
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const permissions = user.roles?.includes("ADMIN")
    ? Object.values(P)
    : user.permissions;
  if (
    !contactAccess(user, "customers").read ||
    resolveAcquisitionListScope(permissions) === "NONE"
  )
    return NextResponse.json(
      { error: "Không có quyền xem lịch sử thu mua." },
      { status: 403 },
    );
  const { id } = await context.params,
    page = Number(request.nextUrl.searchParams.get("page") || 1);
  if (
    !id.trim() ||
    id.length > 100 ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000
  )
    return NextResponse.json(
      { error: "Bộ lọc không hợp lệ." },
      { status: 400 },
    );
  try {
    return NextResponse.json(
      await getCustomerAcquisitions(id, page, permissions),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Không tải được lịch sử thu mua." },
      { status: 500 },
    );
  }
}
