import assert from "node:assert/strict";
import test from "node:test";
import {
  getAdminApiPolicy,
  isAdminAccessAllowed,
} from "@/server/auth/admin-api-policy";

test("TI order linkage needs service and order visibility, and mutation needs both edit rights", () => {
  const url = "/api/admin/technical-issues/ti-a/order-follow-up";
  assert.equal(
    isAdminAccessAllowed(
      getAdminApiPolicy(url, "GET"),
      new Set(["SERVICE_VIEW"]),
    ),
    false,
  );
  assert.equal(
    isAdminAccessAllowed(
      getAdminApiPolicy(url, "GET"),
      new Set(["SERVICE_VIEW", "ORDER_VIEW"]),
    ),
    true,
  );
  assert.equal(
    isAdminAccessAllowed(
      getAdminApiPolicy(url, "POST"),
      new Set(["SERVICE_VIEW", "ORDER_VIEW", "SERVICE_UPDATE"]),
    ),
    false,
  );
  assert.equal(
    isAdminAccessAllowed(
      getAdminApiPolicy(url, "POST"),
      new Set(["SERVICE_VIEW", "ORDER_VIEW", "SERVICE_UPDATE", "ORDER_UPDATE"]),
    ),
    true,
  );
  assert.equal(getAdminApiPolicy(url, "DELETE"), null);
  assert.equal(
    isAdminAccessAllowed(
      getAdminApiPolicy("/api/admin/orders/order-a/technical-issues", "GET"),
      new Set(["ORDER_VIEW"]),
    ),
    false,
  );
});
