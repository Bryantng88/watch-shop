import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";

import { PERMISSIONS } from "@/constants/permissions";
import { prisma } from "@/server/db/client";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { rebuildWatchListProjectionRows } from "@/domains/projection/server/watch-list";
import { findStorefrontEligibleProductIds } from "@/domains/storefront/server/public-catalog.repo";
import { invalidatePublicCatalogFacets } from "@/domains/storefront/server/public-catalog-facet-cache";
import { assertStorefrontProfileComplete } from "@/domains/watch/application/assert-storefront-profile-complete";
import { getStorefrontPublicationStatus } from "@/domains/watch/server/storefront-publication-status.repo";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;
  try {
    const { id } = await params;
    const status = await getStorefrontPublicationStatus(prisma, id);
    if (!status) return NextResponse.json({ error: "Không tìm thấy Watch." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ data: status }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Chưa kiểm tra được trạng thái hiển thị storefront." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

async function updateProductAndProjection(
  productId: string,
  data: Prisma.ProductUpdateInput,
  options: { requireEligible?: boolean } = {},
) {
  const result = await prisma.$transaction(async (tx) => {
    if (options.requireEligible) await assertStorefrontProfileComplete(tx, productId);
    const product = await tx.product.update({
      where: { id: productId },
      data,
      select: { publishedAt: true, priceVisibility: true, slug: true },
    });
    if (options.requireEligible) {
      const eligibleIds = await findStorefrontEligibleProductIds(tx, [productId]);
      if (!eligibleIds.includes(productId)) {
        throw new Error("Watch chưa đạt đầy đủ điều kiện hiển thị storefront.");
      }
    }
    await rebuildWatchListProjectionRows(tx, { productIds: [productId], limit: 1 });
    return product;
  }, { timeout: 15_000 });
  invalidatePublicCatalogFacets();
  return result;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionApi(PERMISSIONS.PRODUCT_UPDATE);
  if (auth instanceof Response) return auth;

  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const published = body?.published !== false;

    if (body?.visibilityOnly === true && typeof body?.showPrice === "boolean") {
      const product = await updateProductAndProjection(id, {
        priceVisibility: body.showPrice ? "SHOW" : "HIDE",
      });
      return NextResponse.json({ ok: true, data: product });
    }

    if (!published) {
      const product = await updateProductAndProjection(id, {
        publishedAt: null,
        ...(typeof body?.showPrice === "boolean"
          ? { priceVisibility: body.showPrice ? "SHOW" : "HIDE" }
          : {}),
      });
      return NextResponse.json({ ok: true, data: product });
    }

    const watch = await prisma.watch.findUnique({
      where: { productId: id },
      select: {
        audienceSegment: true,
        watchSpecV2: true,
        watchPrice: { select: { salePrice: true } },
        product: {
          select: {
            title: true,
            slug: true,
            status: true,
            storefrontImageKey: true,
            priceVisibility: true,
            productImage: {
              where: { role: { in: ["COVER", "GALLERY"] }, isForStorefront: true },
              select: { role: true },
            },
          },
        },
      },
    });

    if (!watch) throw new Error("Không tìm thấy Watch.");
    if (!watch.product.title.trim()) throw new Error("Cần có title trước khi đưa lên storefront.");
    if (!watch.product.slug?.trim()) throw new Error("Cần có đường dẫn storefront trước khi đăng.");
    const hasCover = Boolean(watch.product.storefrontImageKey)
      || watch.product.productImage.some((image) => image.role === "COVER");
    const hasWomenGalleryFallback = watch.audienceSegment === "WOMEN"
      && watch.product.productImage.some((image) => image.role === "GALLERY");
    if (!hasCover && !hasWomenGalleryFallback) {
      throw new Error("Cần xác nhận Cover trước khi đưa lên storefront.");
    }

    const spec = watch.watchSpecV2;
    const hasSpec = spec && [
      spec.model,
      spec.referenceNumber,
      spec.caseShape,
      spec.caseSizeMM,
      spec.dialColor,
      spec.primaryCaseMaterial,
      spec.calibre,
    ].some((value) => value != null && String(value).trim() !== "");
    if (!hasSpec) throw new Error("Cần có ít nhất một thông tin spec trước khi đăng.");
    if (!["AVAILABLE", "IN_SERVICE", "HOLD", "SOLD"].includes(watch.product.status)) {
      throw new Error("Trạng thái sản phẩm chưa đủ điều kiện hiển thị storefront.");
    }
    const showPrice = typeof body?.showPrice === "boolean" ? body.showPrice : watch.product.priceVisibility !== "HIDE";
    if (showPrice && Number(watch.watchPrice?.salePrice ?? 0) <= 0) {
      throw new Error("Cần có giá bán hợp lệ hoặc chọn không hiển thị giá trước khi đưa lên storefront.");
    }

    const product = await updateProductAndProjection(id, {
      publishedAt: new Date(),
      ...(typeof body?.showPrice === "boolean" ? { priceVisibility: body.showPrice ? "SHOW" : "HIDE" } : {}),
    }, { requireEligible: true });

    return NextResponse.json({ ok: true, data: product });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không thể đưa Watch lên storefront." },
      { status: 400 },
    );
  }
}
