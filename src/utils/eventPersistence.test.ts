import assert from "node:assert/strict";
import { test } from "node:test";
import { findUpdatedEvents } from "./eventPersistence";

test("finds existing events whose persisted calendar data changed", () => {
  const original = { id: 7, title: "Phiên họp", participants: ["lawyer-1"] };
  const updated = { ...original, title: "Phiên họp cập nhật" };
  const added = { id: 8, title: "Sự kiện mới" };

  assert.deepEqual(findUpdatedEvents([original], [updated, added]), [updated]);
});

test("ignores unchanged persisted fields when transient metadata differs", () => {
  const original = { id: 7, title: "Phiên họp", created_at: "old" };
  const withNewMetadata = { ...original, created_at: "new" };

  assert.deepEqual(findUpdatedEvents([original], [withNewMetadata]), []);
});

test("persists case association changes without changing the event identifier", () => {
  const original = {
    id: 7,
    title: "Phiên họp",
    caseId: "system-1",
    caseCode: "HS-2026-001",
  };
  const updated = {
    ...original,
    caseId: "system-2",
    caseCode: "DS-2026-014",
  };

  assert.deepEqual(findUpdatedEvents([original], [updated]), [updated]);
  assert.equal(updated.id, original.id);
});
