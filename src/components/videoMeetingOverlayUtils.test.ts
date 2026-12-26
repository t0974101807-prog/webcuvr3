import assert from "node:assert/strict";
import { test } from "node:test";
import { appendUniqueOverlayNote, buildMeetingTask } from "./videoMeetingOverlayUtils";

test("meeting overlay helpers append notes and build task records", () => {
  assert.deepEqual(appendUniqueOverlayNote(["A"], "A"), ["A"]);
  assert.deepEqual(appendUniqueOverlayNote(["A"], "B"), ["A", "B"]);
  assert.equal(buildMeetingTask("Review evidence", "Luật sư Mai", 123).title, "Review evidence");
  assert.equal(buildMeetingTask("Review evidence", "Luật sư Mai", 123).assignee, "Luật sư Mai");
  assert.equal(buildMeetingTask("Review evidence", "Luật sư Mai", 123).done, false);
});
