import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import type {
  DirectoryView,
  VendorReadScope,
  VendorTransactionPage,
  VendorDetailContact,
} from "../shared/contact-directory";
import { vendorTransactionsRepo } from "./vendor-transactions.repo";
import {
  vendorTransactionQuery,
  type VendorTransactionQuery,
} from "../shared/vendor-transactions";

export async function getVendorDetail(
  id: string,
  financial = false,
  notes = false,
  db: DB = prisma,
): Promise<VendorDetailContact | null> {
  const row = await db.vendor.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      address: true,
      role: true,
      businessRoles: true,
      isActive: true,
      isAuthorized: true,
      createdAt: true,
      updatedAt: true,
      ...(financial ? { bankName: true, bankAcc: true } : {}),
      ...(notes ? { note: true } : {}),
    },
  });
  return row
    ? {
        ...row,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }
    : null;
}
export async function getVendorTransactions(
  id: string,
  page: number,
  view: DirectoryView,
  scope: VendorReadScope,
  db: DB = prisma,
  rawQuery: Partial<VendorTransactionQuery> = {},
): Promise<VendorTransactionPage | null> {
  const query = vendorTransactionQuery.parse(rawQuery),
    pageSize = query.mode === "detail" ? 25 : 10;
  const read = async (tx: DB) => {
    if (!(await tx.vendor.findUnique({ where: { id }, select: { id: true } })))
      return null;
    const result = await vendorTransactionsRepo(
      tx,
      id,
      page,
      pageSize,
      view,
      scope,
      query,
    );
    return {
      page,
      pageSize,
      total: result.total,
      totalsByCurrency: result.totalsByCurrency,
      transactionCounts: result.transactionCounts,
      directionSummaries: result.directionSummaries,
      allowedSources: [
        ...(scope.acquisitions !== "none"
          ? ["ACQUISITION" as const, "CONSIGNMENT" as const]
          : []),
        ...(scope.services
          ? ["TECHNICAL_ISSUE" as const, "SERVICE" as const]
          : []),
      ],
      items: result.items.map((row) => ({
        id: row.id,
        kind: row.kind,
        refNo: row.refNo,
        createdAt: row.createdAt,
        status: row.status,
        total: row.total,
        currency: row.currency,
        settled: row.settled,
        cancelled: row.cancelled,
        direction: row.direction,
        title: row.title,
        paidAmount: row.paidAmount,
        remainingAmount: row.remainingAmount,
        paymentCount: row.paymentCount,
        lastPaymentAt: row.lastPaymentAt,
        href:
          row.kind === "CONSIGNMENT"
            ? `/admin/consignments?id=${encodeURIComponent(row.targetId)}`
            : row.kind === "ACQUISITION"
              ? `/admin/acquisitions?focus=${encodeURIComponent(row.targetId)}`
              : `/admin/services/${encodeURIComponent(row.targetId)}/technical`,
      })),
    };
  };
  return db === prisma
    ? prisma.$transaction(read, {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      })
    : read(db);
}

