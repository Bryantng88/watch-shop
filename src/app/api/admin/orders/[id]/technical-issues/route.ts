import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/getCurrentUser";
import { prisma } from "@/server/db/client";
import { getOrderTechnicalIssues } from "@/domains/order/server/service-follow-up/order-technical-issues.repo";
export const dynamic = "force-dynamic";
export async function GET(_: Request, c: { params: Promise<{ id: string }> }) {
  const u = await getCurrentUser();
  if (!u)
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (
    !u.roles?.includes("ADMIN") &&
    !["ORDER_VIEW", "SERVICE_VIEW"].every((p) => u.permissions.includes(p))
  )
    return NextResponse.json(
      { error: "Bạn cần quyền xem dịch vụ và đơn hàng." },
      { status: 403 },
    );
  try {
    return NextResponse.json(
      await getOrderTechnicalIssues(prisma, (await c.params).id),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Không tải được TI liên quan." },
      { status: 500 },
    );
  }
}
