import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeInternalMessages } from "./internalChat";

test("merges fetched history with messages received while the history request was pending", () => {
  const incoming = {
    id: 2,
    content: "Tin nhắn mới",
    created_at: "2026-10-03T10:02:00.000Z"
  };
  const history = [
    { id: 1, content: "Tin nhắn cũ", created_at: "2026-10-03T10:01:00.000Z" },
    { ...incoming }
  ];

  const messages = mergeInternalMessages([incoming], history);

  assert.deepEqual(messages.map((message) => message.id), [1, 2]);
});
