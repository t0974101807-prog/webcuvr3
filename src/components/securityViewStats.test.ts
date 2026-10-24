import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCaseDomainStats,
  buildPersonnelDepartmentStats,
  buildCaseMonthlyTrendStats,
  buildCaseFinancialSummary,
  countPersonnelAssignedCases,
  getCaseDomainKey,
  getCaseStatusCounts
} from "./securityViewStats";

test("keeps every legal-domain count at zero when there are no records", () => {
  const stats = buildCaseDomainStats([]);

  assert.equal(stats.length, 5);
  assert.deepEqual(stats.map(({ count }) => count), [0, 0, 0, 0, 0]);
});

test("counts real case domains and keeps unknown categories unclassified", () => {
  const stats = buildCaseDomainStats([
    { category: "Dân sự" },
    { practice_area: "tu_van" },
    { category: "Unmapped category" }
  ]);

  assert.deepEqual(
    stats.map(({ name, count }) => [name, count]),
    [
      ["Tranh tụng", 1],
      ["Tư vấn Pháp luật", 1],
      ["Đại diện Ngoài tố tụng", 0],
      ["Pháp chế & Nội bộ", 0],
      ["Trọng tài & Hòa giải", 0],
      ["Chưa phân loại", 1]
    ]
  );
  assert.equal(getCaseDomainKey({ category: "Unmapped category" }), "unclassified");
});

test("does not invent personnel department counts when data is missing", () => {
  assert.deepEqual(
    buildPersonnelDepartmentStats([{}, {}]).map(({ name, count }) => [name, count]),
    [["Chưa phân loại", 2]]
  );
  assert.deepEqual(buildPersonnelDepartmentStats([]), []);
});

test("preserves zero status counts instead of adding synthetic cases", () => {
  assert.deepEqual(getCaseStatusCounts([]), { completed: 0, inProgress: 0, pending: 0 });
  assert.deepEqual(
    getCaseStatusCounts([{ status: "Hoàn thành" }, { status: "Chờ tài liệu" }]),
    { completed: 1, inProgress: 0, pending: 1 }
  );
});

test("builds monthly case trends only from recorded creation and completion dates", () => {
  const stats = buildCaseMonthlyTrendStats([
    { created_at: "2026-04-02", completed_at: "2026-04-29", status: "Hoàn thành" },
    { created_at: "2026-05-03", updated_at: "2026-05-30", status: "Hoàn thành" }
  ], new Date(2026, 5, 15), 3);

  assert.deepEqual(stats, [
    { month: "T4/2026", newCases: 1, doneCases: 1 },
    { month: "T5/2026", newCases: 1, doneCases: 0 },
    { month: "T6/2026", newCases: 0, doneCases: 0 }
  ]);
});

test("does not fabricate a monthly trend when records have no usable dates", () => {
  assert.deepEqual(
    buildCaseMonthlyTrendStats([{ status: "Hoàn thành", updated_at: "invalid" }], new Date(2026, 5, 15), 3),
    []
  );
});

test("leaves financial summaries unavailable when records contain no financial amounts", () => {
  assert.deepEqual(buildCaseFinancialSummary([{}]), {
    billed: null,
    collected: null,
    outstanding: null,
    recoveryRate: null
  });
});

test("calculates financial summaries from recorded case amounts", () => {
  const summary = buildCaseFinancialSummary([
    { fee: "1.000.000", paidAmount: 300_000 },
    { revenue: 500_000, collectedAmount: 200_000 }
  ]);
  assert.equal(summary.billed, 1_500_000);
  assert.equal(summary.collected, 500_000);
  assert.equal(summary.outstanding, 1_000_000);
  assert.ok(Math.abs((summary.recoveryRate ?? 0) - 100 / 3) < 0.0001);
});

test("counts only cases explicitly assigned to a personnel record", () => {
  const records = [
    { lawyer: "Lan Nguyen", status: "Hoàn thành" },
    { assigned_to: "lan.nguyen", status: "Đang xử lý" },
    { lawyer: "Someone else" },
    {}
  ];

  assert.equal(
    countPersonnelAssignedCases(records, { name: "Lan Nguyen", username: "lan.nguyen" }),
    2
  );
  assert.equal(countPersonnelAssignedCases(records, { name: "Unassigned" }), 0);
});
