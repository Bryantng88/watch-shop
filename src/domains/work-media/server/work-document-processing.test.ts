import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { prepareWorkDocument } from "./work-document-processing";
import { WORK_DOCUMENT_TYPES } from "../shared/work-documents";
import { mediaPathPolicy } from "@/domains/media/core/media-path.policy";
import { isWorkMediaKey } from "@/domains/media/core/work-media-privacy";
const fixture = createRequire(import.meta.url)(
  "../../../../scripts/lib/work-document-fixtures.cjs",
);
test("accepted Office/PDF keep their original bytes and use the existing private work prefix", () => {
  for (const format of ["docx", "xlsx", "pdf"] as const) {
    const bytes = fixture[format]();
    const prepared = prepareWorkDocument(
      bytes,
      WORK_DOCUMENT_TYPES[format],
      `test.${format}`,
    );
    assert.deepEqual(prepared.bytes, bytes);
    assert.equal(prepared.mimeType, WORK_DOCUMENT_TYPES[format]);
    const key = mediaPathPolicy.workDocumentOriginal(
      "11111111-1111-4111-8111-111111111111",
      format,
    );
    assert.equal(isWorkMediaKey(key), true);
    assert.match(key, /^media\/work\/objects\/[^/]+\/original\/document\./);
  }
});
test("reject mismatched, oversized, traversing, macro and decompression-heavy containers", () => {
  assert.throws(() =>
    prepareWorkDocument(Buffer.from("bad"), "application/pdf", "test.pdf"),
  );
  assert.throws(() =>
    prepareWorkDocument(fixture.docx(), "application/pdf", "test.docx"),
  );
  assert.throws(() =>
    prepareWorkDocument(Buffer.alloc(10 * 1024 * 1024 + 1), "", "test.pdf"),
  );
  assert.throws(() => prepareWorkDocument(fixture.docx(), "", "test.doc"));
  assert.throws(() => prepareWorkDocument(fixture.xlsx(), "", "test.docx"));
  for (const files of [
    { "../word/document.xml": "bad" },
    { "word/vbaProject.bin": "macro" },
    { "word/document.xml": "x".repeat(9 * 1024 * 1024) },
  ])
    assert.throws(() =>
      prepareWorkDocument(fixture.zip(files), "", "test.docx"),
    );
});
