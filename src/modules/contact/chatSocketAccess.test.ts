import assert from "node:assert/strict";
import { test } from "node:test";
import { canAccessChatChannel, canAccessChatMessage, canJoinChatIdentity } from "./chatSocketAccess";

test("chat user rooms can only be joined as the authenticated user", () => {
  const user = { id: 7 };
  assert.equal(canJoinChatIdentity(user), true);
  assert.equal(canJoinChatIdentity(user, "7"), true);
  assert.equal(canJoinChatIdentity(user, 8), false);
  assert.equal(canJoinChatIdentity(null), false);
});

test("private chat channels require membership or an administrative role", () => {
  const privateChannel = { id: 12, is_private: 1, created_by: 3, is_deleted: 0 };
  assert.equal(canAccessChatChannel({ id: 7, role: "lawyer" }, privateChannel, false), false);
  assert.equal(canAccessChatChannel({ id: 7, role: "lawyer" }, privateChannel, true), true);
  assert.equal(canAccessChatChannel({ id: 3, role: "lawyer" }, privateChannel, false), true);
  assert.equal(canAccessChatChannel({ id: 9, role: "admin" }, privateChannel, false), true);
  assert.equal(canAccessChatChannel({ id: 9, role: "admin", account_type: "CUSTOMER" }, privateChannel, false), false);
  assert.equal(canAccessChatChannel({ id: 9, role: "admin", account_type: "PARTNER" }, privateChannel, false), false);
  assert.equal(canAccessChatChannel({ id: 9, role: "admin", account_type: "INTERNAL" }, privateChannel, false), true);
});

test("public chat channels require a valid user and exclude deleted channels", () => {
  const publicChannel = { id: 12, is_private: 0, created_by: 3, is_deleted: 0 };
  assert.equal(canAccessChatChannel({ id: 7, role: "lawyer" }, publicChannel, false), true);
  assert.equal(canAccessChatChannel(null, publicChannel, false), false);
  assert.equal(canAccessChatChannel({ id: 7 }, { ...publicChannel, is_deleted: 1 }, true), false);
});

test("case-linked channels require access to their linked case even when public", () => {
  const caseChannel = { id: 12, is_private: 0, created_by: 3, is_deleted: 0, case_id: "case-private" };
  const user = { id: 7, role: "lawyer" };

  assert.equal(canAccessChatChannel(user, caseChannel, false), false);
  assert.equal(canAccessChatChannel(user, caseChannel, false, () => false), false);
  assert.equal(canAccessChatChannel(user, caseChannel, false, () => true), true);
});

test("chat messages are visible only to channel members or direct participants", () => {
  const channel = { id: 12, is_private: 1, created_by: 3, is_deleted: 0 };
  const channelMessage = { channel_id: 12, sender_id: 3 };
  assert.equal(canAccessChatMessage({ id: 7 }, channelMessage, channel, false), false);
  assert.equal(canAccessChatMessage({ id: 7 }, channelMessage, channel, true), true);
  assert.equal(canAccessChatMessage({ id: 7 }, { channel_id: null, sender_id: 7, receiver_id: 9 }, null, false), true);
  assert.equal(canAccessChatMessage({ id: 8 }, { channel_id: null, sender_id: 7, receiver_id: 9 }, null, false), false);
});