import test from "node:test";
import assert from "node:assert/strict";
import { resolveAttendanceAction } from "./attendanceState";

test("resolves only the explicitly requested check-in or check-out action", () => {
  assert.equal(resolveAttendanceAction(null, "check-in"), "CHECK_IN");
  assert.equal(
    resolveAttendanceAction({ check_in: "08:00", check_out: null }, "check-out"),
    "CHECK_OUT",
  );
  assert.equal(resolveAttendanceAction(null, "check-out"), null);
  assert.equal(
    resolveAttendanceAction({ check_in: "08:00", check_out: null }, "check-in"),
    null,
  );
  assert.equal(
    resolveAttendanceAction({ check_in: "08:00", check_out: "17:00" }, "check-out"),
    null,
  );
  assert.equal(resolveAttendanceAction(null, "invalid"), null);
});
