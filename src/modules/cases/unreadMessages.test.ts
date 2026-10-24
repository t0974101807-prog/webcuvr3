import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeAccessibleUnreadMessages } from "./unreadMessages";

test("unread message counts include only records the user may access", () => {
  const messages = [
    { record_id: "assigned-case", sender_name: "Colleague" },
    { record_id: "private-case", sender_name: "Colleague" },
  ];

  assert.deepEqual(
    summarizeAccessibleUnreadMessages(messages, (recordId) => recordId === "assigned-case"),
    { totalUnread: 1, unreadByRecord: { "assigned-case": 1 } },
  );
});

test("unread message counts ignore missing record identities", () => {
  assert.deepEqual(
    summarizeAccessibleUnreadMessages([{ record_id: "" }], () => true),
    { totalUnread: 0, unreadByRecord: {} },
  );
});
