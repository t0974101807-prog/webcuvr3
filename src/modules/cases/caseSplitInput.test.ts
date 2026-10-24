import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCaseSplitInput } from "./caseSplitInput";

test("parses a valid case split with bounded identifiers and percentage", () => {
  assert.deepEqual(parseCaseSplitInput({
    case_id: " CASE-1 ",
    employee_id: 12,
    percent: "25.5"
  }), {
    caseId: "CASE-1",
    employeeId: "12",
    percent: 25.5
  });
});

test("rejects missing identifiers and malformed percentages", () => {
  for (const input of [
    {},
    { case_id: "CASE-1", employee_id: "12", percent: "" },
    { case_id: "CASE-1", employee_id: "12", percent: "NaN" },
    { case_id: "CASE-1", employee_id: "12", percent: -1 },
    { case_id: "CASE-1", employee_id: "12", percent: 100.1 },
    { case_id: "x".repeat(121), employee_id: "12", percent: 10 }
  ]) {
    assert.equal(parseCaseSplitInput(input), null);
  }
});
