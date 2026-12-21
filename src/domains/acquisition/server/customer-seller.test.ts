import test from "node:test";
import assert from "node:assert/strict";
import type { DB } from "@/server/db/client";
import {
  resolveCustomerSeller,
  searchCustomerSellers,
} from "./customer-seller.service";
import { sellerPhone, readSellerSnapshot } from "../shared/customer-seller";
import { customerSellerAccess } from "./customer-seller-access";
const existing = {
  id: "customer",
  name: "Khách mẫu",
  phone: "0901234567",
  address: "12 Đường A",
  ward: "Phường B",
  district: null,
  city: "TP.HCM",
};
test("selected customer snapshots their identity without editing their canonical record", async () => {
  const db = {
    customer: { findUnique: async () => existing },
  } as unknown as DB;
  const result = await resolveCustomerSeller(db, { customerId: "customer" });
  assert.equal(result.customerId, "customer");
  assert.deepEqual(result.sellerSnapshot, {
    name: existing.name,
    phone: existing.phone,
    address: "12 Đường A, Phường B, TP.HCM",
  });
  existing.name = "Tên đã cập nhật";
  assert.equal(result.sellerSnapshot.name, "Khách mẫu");
  existing.name = "Khách mẫu";
});
test("new seller uses a normalized phone and a transaction lock before duplicate checks", async () => {
  const calls: string[] = [];
  const db = {
    $executeRaw: async () => {
      calls.push("lock");
    },
    $queryRaw: async () => {
      calls.push("check");
      return [];
    },
    customer: {
      create: async ({ data }: { data: object }) => {
        calls.push("create");
        return { ...data, id: "new" };
      },
    },
  } as unknown as DB;
  const result = await resolveCustomerSeller(db, {
    newCustomer: {
      name: "  Khách mới  ",
      phone: "+84 901 234 567",
      address: "  Địa chỉ  ",
    },
  });
  assert.deepEqual(calls, ["lock", "check", "create"]);
  assert.equal(result.sellerSnapshot.phone, "0901234567");
  assert.equal(result.sellerSnapshot.name, "Khách mới");
  assert.equal(result.sellerSnapshot.address, "Địa chỉ");
});
test("duplicate phone requires explicit selection and never silently merges customers", async () => {
  const db = {
    $executeRaw: async () => {},
    $queryRaw: async () => [{ id: "existing" }],
  } as unknown as DB;
  await assert.rejects(
    resolveCustomerSeller(db, {
      newCustomer: { name: "Khác", phone: "0901234567" },
    }),
    /Số điện thoại đã có hồ sơ/,
  );
});
test("seller selection must be unambiguous and have usable identity", async () => {
  const db = { customer: { findUnique: async () => null } } as unknown as DB;
  await assert.rejects(resolveCustomerSeller(db, {}), /Chọn khách hàng/);
  await assert.rejects(
    resolveCustomerSeller(db, {
      customerId: "c",
      newCustomer: { name: "A", phone: "0901234567" },
    }),
    /Chọn khách hàng/,
  );
  await assert.rejects(
    resolveCustomerSeller(db, { customerId: "gone" }),
    /Không tìm thấy/,
  );
  await assert.rejects(
    resolveCustomerSeller(
      {
        customer: { findUnique: async () => ({ ...existing, phone: null }) },
      } as unknown as DB,
      { customerId: "c" },
    ),
    /số điện thoại/,
  );
  assert.throws(() => sellerPhone("abc"), /không hợp lệ/);
  assert.equal(readSellerSnapshot({ unexpected: true }), null);
});
test("acquisition create rights alone never grant customer directory rights", () => {
  const user = (permissions: string[]) => ({ permissions });
  assert.equal(
    customerSellerAccess(user(["WATCH_ACQUISITION_CREATE"]), {
      customerId: "c",
    }),
    false,
  );
  assert.equal(
    customerSellerAccess(user(["CUSTOMER_VIEW"]), { customerId: "c" }),
    true,
  );
  assert.equal(
    customerSellerAccess(user(["CUSTOMER_VIEW"]), { newCustomer: {} }),
    false,
  );
  assert.equal(
    customerSellerAccess(user(["CUSTOMER_VIEW", "CUSTOMER_CREATE"]), {
      newCustomer: {},
    }),
    true,
  );
  assert.equal(
    customerSellerAccess(
      { roles: ["ADMIN"], permissions: [] },
      { newCustomer: {} },
    ),
    true,
  );
  assert.equal(customerSellerAccess(user([]), {}), true);
});

test("phone search matches both local and +84 formats without exposing extra fields", async () => {
  const db = {
    $queryRaw: async (query: { values: unknown[] }) => {
      assert(query.values.includes("%0901234567%"));
      assert(query.values.includes("%84901234567%"));
      return [];
    },
  } as unknown as DB;
  await searchCustomerSellers("+84 901 234 567", db);
  await searchCustomerSellers("0901234567", db);
});
