import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import { customerOrderSummaries } from "@/domains/order/server/customer/customer-orders.repo";
import { customerDetailRepo } from "./customer-detail.repo";
import type { CustomerDetailContact } from "../shared/contact-directory";

export async function getCustomerDetail(id: string, includeOrders: boolean, db: DB = prisma): Promise<CustomerDetailContact | null> {
  const read = async (tx: DB) => {
    const customer = await customerDetailRepo(tx, id);
    if (!customer) return null;
    const summary = includeOrders ? (await customerOrderSummaries(tx, [id])).get(id) ?? {orderCount: 0, totalOrderValue: 0} : {};
    return {...customer, ...summary, createdAt: customer.createdAt.toISOString(), updatedAt: customer.updatedAt.toISOString()};
  };
  return db === prisma ? prisma.$transaction(read, {isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead}) : read(db);
}
