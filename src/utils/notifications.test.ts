import assert from "node:assert/strict";
import { test } from "node:test";
import { upsertNotification } from "./notifications";

test("adds a notification without dropping items added since an older render", () => {
  const receivedWhileSaving = { id: "incoming", title: "Tin realtime" };
  const created = { id: 42, title: "Thông báo mới" };

  assert.deepEqual(upsertNotification([receivedWhileSaving], created), [created, receivedWhileSaving]);
});

test("replaces a notification with the same id instead of duplicating it", () => {
  const stale = { id: 42, title: "Cũ" };
  const updated = { id: "42", title: "Mới" };

  assert.deepEqual(upsertNotification([stale], updated), [updated]);
});
