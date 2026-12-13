import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import { requireVendorReconciliation } from "@/domains/service/server/vendor-portal/vendor-portal-access";
import {
  reconciliationQuery,
  type ReconciliationPage,
} from "../shared/vendor-reconciliation";
import { vendorReconciliationRepo } from "./vendor-reconciliation.repo";
export async function getVendorReconciliation(
  userId: string,
  params: URLSearchParams,
  db: DB = prisma,
): Promise<ReconciliationPage> {
  const query = reconciliationQuery.parse(Object.fromEntries(params));
  const read = async (tx: DB) => {
    // Actor/vendor scope is derived from the live account, never browser parameters.
    const account = await requireVendorReconciliation(tx, userId);
    const vendor = await tx.vendor.findUniqueOrThrow({
      where: { id: account.vendorId },
      select: { reconciliationCustomerId: true },
    });
    const data = await vendorReconciliationRepo(
      tx,
      account.vendorId,
      vendor.reconciliationCustomerId,
      query,
    );
    return {
      ...data,
      items: data.items.map((row) => ({
        ...row,
        watches: row.watches.map((watch) => ({
          ...watch,
          imageUrl: `/api/vendor/reconciliation/${encodeURIComponent(row.kind)}/${encodeURIComponent(row.id)}/items/${encodeURIComponent(watch.id)}/image`,
        })),
      })),
      vendorName: account.vendor.name,
      customerLinked: !!vendor.reconciliationCustomerId,
      query,
      asOf: new Date().toISOString(),
    };
  };
  return db === prisma
    ? prisma.$transaction(read, {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      })
    : read(db);
}
