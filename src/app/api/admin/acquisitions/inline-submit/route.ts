import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { customerSellerInput } from "@/domains/acquisition/shared/customer-seller";
import { customerSellerAccess } from "@/domains/acquisition/server/customer-seller-access";

import { requireAnyPermissionApi } from "@/server/auth/requirePermissionApi";
import { PERMISSIONS } from "@/constants/permissions";
import { createAcquisitionWithItemApplication } from "@/domains/acquisition/application";
const WatchLineSchema = z.object({
    id: z.string(),
    audienceSegment: z.enum(["MEN", "WOMEN"]).optional(),
    quickInput: z.string(),
    aiHint: z.string(),
    cost: z.union([z.number(), z.literal("")]),
    salePrice: z.union([z.number().nonnegative(), z.literal("")]).optional(),
    imageKey: z.string().nullable(),
    imageUrl: z.string().nullable(),
    tradeInSource: z.enum(["EXTERNAL", "CUSTOMER_PURCHASE"]).default("EXTERNAL"),
    sourceOrderItemId: z.string().nullable().optional(),
});

const BodySchema = z.object({
    audienceSegment: z.enum(["MEN", "WOMEN"]).default("MEN"),
    vendorId: z.string().optional(),
    customerId: z.string().trim().min(1).max(100).optional(),
    newCustomer: customerSellerInput.optional(),
    sourceOrderId: z.string().nullish(),
    currency: z.string(),
    type: z.enum(["PURCHASE", "BUY_BACK", "TRADE_IN"]),
    createdAt: z.string(),
    notes: z.string().nullish(),
    items: z.array(WatchLineSchema).min(1),
});

export async function POST(req: NextRequest) {
    const auth = await requireAnyPermissionApi([PERMISSIONS.WATCH_ACQUISITION_CREATE, PERMISSIONS.ACQUISITION_CREATE_ALL]);
    if (auth instanceof Response) return auth;

    try {
        const body = BodySchema.parse(await req.json());
        if (!customerSellerAccess(auth, body)) return NextResponse.json({error:"Không có quyền chọn hoặc tạo khách hàng."},{status:403});

        const result = await createAcquisitionWithItemApplication({
            vendorId: body.vendorId,
            customerId: body.customerId,
            newCustomer: body.newCustomer,
            sourceOrderId: body.sourceOrderId ?? null,
            audienceSegment: body.audienceSegment,
            currency: body.currency,
            type: body.type,
            createdAt: body.createdAt,
            notes: body.notes ?? null,
            quickVendorName: "",
            items: body.items.map((line, index) => {
                const quickTitle = String(line.quickInput ?? "").trim();
                const title = quickTitle || `Untitled watch ${index + 1}`;

                return {
                    id: `tmp-${line.id}`,
                    audienceSegment: line.audienceSegment ?? body.audienceSegment,
                    title,
                    productTitle: title,
                    unitCost: Number(line.cost === "" ? 0 : line.cost),
                    salePrice: line.salePrice === "" || line.salePrice == null
                        ? null
                        : Number(line.salePrice),
                    sourceOrderItemId: body.type === "TRADE_IN" && line.tradeInSource === "CUSTOMER_PURCHASE"
                        ? line.sourceOrderItemId ?? null
                        : null,
                    aiMeta: {
                        images:
                            line.imageKey || line.imageUrl
                                ? [{ key: line.imageKey, url: line.imageUrl }]
                                : [],
                        aiHint: String(line.aiHint ?? "").trim() || null,
                    },
                };
            }),
        }, {
            actorUserId: auth.id ?? null,
            deferConsumers: (work) => after(work),
        });

        return NextResponse.json({ success: true, ...result });
    } catch (e: unknown) {
        return NextResponse.json(
            { error: e instanceof Error ? e.message : "Inline submit failed" },
            { status: 400 }
        );
    }
}
