import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture(owned: boolean) {
  const calls: string[] = [];
  const readOnly = (name: string, result: unknown) =>
    new Proxy(
      {},
      {
        get: (_, method) => {
          if (!["findUnique", "findFirst"].includes(String(method)))
            throw new Error("Forbidden database mutation: " + String(method));
          return async () => {
            calls.push(name + "." + String(method));
            return result;
          };
        },
      },
    );
  const db = {
    watch: readOnly("watch", { id: "w1", audienceSegment: "MEN" }),
    productImage: readOnly("productImage", owned ? { id: "img" } : null),
    mediaBinding: readOnly("mediaBinding", null),
    mediaAsset: readOnly("mediaAsset", null),
  };
  const moduleObject = { exports: {} as Record<string, unknown> };
  const code = ts.transpileModule(
    readFileSync(
      new URL("./copy-watch-image.service.ts", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    },
  ).outputText;
  vm.runInNewContext(code, {
    exports: moduleObject.exports,
    module: moduleObject,
    require: (name: string) => {
      if (name.includes("db/client")) return { prisma: db };
      if (name.endsWith("/storage")) return { mediaStorage: {} };
      if (name.includes("work-media-privacy"))
        return {
          isWorkMediaKey: (key: string) => key.startsWith("media/work/"),
        };
      if (name.includes("product-image-storage"))
        return {
          getProfileRoot: (_profile: string, segment?: string) =>
            segment ? "media/men/edit" : "products/edit/active",
        };
      if (name === "./copy-website-image")
        return {
          copyWebsiteImage: async (key: string) => {
            calls.push("copy:" + key);
            return { key: "storefront/editorial/copied.jpg" };
          },
        };
      throw new Error("Unexpected dependency: " + name);
    },
  });
  return {
    calls,
    run: moduleObject.exports.copyWatchImageToWebsite as (
      id: string,
      key: string,
    ) => Promise<unknown>,
  };
}
test("owned gallery and readable unsaved inbox images use only source reads plus the isolated copy", async () => {
  const owned = fixture(true);
  await owned.run("p1", "media/objects/original.jpg");
  assert.deepEqual(owned.calls, [
    "watch.findUnique",
    "productImage.findFirst",
    "mediaBinding.findFirst",
    "mediaAsset.findFirst",
    "copy:media/objects/original.jpg",
  ]);
  const inbox = fixture(false);
  await inbox.run("p1", "media/men/edit/Ảnh đã chỉnh.png");
  assert.equal(inbox.calls.at(-1), "copy:media/men/edit/Ảnh đã chỉnh.png");
});
test("private, traversal and unrelated object keys are rejected without copying", async () => {
  for (const key of [
    "media/work/private.jpg",
    "media/men/edit/../private.jpg",
    "media/objects/other-watch.jpg",
    "storefront/editorial/source.webp",
    "/media/men/edit/a.jpg",
  ]) {
    const f = fixture(false);
    await assert.rejects(f.run("p1", key));
    assert.equal(
      f.calls.some((call) => call.startsWith("copy:")),
      false,
    );
  }
});
