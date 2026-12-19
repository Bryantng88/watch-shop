import { after, NextResponse } from "next/server";
import {
    completePaymentApplication,
    createPaymentApplication,
    listOrderPaymentsApplication,
} from "@/domains/payment/application";
import { authorizePaymentAccess, authorizePaymentOwner } from "@/domains/payment/server";

export async function GET(
    _req: Request,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    const access = await authorizePaymentOwner("ORDER", "VIEW");
    if (!access.ok) return NextResponse.json({ error: "Forbidden" }, { status: access.status });
    const items = await listOrderPaymentsApplication(id);
    return NextResponse.json({ items });
}

export async function POST(
    req: Request,
    ctx: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await ctx.params;
        const body = await req.json().catch(() => ({}));

        if (body?.paymentId || body?.action === "complete") {
            const access = await authorizePaymentAccess(body.paymentId, "UPDATE");
            if (!access.ok) return NextResponse.json({ error: "Forbidden" }, { status: access.status });
            const result = await completePaymentApplication({
                paymentId: body.paymentId,
                reference: body.reference ?? null,
                note: body.note ?? null,
                paidAt: body.paidAt ?? null,
            });
            return NextResponse.json({ ok: true, result });
        }

        const access = await authorizePaymentOwner("ORDER", "CREATE");
        if (!access.ok) return NextResponse.json({ error: "Forbidden" }, { status: access.status });

        if (body.markPaidNow) {
            const update = await authorizePaymentOwner("ORDER", "UPDATE");
            if (!update.ok) return NextResponse.json({ error: "Forbidden" }, { status: update.status });
        }
        const result = await createPaymentApplication({
            ownerType: "ORDER",
            ownerId: id,
            actorUserId: access.user.id,
            deferConsumers: work => after(work),
            amount: body.amount == null ? null : Number(body.amount),
            method: body.method ?? null,
            purpose: body.purpose ?? null,
            note: body.note ?? null,
            markPaidNow: Boolean(body.markPaidNow),
        });

        return NextResponse.json({ ok: true, result });
    } catch (error: any) {
        return NextResponse.json(
            { ok: false, error: error?.message || "Không thể xử lý payment." },
            { status: 400 },
        );
    }
}
