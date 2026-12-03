import { inflateRawSync } from "node:zlib";
import {
  WORK_DOCUMENT_MAX_BYTES,
  WORK_DOCUMENT_TYPES,
  workDocumentFormat,
} from "../shared/work-documents";
import { WorkMediaError } from "../shared/work-media-error";
/** Validate the bounded Office container without extracting it to disk or executing its contents. */
export function prepareWorkDocument(
  bytes: Uint8Array,
  mimeType: string,
  name: string,
) {
  const format = workDocumentFormat(name);
  if (!format || !bytes.length || bytes.length > WORK_DOCUMENT_MAX_BYTES)
    throw new WorkMediaError("Chọn DOCX, XLSX hoặc PDF tối đa 10 MB.");
  const expected = WORK_DOCUMENT_TYPES[format];
  if (
    mimeType &&
    mimeType !== expected &&
    mimeType !== "application/octet-stream" &&
    mimeType !== "application/zip"
  )
    throw new WorkMediaError("Loại file không khớp với tên tài liệu.");
  const input = Buffer.from(bytes);
  if (format === "pdf") {
    if (input.subarray(0, 5).toString("ascii") !== "%PDF-")
      throw new WorkMediaError("File PDF không hợp lệ.");
    return { bytes: input, format, mimeType: expected };
  }
  const invalid = () =>
    new WorkMediaError(
      "File Office không hợp lệ, có mật khẩu hoặc quá lớn để xem. Hãy xuất lại thành DOCX/XLSX hoặc PDF.",
    );
  try {
    if (input.readUInt32LE(0) !== 0x04034b50) throw invalid();
    let end = -1;
    for (let i = input.length - 22; i >= Math.max(0, input.length - 65557); i--)
      if (
        input.readUInt32LE(i) === 0x06054b50 &&
        i + 22 + input.readUInt16LE(i + 20) === input.length
      ) {
        end = i;
        break;
      }
    if (end < 0 || input.readUInt16LE(end + 4) || input.readUInt16LE(end + 6))
      throw invalid();
    const count = input.readUInt16LE(end + 10),
      centralSize = input.readUInt32LE(end + 12),
      start = input.readUInt32LE(end + 16);
    if (
      !count ||
      count > 4096 ||
      input.readUInt16LE(end + 8) !== count ||
      start + centralSize !== end
    )
      throw invalid();
    const entries = new Map<string, Buffer>();
    let offset = start,
      total = 0;
    for (let i = 0; i < count; i++) {
      if (offset + 46 > end || input.readUInt32LE(offset) !== 0x02014b50)
        throw invalid();
      const flags = input.readUInt16LE(offset + 8),
        method = input.readUInt16LE(offset + 10),
        compressed = input.readUInt32LE(offset + 20),
        size = input.readUInt32LE(offset + 24),
        nameSize = input.readUInt16LE(offset + 28),
        extra = input.readUInt16LE(offset + 30),
        comment = input.readUInt16LE(offset + 32),
        local = input.readUInt32LE(offset + 42);
      if (offset + 46 + nameSize + extra + comment > end) throw invalid();
      const path = input
        .subarray(offset + 46, offset + 46 + nameSize)
        .toString("utf8");
      if (
        flags & 1 ||
        ![0, 8].includes(method) ||
        path.startsWith("/") ||
        path.includes("\\") ||
        path.includes("\0") ||
        path.split("/").includes("..") ||
        entries.has(path) ||
        /vbaProject\.bin$/i.test(path)
      )
        throw invalid();
      total += size;
      if (
        size > 16 * 1024 * 1024 ||
        total > 64 * 1024 * 1024 ||
        local + 30 > start ||
        input.readUInt32LE(local) !== 0x04034b50 ||
        input.readUInt16LE(local + 8) !== method
      )
        throw invalid();
      const localNameSize = input.readUInt16LE(local + 26),
        localExtra = input.readUInt16LE(local + 28),
        data = local + 30 + localNameSize + localExtra;
      if (
        data + compressed > start ||
        input
          .subarray(local + 30, local + 30 + localNameSize)
          .toString("utf8") !== path
      )
        throw invalid();
      // Inspect XML with a hard decompression bound. Embedded images remain original bytes.
      const source = input.subarray(data, data + compressed);
      const inflated =
        method === 0
          ? Buffer.from(source)
          : inflateRawSync(source, { maxOutputLength: 16 * 1024 * 1024 });
      if (inflated.length !== size) throw invalid();
      let xml: Buffer = Buffer.alloc(0);
      if (
        path === "[Content_Types].xml" ||
        path === "word/document.xml" ||
        path === "xl/workbook.xml" ||
        /^xl\/worksheets\/sheet\d+\.xml$/.test(path)
      ) {
        if (size > 8 * 1024 * 1024) throw invalid();
        xml = inflated;
        if (
          xml.length !== size ||
          /<!DOCTYPE|<!ENTITY/i.test(xml.toString("utf8"))
        )
          throw invalid();
        if (
          path.startsWith("xl/worksheets/") &&
          ((xml.toString("utf8").match(/<row[\s>]/g) || []).length > 10000 ||
            (xml.toString("utf8").match(/<c[\s>]/g) || []).length > 200000)
        )
          throw invalid();
      }
      entries.set(path, xml);
      offset += 46 + nameSize + extra + comment;
    }
    const main = format === "docx" ? "word/document.xml" : "xl/workbook.xml",
      type =
        format === "docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml";
    if (
      offset !== end ||
      !entries.get(main)?.length ||
      !entries.get("[Content_Types].xml")?.toString("utf8").includes(type)
    )
      throw invalid();
    return { bytes: input, format, mimeType: expected };
  } catch {
    throw invalid();
  }
}
