import { NextResponse } from "next/server";
import { getCurrentUserPermissions } from "@/server/auth/requirePermission";
import { orderPriceSnapshot } from "@/domains/order/server/write/order-price.repo";
import { changeOrderPrices } from "@/domains/order/server/write/order-price.service";
import { prisma } from "@/server/db/client";

async function access() {
  const auth = await getCurrentUserPermissions();
  return auth.user && auth.permissions.includes("ORDER_UPDATE")
    ? auth.user
    : null;
}
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!(await access()))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const order = await orderPriceSnapshot(prisma, (await ctx.params).id);
  if (!order)
    return NextResponse.json({ error: "Không tìm thấy đơn." }, { status: 404 });
  return NextResponse.json(
    {
      id: order.id,
      status: order.status,
      updatedAt: order.updatedAt,
      items: order.orderItem
        .filter((item) => item.kind === "PRODUCT")
        .map((item) => ({
          id: item.id,
          title: item.title,
          quantity: item.quantity,
          price: Number(item.unitPriceAgreed),
        })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await access();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    return NextResponse.json(
      await changeOrderPrices((await ctx.params).id, await req.json(), user.id),
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không thể sửa giá." },
      { status: 409 },
    );
  }
}
