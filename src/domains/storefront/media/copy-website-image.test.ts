import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { copyWebsiteImage, MAX_WEBSITE_COPY_BYTES } from "./copy-website-image";
import { editorialKey } from "../content/contract";

function storageFixture(sourceKey: string, source: Buffer) {
  const files = new Map<string, Buffer>([[sourceKey, Buffer.from(source)]]);
  const writes: string[] = [];
  return {
    files,
    writes,
    storage: {
      stat: async (key: string) =>
        files.has(key)
          ? {
              key,
              sizeBytes: files.get(key)!.length,
              etag: null,
              contentType: null,
            }
          : null,
      read: async (key: string) => {
        const bytes = files.get(key);
        if (!bytes) throw new Error("missing");
        return {
          key,
          bytes: Buffer.from(bytes),
          sizeBytes: bytes.length,
          etag: null,
          contentType: null,
        };
      },
      write: async (input: {
        key: string;
        bytes: Uint8Array;
        contentType?: string;
      }) => {
        writes.push(input.key);
        files.set(input.key, Buffer.from(input.bytes));
        return {
          key: input.key,
          sizeBytes: input.bytes.length,
          etag: null,
          contentType: input.contentType || null,
        };
      },
    },
  };
}
for (const format of ["jpeg", "png", "webp"] as const)
  test(`copies exact ${format} bytes/resolution, retains source and reuses identical content`, async () => {
    const source = await sharp({
      create: {
        width: 1800,
        height: 1200,
        channels: 4,
        background: {
          r: 30,
          g: 80,
          b: 120,
          alpha: format === "jpeg" ? 1 : 0.5,
        },
      },
    })
      .toFormat(format)
      .toBuffer();
    const key = "media/men/edit/Ảnh đồng hồ #1." + format,
      f = storageFixture(key, source);
    const first = await copyWebsiteImage(key, f.storage);
    assert.ok(first.key.startsWith("storefront/editorial/"));
    assert.ok(editorialKey.safeParse(first.key).success);
    assert.equal(first.width, 1800);
    assert.equal(first.height, 1200);
    assert.equal(first.qualityNotice, null);
    assert.deepEqual(f.files.get(key), source);
    assert.deepEqual(f.files.get(first.key), source);
    assert.equal(first.sizeBytes, source.length);
    const second = await copyWebsiteImage(key, f.storage);
    assert.equal(second.key, first.key);
    assert.equal(second.alreadyCopied, true);
    assert.equal(f.writes.length, 1);
    assert.deepEqual([...f.files.keys()].sort(), [key, first.key].sort());
  });
test("does not upscale small images and reports their original resolution", async () => {
  const source = await sharp({
      create: { width: 200, height: 300, channels: 3, background: "red" },
    })
      .png()
      .toBuffer(),
    f = storageFixture("source", source);
  const result = await copyWebsiteImage("source", f.storage);
  assert.equal(result.width, 200);
  assert.equal(result.height, 300);
  assert.ok(result.qualityNotice);
  assert.deepEqual(f.files.get(result.key), source);
});
test("failed destination writes or verification never modify or delete the source", async () => {
  const bytes = await sharp({
      create: { width: 20, height: 20, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer(),
    f = storageFixture("source", bytes);
  await assert.rejects(
    copyWebsiteImage("source", {
      ...f.storage,
      write: async () => {
        throw new Error("storage failed");
      },
    }),
    /storage failed/,
  );
  assert.deepEqual(f.files.get("source"), bytes);
  assert.equal(f.files.size, 1);
  await assert.rejects(
    copyWebsiteImage("source", {
      ...f.storage,
      write: async (input) => {
        const result = await f.storage.write(input);
        f.files.set(input.key, Buffer.from("corrupt"));
        return result;
      },
    }),
    /xác minh/,
  );
  assert.deepEqual(f.files.get("source"), bytes);
});
test("rejects oversized or invalid media before any destination write", async () => {
  const f = storageFixture("source", Buffer.from("not an image"));
  await assert.rejects(copyWebsiteImage("source", f.storage));
  assert.equal(f.writes.length, 0);
  await assert.rejects(
    copyWebsiteImage("source", {
      ...f.storage,
      stat: async () => ({
        key: "source",
        sizeBytes: MAX_WEBSITE_COPY_BYTES + 1,
        etag: null,
        contentType: null,
      }),
    }),
    /20 MB/,
  );
  assert.equal(f.writes.length, 0);
});
test("only managed copied JPEG/PNG paths are added to the editorial contract", () => {
  assert.equal(
    editorialKey.safeParse("storefront/editorial/" + "a".repeat(64) + ".jpg")
      .success,
    true,
  );
  for (const key of [
    "storefront/editorial/arbitrary.jpg",
    "storefront/editorial/" + "a".repeat(64) + ".svg",
    "media/men/edit/a.jpg",
    "storefront/about/" + "a".repeat(64) + ".jpg",
    "storefront/editorial/../private.jpg",
  ])
    assert.equal(editorialKey.safeParse(key).success, false);
  assert.equal(
    editorialKey.safeParse("storefront/editorial/old-upload.webp").success,
    true,
  );
});
