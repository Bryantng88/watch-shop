import assert from "node:assert/strict";
import test from "node:test";
import {
  watchTechnicalHistory,
  technicalHistoryDate,
  technicalHistoryStatus,
} from "./watch-service-history";
import type { WatchServiceProjection } from "./watch-detail.projection";
const fixture: WatchServiceProjection = {
  requestCount: 3,
  activeRequestCount: 1,
  issueCount: 3,
  activeIssueCount: 1,
  requests: [
    {
      id: "sr1",
      refNo: "SR-1",
      status: "COMPLETED",
      note: null,
      vendorName: null,
      issueCount: 2,
      activeIssueCount: 0,
      workspaceTaskItemId: null,
      workspaceHref: null,
      updatedAt: "2026-12-15T00:00:00Z",
      issues: [
        {
          id: "old",
          summary: "Lau dầu",
          status: "DONE",
          isConfirmed: true,
          createdAt: "2026-11-01T00:00:00Z",
          completedAt: "2026-11-05T00:00:00Z",
          updatedAt: "2026-12-15T00:00:00Z",
        },
        {
          id: "legacy",
          summary: "Kiểm tra cũ",
          status: "DONE",
          isConfirmed: true,
          updatedAt: "2026-12-15T00:00:00Z",
        },
      ],
    },
    {
      id: "sr2",
      refNo: "SR-2",
      status: "IN_PROGRESS",
      note: null,
      vendorName: null,
      issueCount: 1,
      activeIssueCount: 1,
      workspaceTaskItemId: null,
      workspaceHref: null,
      updatedAt: "2026-12-02T00:00:00Z",
      issues: [
        {
          id: "new",
          summary: "Thay kính",
          status: "IN_PROGRESS",
          isConfirmed: true,
          createdAt: "2026-12-01T00:00:00Z",
          completedAt: null,
          updatedAt: "2026-12-02T00:00:00Z",
        },
      ],
    },
    {
      id: "empty",
      refNo: "SR-empty",
      status: "OPEN",
      note: null,
      vendorName: null,
      issueCount: 0,
      activeIssueCount: 0,
      workspaceTaskItemId: null,
      workspaceHref: null,
      updatedAt: "2026-12-03T00:00:00Z",
      issues: [],
    },
  ],
};
test("history flattens TIs across requests, newest-created first, without adding SR rows or mutating data", () => {
  const before = JSON.stringify(fixture),
    rows = watchTechnicalHistory(fixture);
  assert.deepEqual(
    rows.map((row) => row.issue.id),
    ["new", "old", "legacy"],
  );
  assert.equal(rows[0].request.id, "sr2");
  assert.equal(JSON.stringify(fixture), before);
});
test("missing completion is never synthesized from the updated timestamp", () => {
  const legacy = watchTechnicalHistory(fixture).find(
    (row) => row.issue.id === "legacy",
  )!.issue;
  assert.equal(technicalHistoryDate(legacy.completedAt), "Chưa ghi nhận");
  assert.equal(technicalHistoryDate("invalid"), "Chưa ghi nhận");
  assert.equal(technicalHistoryDate("2026-11-05T00:00:00Z"), "05/11/2026");
});
test("statuses are readable Vietnamese and unknown enums are not exposed", () => {
  assert.equal(technicalHistoryStatus("IN_PROGRESS"), "Đang xử lý");
  assert.equal(technicalHistoryStatus("DONE"), "Hoàn tất");
  assert.equal(technicalHistoryStatus("OPEN"), "Chờ kiểm tra");
  assert.equal(technicalHistoryStatus("CANCELED"), "Đã hủy");
  assert.equal(technicalHistoryStatus("NEW_ENUM"), "Chưa rõ trạng thái");
});
