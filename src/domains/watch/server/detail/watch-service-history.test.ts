import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
function load(file: string, requirePort: (name: string) => unknown) {
  const m = { exports: {} as Record<string, unknown> };
  vm.runInNewContext(
    ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    { exports: m.exports, module: m, require: requirePort },
  );
  return m.exports;
}
test("source query selects the actual TI creation/completion and handler fields", async () => {
  let captured: Record<string, unknown> | null = null;
  const repo = load("./watch-detail.repo.ts", (name) =>
    name.includes("db/client") ? { dbOrTx: (db: unknown) => db } : {},
  );
  const db = {
    serviceRequest: {
      findMany: async (query: Record<string, unknown>) => {
        captured = query;
        return [];
      },
    },
  };
  await (
    repo.getWatchServiceProjectionSource as (
      db: unknown,
      id: string,
    ) => Promise<unknown>
  )(db, "product");
  const query = captured as unknown as {
    where: { productId: string };
    select: { technicalIssue: { select: Record<string, unknown> } };
  };
  assert.equal(query.where.productId, "product");
  for (const field of [
    "createdAt",
    "completedAt",
    "actionMode",
    "vendorNameSnap",
  ])
    assert.equal(query.select.technicalIssue.select[field], true);
});
test("service serializes real TI dates independently of updates and retains missing completion", async () => {
  const updatedAt = new Date("2026-12-15T00:00:00Z"),
    createdAt = new Date("2026-11-01T00:00:00Z"),
    completedAt = new Date("2026-11-05T00:00:00Z");
  const row = {
    id: "sr",
    refNo: "SR-1",
    status: "COMPLETED",
    notes: null,
    vendor: null,
    updatedAt,
    technicalIssue: [
      {
        id: "ti",
        summary: "Kiểm tra",
        note: null,
        executionStatus: "DONE",
        isConfirmed: true,
        createdAt,
        completedAt,
        updatedAt,
        actionMode: "VENDOR",
        vendorNameSnap: "NCC A",
        vendor: null,
        user: null,
      },
      {
        id: "legacy",
        summary: "Cũ",
        note: null,
        executionStatus: "DONE",
        isConfirmed: true,
        createdAt,
        completedAt: null,
        updatedAt,
        actionMode: "INTERNAL",
        vendorNameSnap: null,
        vendor: null,
        user: { name: "Long" },
      },
    ],
  };
  const service = load("./watch-detail.service.ts", (name) => {
    if (name.includes("db/client"))
      return { prisma: { taskExecution: { findMany: async () => [] } } };
    if (name === "@prisma/client")
      return {
        TaskExecutionTargetType: { SERVICE_REQUEST: "SERVICE_REQUEST" },
        TaskExecutionActionType: { CANCELLED: "CANCELLED" },
      };
    if (name === "./watch-detail.repo")
      return { getWatchServiceProjectionSource: async () => [row] };
    return {};
  });
  const result = await (
    service.getWatchServiceProjectionDetail as (
      id: string,
    ) => Promise<{
      requests: Array<{
        issues: Array<{
          createdAt: string;
          completedAt: string | null;
          handlerName: string;
        }>;
      }>;
    }>
  )("product");
  assert.equal(result.requests[0].issues[0].createdAt, createdAt.toISOString());
  assert.equal(
    result.requests[0].issues[0].completedAt,
    completedAt.toISOString(),
  );
  assert.equal(result.requests[0].issues[0].handlerName, "NCC A");
  assert.equal(result.requests[0].issues[1].completedAt, null);
  assert.equal(result.requests[0].issues[1].handlerName, "Long");
});
