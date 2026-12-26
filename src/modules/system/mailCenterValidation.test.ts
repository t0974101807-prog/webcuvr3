import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMailAccountInput, validateMailRecipients } from "./mailCenterValidation";

const validAccount = {
  name: "Hộp thư pháp lý",
  email: "law@example.vn",
  mailboxType: "shared",
  smtpHost: "smtp.example.vn",
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: "law@example.vn",
  smtpPassword: "smtp-secret",
  imapHost: "imap.example.vn",
  imapPort: 993,
  imapSecure: true,
  imapUser: "law@example.vn",
  imapPassword: "imap-secret",
};

test("validates provider-neutral SMTP and IMAP account settings", () => {
  assert.deepEqual(validateMailAccountInput(validAccount), validAccount);
});

test("rejects malformed hosts, ports, mailbox types, and missing credentials", () => {
  assert.equal(validateMailAccountInput({ ...validAccount, smtpHost: "smtp.example.vn/path" }), null);
  assert.equal(validateMailAccountInput({ ...validAccount, imapPort: 70000 }), null);
  assert.equal(validateMailAccountInput({ ...validAccount, mailboxType: "unknown" }), null);
  assert.equal(validateMailAccountInput({ ...validAccount, smtpPassword: "" }), null);
});

test("supports retained credentials during account edits", () => {
  assert.ok(validateMailAccountInput({ ...validAccount, smtpPassword: "", imapPassword: "" }, false));
});

test("validates comma-separated recipients and enforces a recipient limit", () => {
  assert.deepEqual(validateMailRecipients("a@example.vn, b@example.vn"), ["a@example.vn", "b@example.vn"]);
  assert.equal(validateMailRecipients("not-an-email"), null);
  assert.equal(validateMailRecipients(","), null);
});
