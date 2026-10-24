import test from "node:test";
import assert from "node:assert/strict";
import { buildLeaveReadScope } from "./leaveReadScope";

test("limits leave requests to the authenticated employee without HR-wide access", () => {
  assert.deepEqual(buildLeaveReadScope(false, "42"), {
    clause: "l.employee_id = @employeeId",
    params: { employeeId: "42" },
  });
});

test("does not restrict leave requests for authorized HR-wide readers", () => {
  assert.deepEqual(buildLeaveReadScope(true, "42"), {
    clause: "",
    params: {},
  });
});
