import assert from "node:assert/strict";
import test from "node:test";
import type { DB } from "@/server/db/client";
import { customerOrderCounts, customerOrderSummaries } from "./customer-orders.repo";
import { getCustomerOrders } from "./customer-orders.service";
import { getAdminApiPolicy, isAdminAccessAllowed } from "@/server/auth/admin-api-policy";
import { customerOrdersAccess } from "@/domains/contacts/shared/contact-access";

test("sales history requires both customer and order visibility", () => {
  assert.equal(customerOrdersAccess({permissions: ["CUSTOMER_VIEW"]}), false);
  assert.equal(customerOrdersAccess({permissions: ["ORDER_VIEW"]}), false);
  assert.equal(customerOrdersAccess({permissions: ["CUSTOMER_VIEW", "ORDER_VIEW"]}), true);
  assert.equal(customerOrdersAccess({roles: ["ADMIN"], permissions: []}), true);
});

test("batch counts include only the selected customer IDs and keep real zeroes", async () => {
  let calls = 0;
  const db = {order: {groupBy: async (input: unknown) => {
    calls++;
    assert.deepEqual(input, {by: ["customerId"], where: {customerId: {in: ["customer-a", "customer-b"]}}, _count: {_all: true}});
    return [{customerId: "customer-a", _count: {_all: 12}}];
  }}} as unknown as DB;
  assert.equal((await customerOrderCounts(db, ["customer-a", "customer-b"])).get("customer-a"), 12);
  assert.equal((await customerOrderCounts(db, [])).size, 0);
  assert.equal(calls, 1);
});

function fixture(exists = true) {
  const calls: Array<{where: unknown; skip?: number; take?: number; orderBy?: unknown}> = [];
  const db = {
    customer: {findUnique: async () => exists ? {id: "customer-a"} : null},
    order: {
      groupBy: async (input: {where: unknown}) => {calls.push(input); return [{status: "COMPLETED", _count: {_all: 9}, _sum: {subtotal: "12000000.50"}}, {status: "CANCELLED", _count: {_all: 2}, _sum: {subtotal: "500000"}}, {status: "DRAFT", _count: {_all: 1}, _sum: {subtotal: null}}];},
      findMany: async (input: {where: unknown}) => {calls.push(input); return [{id: "order-1", refNo: "OD-001", createdAt: new Date("2026-11-30T02:00:00Z"), status: "COMPLETED", subtotal: "12500000.50", shippingAmount: "40000", internalNotes: "PRIVATE", _count: {orderItem: 7}, orderItem: [{id: "line-1", title: "Omega", quantity: 1, unitPriceAgreed: "12500000.50", subtotal: "12500000.50", product: {sku: "OME-001", costPrice: "SECRET"}}]}];},
    },
  } as unknown as DB;
  return {db, calls};
}

test("customer history is bounded, deterministic, scoped by customerId and allowlisted", async () => {
  const {db, calls} = fixture();
  const result = await getCustomerOrders("customer-a", 2, db);
  assert.equal(result?.total, 12);
  assert.equal(result?.totalValue, 12500000.5);
  assert.equal(result?.completed, 9);
  assert.equal(result?.cancelled, 2);
  assert.equal(result?.pageSize, 10);
  assert.equal(result?.items[0].total, 12500000.5, "do not add shipping again to canonical order total");
  assert.equal(result?.items[0].itemCount, 7, "truncated item preview must retain full line count");
  assert.deepEqual(result?.items[0].items[0], {id: "line-1", title: "Omega", sku: "OME-001", quantity: 1, unitPrice: 12500000.5, subtotal: 12500000.5});
  assert.ok(calls.every(call => JSON.stringify(call.where) === JSON.stringify({customerId: "customer-a"})));
  const list = calls.find(call => call.take !== undefined)!;
  assert.equal(list.take, 10); assert.equal(list.skip, 10);
  assert.deepEqual(list.orderBy, [{createdAt: "desc"}, {id: "desc"}]);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|SECRET|costPrice|shippingAmount/);
});

test("a missing customer is distinct from a customer without orders", async () => {
  assert.equal(await getCustomerOrders("missing", 1, fixture(false).db), null);
  const db = {customer: {findUnique: async () => ({id: "empty"})}, order: {groupBy: async () => [], findMany: async () => []}} as unknown as DB;
  assert.deepEqual(await getCustomerOrders("empty", 1, db), {page: 1, pageSize: 10, total: 0, totalValue: 0, completed: 0, cancelled: 0, items: []});
});

test("customer order API is guarded in middleware as well as its handler", () => {
  const url = "/api/admin/contacts/customers/customer-a/orders";
  const policy = getAdminApiPolicy(url, "GET");
  assert.equal(isAdminAccessAllowed(policy, new Set(["CUSTOMER_VIEW"])), false);
  assert.equal(isAdminAccessAllowed(policy, new Set(["ORDER_VIEW"])), false);
  assert.equal(isAdminAccessAllowed(policy, new Set(["CUSTOMER_VIEW", "ORDER_VIEW"])), true);
  assert.equal(getAdminApiPolicy(url, "POST"), null);
});

test("directory summaries batch totals across all statuses without shipping or unlinked customers", async () => {
  let calls = 0;
  const db = {order: {groupBy: async (args: unknown) => {
    calls++;
    assert.deepEqual(args, {by:["customerId"],where:{customerId:{in:["a","b"]}},_count:{_all:true},_sum:{subtotal:true}});
    return [{customerId:"a",_count:{_all:3},_sum:{subtotal:"12500000.50"}}];
  }}} as unknown as DB;
  assert.deepEqual((await customerOrderSummaries(db,["a","b"])).get("a"),{orderCount:3,totalOrderValue:12500000.5});
  assert.equal((await customerOrderSummaries(db,[])).size,0);
  assert.equal(calls,1);
});
