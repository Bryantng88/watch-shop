import {after} from "next/server";
import { NextRequest, NextResponse } from "next/server";
import { postOneOrder } from "@/domains/order/server";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    try {
        const orderId = (await ctx.params).id;
        await req.json().catch(() => ({}));


        const result = await postOneOrder(orderId,{deferConsumers:work=>after(work)});



        return NextResponse.json(result);
    } catch (e: unknown) {
        return new NextResponse((e instanceof Error ? e.message : null) || "Post order failed", { status: 400 });
    }
}
