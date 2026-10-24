import assert from "node:assert/strict";
import { test } from "node:test";
import { getCaseProgressSummary, isCaseCompletionStatus } from "./caseProgress";

test("treats missing or empty checklists as incomplete required workflow", () => {
  assert.equal(getCaseProgressSummary(undefined).completedCount, 0);
  assert.equal(getCaseProgressSummary(undefined).totalCount, 6);
  assert.equal(getCaseProgressSummary(undefined).percent, 0);
  assert.equal(getCaseProgressSummary(undefined).isComplete, false);
  assert.equal(getCaseProgressSummary([]).isComplete, false);
});

test("calculates weighted progress and only allows completion when every step is done", () => {
  const summary = getCaseProgressSummary([
    { id: 1, label: "Receive documents", weight: 25, completed: true },
    { id: 2, label: "Review documents", weight: 75, completed: false }
  ]);

  assert.equal(summary.completedCount, 1);
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.percent, 25);
  assert.equal(summary.isComplete, false);

  const completed = getCaseProgressSummary([
    { id: 1, label: "Receive documents", weight: 25, completed: true },
    { id: 2, label: "Review documents", weight: 75, completed: true }
  ]);
  assert.equal(completed.percent, 100);
  assert.equal(completed.isComplete, true);
});

test("recognizes completed and closed statuses with or without Vietnamese accents", () => {
  assert.equal(isCaseCompletionStatus("Hoàn thành"), true);
  assert.equal(isCaseCompletionStatus("Dong ho so"), true);
  assert.equal(isCaseCompletionStatus("Đang xử lý"), false);
});
