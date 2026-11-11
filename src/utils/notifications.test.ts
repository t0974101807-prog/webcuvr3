import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getReminderSignature,
  isDueNotification,
  isNotificationHighPriority,
  isNotificationUnread,
  normalizeNotificationImportance,
  toEventPriorityLabel,
  upsertNotification,
} from "./notifications";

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

test("normalizes Vietnamese and legacy notification urgency values", () => {
  assert.equal(normalizeNotificationImportance("high"), "important");
  assert.equal(normalizeNotificationImportance("Cao"), "important");
  assert.equal(normalizeNotificationImportance("Gấp"), "urgent");
  assert.equal(normalizeNotificationImportance("Khẩn cấp"), "urgent");
  assert.equal(isNotificationHighPriority({ importance: "high" }), true);
  assert.equal(isNotificationHighPriority({ priority: "Gấp" }), true);
  assert.equal(toEventPriorityLabel("urgent"), "Khẩn cấp");
  assert.equal(toEventPriorityLabel("important"), "Cao");
  assert.equal(toEventPriorityLabel("low"), "Thấp");
});

test("detects unread and due notifications across API field formats", () => {
  assert.equal(isNotificationUnread({ read: false }), true);
  assert.equal(isNotificationUnread({ read: 0 }), true);
  assert.equal(isNotificationUnread({ read: "false" }), true);
  assert.equal(isNotificationUnread({ read: "1" }), false);
  assert.equal(isNotificationUnread({ read: false, user_read_at: "2026-11-11T00:00:00Z" }), false);
  assert.equal(isDueNotification({ title: "Nhắc lịch: Phiên tòa" }), true);
  assert.equal(isDueNotification({ content: "Hạn chót nộp tài liệu ngày mai" }), true);
  assert.equal(isDueNotification({ title: "Thông báo chung" }), false);
});

test("builds a stable reminder signature and clears it when no alerts remain", () => {
  const notifications = [{ id: "notice-2", read: false }, { id: "notice-1", read: false }];
  const first = getReminderSignature(notifications, [], 0, 0);
  const reversed = getReminderSignature([...notifications].reverse(), [], 0, 0);

  assert.equal(first, reversed);
  assert.notEqual(getReminderSignature([...notifications, { id: "notice-3", read: false }], [], 0, 0), first);
  assert.equal(getReminderSignature([], [], 0, 0), "");
});
