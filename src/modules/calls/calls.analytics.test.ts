import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCallAccessScope,
  buildCallAiSummaryPrompt,
  calculateInboundAnswerRate,
  createCallAnalyticsAggregate,
  getCallPageData,
  toSafeAiMetrics,
  updateCallPage
} from "./calls.analytics";

test("call access scope limits non-managers to their own calls and branch managers to their branch", () => {
  assert.deepEqual(buildCallAccessScope({ role: "employee", name: "A. Lawyer" }), {
    clause: "(staffName = ? OR employee_id = ?)",
    params: ["A. Lawyer", "A. Lawyer"]
  });
  assert.deepEqual(buildCallAccessScope({ role: "manager", branch: "Hanoi" }), {
    clause: "(branch = ? OR office_id = ?)",
    params: ["Hanoi", "Hanoi"]
  });
  assert.deepEqual(buildCallAccessScope({ role: "manager", branch: "Hanoi" }, "Saigon"), {
    clause: "(branch = ? OR office_id = ?) AND (branch = ? OR office_id = ?)",
    params: ["Hanoi", "Hanoi", "Saigon", "Saigon"]
  });
  assert.deepEqual(buildCallAccessScope({ role: "manager" }), {
    clause: "1 = 0",
    params: []
  });
  assert.deepEqual(buildCallAccessScope({ role: "employee" }), {
    clause: "1 = 0",
    params: []
  });
  assert.deepEqual(buildCallAccessScope({ role: "admin" }, "all"), {
    clause: "1 = 1",
    params: []
  });
});

test("inbound answer rate uses answered inbound calls only and is zero without inbound calls", () => {
  assert.equal(calculateInboundAnswerRate(4, 3), 75);
  assert.equal(calculateInboundAnswerRate(0, 0), 0);
});

test("AI metrics contain anonymized aggregates and allowlisted quality categories only", () => {
  const aggregate = createCallAnalyticsAggregate([
    {
      id: "call-secret",
      name: "Client Name",
      phone: "0900000000",
      direction: "INBOUND",
      status: "CONNECTED",
      duration: 120,
      isViolated: 1,
      qcRating: "C Vi Phạm Quy Chế",
      transcript: "private conversation",
      recordingUrl: "https://private.invalid/audio",
      dossierId: "CASE-123",
      branch: "Secret Branch"
    },
    { direction: "OUTBOUND", status: "ANSWERED", duration: 90, qcRating: "Unrecognized rating" },
    { direction: "INBOUND", status: "MISSED", isViolated: 0 }
  ]);

  const safeMetrics = toSafeAiMetrics(aggregate);
  assert.deepEqual(safeMetrics, {
    totalCalls: 3,
    inboundCalls: 2,
    outboundCalls: 1,
    answeredInboundCalls: 1,
    missedInboundCalls: 1,
    answerRatePct: 50,
    missedRatePct: 50,
    averageAnsweredInboundTalkSeconds: 120,
    recordedComplianceFlags: 1,
    qualityReviewedCalls: 2,
    qualityRatingCounts: { excellent: 0, meetsStandard: 0, needsImprovement: 0, policyViolation: 1 }
  });
  assert.doesNotMatch(JSON.stringify(safeMetrics), /call-secret|Client Name|0900000000|private conversation|CASE-123|Secret Branch|private\.invalid/i);
  const prompt = buildCallAiSummaryPrompt(aggregate);
  assert.doesNotMatch(prompt, /call-secret|Client Name|0900000000|private conversation|CASE-123|Secret Branch|private\.invalid/i);
  assert.match(prompt, /Aggregate metrics JSON:/);
});

test("a successful empty API response replaces rather than preserves prior call-page data", () => {
  assert.deepEqual(getCallPageData({ data: [] }), []);
  assert.deepEqual(getCallPageData({ data: [{ id: "new-scope-call" }] }), [{ id: "new-scope-call" }]);
  assert.deepEqual(updateCallPage([{ id: "previous-user-call" }], { data: [] }, false), []);
  assert.deepEqual(
    updateCallPage([{ id: "first-page" }], { data: [{ id: "next-page" }] }, true),
    [{ id: "first-page" }, { id: "next-page" }]
  );
});
