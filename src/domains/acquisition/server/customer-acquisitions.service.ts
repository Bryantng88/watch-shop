import type { CustomerAcquisitionPage } from "../shared/customer-seller";
import type { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import { resolveAcquisitionListScope } from "./acquisition-access.service";
import { PERMISSIONS as P } from "@/constants/permissions";
export async function getCustomerAcquisitions(
  id: string,
  page: number,
  permissions: string[],
  db: DB = prisma,
): Promise<CustomerAcquisitionPage> {
  if (db === prisma)
    return prisma.$transaction(
      (tx) => getCustomerAcquisitions(id, page, permissions, tx),
      { isolationLevel: "RepeatableRead" },
    );
  const scope = resolveAcquisitionListScope(permissions);
  if (scope === "NONE") throw Error("Không có quyền xem phiếu nhập.");
  const watch: Prisma.AcquisitionWhereInput = {
    acquisitionItem: {
      some: { productType: "WATCH" },
      every: { productType: "WATCH" },
    },
  };
  const accessory: Prisma.AcquisitionWhereInput = {
    acquisitionItem: {
      some: { productType: { in: ["WATCH_STRAP", "WATCH_CLASP"] } },
      every: { productType: { in: ["WATCH_STRAP", "WATCH_CLASP"] } },
    },
  };
  const where: Prisma.AcquisitionWhereInput = {
    customerId: id,
    ...(scope === "WATCH_ONLY"
      ? watch
      : scope === "ACCESSORY_ONLY"
        ? accessory
        : scope === "WATCH_AND_ACCESSORY_ONLY"
          ? { OR: [watch, accessory] }
          : {}),
  };
  const financial =
    permissions.includes(P.PRODUCT_COST_VIEW) &&
    (permissions.includes(P.ACQUISITION_PAYMENT_VIEW) ||
      permissions.includes(P.PAYMENT_VIEW_ALL));
  const [rows, total] = await Promise.all([
    db.acquisition.findMany({
      where,
      select: {
        id: true,
        refNo: true,
        type: true,
        accquisitionStt: true,
        acquiredAt: true,
        currency: true,
        ...(financial ? { totalAmount: true } : {}),
        acquisitionItem: {
          select: { productTitle: true },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 3,
        },
      },
      orderBy: [{ acquiredAt: "desc" }, { id: "desc" }],
      take: 20,
      skip: (page - 1) * 20,
    }),
    db.acquisition.count({ where }),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      refNo: row.refNo,
      type: row.type,
      status: row.accquisitionStt,
      acquiredAt: row.acquiredAt.toISOString(),
      currency: row.currency || "VND",
      totalAmount:
        financial && row.totalAmount != null ? Number(row.totalAmount) : null,
      titles: row.acquisitionItem
        .map((item) => item.productTitle)
        .filter((title): title is string => Boolean(title)),
    })),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / 20)),
  };
}
