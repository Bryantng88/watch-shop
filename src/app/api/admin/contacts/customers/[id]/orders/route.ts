import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/getCurrentUser";
import { customerOrdersAccess } from "@/domains/contacts/shared/contact-access";
import { getCustomerOrders } from "@/domains/order/server/customer/customer-orders.service";

import { validDirectoryView } from "@/domains/contacts/shared/contact-directory";

export const dynamic = "force-dynamic";
export async function GET(request: NextRequest, context: {params: Promise<{id: string}>}) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({error: "Chưa đăng nhập."}, {status: 401});
  if (!customerOrdersAccess(user)) return NextResponse.json({error: "Không có quyền xem đơn hàng của khách."}, {status: 403});
  const {id} = await context.params;
  const view=request.nextUrl.searchParams.get("view")||"all";
  const page = Number(request.nextUrl.searchParams.get("page") || 1);
  if (!validDirectoryView("customers",view)) return NextResponse.json({error:"Bộ lọc không hợp lệ."},{status:400});
  if (!id.trim() || id.length > 100 || !Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return NextResponse.json({error: "Bộ lọc không hợp lệ."}, {status: 400});
  }
  try {
    const result = await getCustomerOrders(id, page,undefined,view,user.roles?.includes("ADMIN") || user.permissions.includes("SERVICE_VIEW"));
    if (!result) return NextResponse.json({error: "Không tìm thấy khách hàng."}, {status: 404});
    return NextResponse.json(result, {headers: {"Cache-Control": "no-store"}});
  } catch {
    return NextResponse.json({error: "Không tải được đơn hàng. Vui lòng thử lại."}, {status: 500});
  }
}
