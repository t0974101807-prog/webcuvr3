import assert from "node:assert/strict";
import { test } from "node:test";
import { createMeetingInvite, verifyMeetingInvite } from "./meetingCapability";

test("meeting invitations grant access only to their signed room", () => {
  const invite = createMeetingInvite("ad-room-123", 5);
  assert.equal(verifyMeetingInvite(invite, "ad-room-123"), true);
  assert.equal(verifyMeetingInvite(invite, "ad-room-456"), false);
  assert.equal(verifyMeetingInvite(`${invite}tampered`, "ad-room-123"), false);
  assert.equal(verifyMeetingInvite(null, "ad-room-123"), false);
});