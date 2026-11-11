import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");

const {
  canAccountAccessLiveChat,
  canCustomerAccessLiveChat,
  canJoinLiveChatRoom,
  canViewLiveChatOverview,
  createAnonymousLiveChatSession,
  createPrivateUploadToken,
  verifyAnonymousLiveChatToken,
  verifyPrivateUploadToken,
} = await import("./liveChatCapability");

test("anonymous live-chat capabilities are limited to their issued visitor identity", () => {
  const session = createAnonymousLiveChatSession();

  assert.match(session.visitorId, /^v_[0-9a-f-]{36}$/);
  assert.equal(verifyAnonymousLiveChatToken(session.token, session.visitorId), true);
  assert.equal(canJoinLiveChatRoom(null, session.visitorId, session.token), true);
  assert.equal(verifyAnonymousLiveChatToken(session.token, "v_another-visitor"), false);
  assert.equal(canJoinLiveChatRoom(null, "v_another-visitor", session.token), false);
  assert.equal(verifyAnonymousLiveChatToken(`${session.token}tampered`, session.visitorId), false);
  assert.equal(verifyAnonymousLiveChatToken(null, session.visitorId), false);
});

test("customer and partner live-chat access is restricted to their own conversation", () => {
  const customer = { id: 42, username: "customer-42", account_type: "CUSTOMER" };
  const partner = { id: 43, username: "partner-43", account_type: "PARTNER" };

  assert.equal(canCustomerAccessLiveChat(customer, "customer-42"), true);
  assert.equal(canCustomerAccessLiveChat(customer, "client_42"), true);
  assert.equal(canJoinLiveChatRoom(customer, "customer-42"), true);
  assert.equal(canCustomerAccessLiveChat(customer, "customer-43"), false);
  assert.equal(canJoinLiveChatRoom(customer, "customer-43"), false);
  assert.equal(canCustomerAccessLiveChat({ ...customer, account_type: "INTERNAL" }, "customer-42"), false);
  assert.equal(canAccountAccessLiveChat(partner, "partner-43"), true);
  assert.equal(canAccountAccessLiveChat(partner, "customer-42"), false);
});

test("live-chat operator and overview rooms require approved internal roles", () => {
  for (const role of ["admin", "director", "deputyDirector", "manager", "controller", "head_of_department"]) {
    assert.equal(canAccountAccessLiveChat({ id: 1, role, account_type: "INTERNAL" }, "customer-42"), true, role);
  }

  for (const role of ["admin", "director", "manager", "controller"]) {
    assert.equal(canViewLiveChatOverview({ id: 1, role, account_type: "INTERNAL" }), true, role);
  }

  for (const role of ["staff", "lawyer", "customer", "admin"]) {
    assert.equal(canViewLiveChatOverview({
      id: 1,
      role,
      account_type: role === "customer" || role === "admin" ? "CUSTOMER" : "INTERNAL",
    }), false, role);
  }

  assert.equal(canAccountAccessLiveChat({ id: 1, role: "admin", account_type: "CUSTOMER" }, "customer-42"), false);
  assert.equal(canAccountAccessLiveChat({ id: 1, role: "admin", account_type: "PARTNER" }, "customer-42"), false);
});

test("private file capabilities are signed for one filename only", () => {
  const token = createPrivateUploadToken("document-42.pdf");

  assert.equal(verifyPrivateUploadToken(token, "document-42.pdf"), true);
  assert.equal(verifyPrivateUploadToken(token, "document-43.pdf"), false);
  assert.equal(verifyPrivateUploadToken(`${token}tampered`, "document-42.pdf"), false);
  assert.equal(verifyPrivateUploadToken(null, "document-42.pdf"), false);
});
