import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import {
  requireVendorReconciliation,
  VendorPortalError,
} from "@/domains/service/server/vendor-portal/vendor-portal-access";
import {
  reconciliationQuery,
  type ReconciliationPage,
} from "../shared/vendor-reconciliation";
import {
  vendorReconciliationRepo,
  vendorReconciliationReceiptsRepo,
} from "./vendor-reconciliation.repo";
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
    if (query.documentId && !data.items.length)
      throw new VendorPortalError("Chứng từ không còn khả dụng.", 404);
    const detail = query.documentId
      ? await vendorReconciliationReceiptsRepo(
          tx,
          account.vendorId,
          data.items[0],
          query.paymentPage || 1,
        )
      : undefined;
    return {
      ...data,
      ...(detail
        ? {
            detail: {
              ...detail,
              payments: detail.payments.map((payment) => ({
                ...payment,
                amount: Number(payment.amount),
                paidAt: payment.paidAt
                  ? new Date(payment.paidAt).toISOString()
                  : null,
                createdAt: new Date(payment.createdAt).toISOString(),
              })),
            },
          }
        : {}),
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
