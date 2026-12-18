import { NextResponse } from "next/server";
import { prisma } from "@/server/db/client";
import {
  authorizePaymentOwner,
  canAccessPaymentBusiness,
  getPaymentSummaryTx,
  listPaymentsTx,
} from "@/domains/payment/server";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ type: string; id: string }> },
) {
  const { type, id } = await ctx.params;
  if (type !== "ORDER" && type !== "ACQUISITION")
    return NextResponse.json(
      { error: "Không hỗ trợ loại phiếu." },
      { status: 404 },
    );
  const access = await authorizePaymentOwner(type, "VIEW");
  if (!access.ok)
    return NextResponse.json({ error: "Forbidden" }, { status: access.status });
  try {
    const data = await prisma.$transaction(
      async (tx) => {
        const summary = await getPaymentSummaryTx(tx, type, id);
        const items = await listPaymentsTx(tx, type, id);
        const source =
          type === "ORDER"
            ? await tx.order.findUniqueOrThrow({
                where: { id },
                select: { status: true },
              })
            : await tx.acquisition.findUniqueOrThrow({
                where: { id },
                select: { accquisitionStt: true, currency: true },
              });
        const status =
          "status" in source ? source.status : source.accquisitionStt;
        return {
          summary,
          items,
          currency: "currency" in source ? source.currency || "VND" : "VND",
          canPay: ![
            "DRAFT",
            "CANCELLED",
            "CANCELED",
            "RETURNED",
            "RETURNING",
          ].includes(status),
          canComplete: canAccessPaymentBusiness(
            access.permissions,
            "UPDATE",
            type,
          ),
          canCreate: canAccessPaymentBusiness(
            access.permissions,
            "CREATE",
            type,
          ),
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Không tải được thanh toán của phiếu." },
      { status: 404 },
    );
  }
}
