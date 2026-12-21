import { NextRequest, NextResponse } from "next/server";
import { searchCustomerSellers } from "@/domains/acquisition/server/customer-seller.service";
import { requireAnyPermissionApi } from "@/server/auth/requirePermissionApi";
import { PERMISSIONS as P } from "@/constants/permissions";
import { customerSellerAccess } from "@/domains/acquisition/server/customer-seller-access";
export async function GET(request: NextRequest) {
  const user = await requireAnyPermissionApi([
    P.WATCH_ACQUISITION_CREATE,
    P.ACQUISITION_CREATE_ALL,
  ]);
  if (user instanceof Response) return user;
  if (!customerSellerAccess(user, { customerId: true }))
    return NextResponse.json(
      { error: "Không có quyền xem khách hàng." },
      { status: 403 },
    );
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (q.length > 100)
    return NextResponse.json({ error: "Từ khóa quá dài." }, { status: 400 });
  if (q.length < 2)
    return NextResponse.json(
      { items: [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  try {
    const items = await searchCustomerSellers(q);
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Không tải được khách hàng. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
