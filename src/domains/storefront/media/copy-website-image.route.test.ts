import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function routeFixture(allowed: boolean) {
  let copies = 0;
  const permissions: string[] = [];
  const moduleObject = { exports: {} as Record<string, unknown> };
  const file = new URL(
    "../../../app/api/admin/watches/[id]/website-image/route.ts",
    import.meta.url,
  );
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports: moduleObject.exports,
    module: moduleObject,
    Response,
    console: { error() {} },
    require: (name: string) => {
      if (name === "next/server") return { NextResponse: Response };
      if (name.endsWith("permissions"))
        return { PERMISSIONS: { PRODUCT_UPDATE: "PRODUCT_UPDATE" } };
      if (name.includes("requirePermissionApi"))
        return {
          requirePermissionApi: async (permission: string) => {
            permissions.push(permission);
            return allowed
              ? { id: "staff" }
              : new Response("Forbidden", { status: 403 });
          },
        };
      if (name.includes("copy-watch-image.service"))
        return {
          copyWatchImageToWebsite: async () => {
            copies++;
            return {
              key: "storefront/editorial/copy.jpg",
              width: 2400,
              height: 1600,
            };
          },
        };
      if (name.endsWith("website-media"))
        return { websiteImageUrl: (key: string) => "/image?key=" + key };
      throw new Error("Unexpected dependency " + name);
    },
  });
  return {
    run: moduleObject.exports.POST as (
      request: Request,
      context: { params: Promise<{ id: string }> },
    ) => Promise<Response>,
    copies: () => copies,
    permissions,
  };
}
test("copy endpoint requires existing website/product update permission before copying", async () => {
  const f = routeFixture(false),
    result = await f.run(
      new Request("http://fixture.test", {
        method: "POST",
        body: JSON.stringify({ storageKey: "source" }),
      }),
      { params: Promise.resolve({ id: "watch" }) },
    );
  assert.equal(result.status, 403);
  assert.equal(f.copies(), 0);
  assert.deepEqual(f.permissions, ["PRODUCT_UPDATE"]);
});
test("valid copy returns website-only result; invalid payload never invokes the copy", async () => {
  const f = routeFixture(true),
    result = await f.run(
      new Request("http://fixture.test", {
        method: "POST",
        body: JSON.stringify({ storageKey: "source" }),
      }),
      { params: Promise.resolve({ id: "watch" }) },
    );
  assert.equal(result.status, 200);
  assert.equal(f.copies(), 1);
  assert.equal((await result.json()).item.width, 2400);
  const invalid = routeFixture(true),
    bad = await invalid.run(
      new Request("http://fixture.test", {
        method: "POST",
        body: JSON.stringify({ storageKey: 123 }),
      }),
      { params: Promise.resolve({ id: "watch" }) },
    );
  assert.equal(bad.status, 400);
  assert.equal(invalid.copies(), 0);
});
