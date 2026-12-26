import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-contact-access-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = "synthetic-turnstile-secret";
process.env.CLOUDFLARE_TURNSTILE_HOSTNAME = "legalos.vn";

const [{ default: db }, { default: contactRoutes }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./contact.routes"),
  import("../auth/auth.service"),
]);

function createAccount(username: string, role: string, accountType: string) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, ?)
  `).run(username, username, role, accountType);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60_000), true);
  return AuthService.generateJwtToken({ id, username, name: username, role, account_type: accountType }, sessionId);
}

db.prepare("UPDATE role_permissions SET viewReports = 0 WHERE role = 'controller'").run();
db.prepare("UPDATE role_permissions SET viewReports = 1 WHERE role = 'accountant'").run();

const customerToken = createAccount("contact-customer", "client", "CUSTOMER");
const controllerToken = createAccount("contact-controller", "controller", "INTERNAL");
const accountantToken = createAccount("contact-accountant", "accountant", "INTERNAL");

const app = express();
app.use(express.json());
app.use(contactRoutes);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("contact and CMS reports follow the viewReports permission matrix", async () => {
  for (const route of ["/stats", "/contact/stats"]) {
    const customerResponse = await fetch(`${baseUrl}${route}`, {
      headers: { authorization: `Bearer ${customerToken}` },
    });
    const controllerResponse = await fetch(`${baseUrl}${route}`, {
      headers: { authorization: `Bearer ${controllerToken}` },
    });
    const accountantResponse = await fetch(`${baseUrl}${route}`, {
      headers: { authorization: `Bearer ${accountantToken}` },
    });

    assert.equal(customerResponse.status, 403, `${route} must deny external accounts`);
    assert.equal(controllerResponse.status, 403, `${route} must respect the controller's disabled viewReports flag`);
    assert.equal(accountantResponse.status, 200, `${route} must allow a role with viewReports`);
  }
});

test("public contact messages fail closed on missing or invalid Turnstile tokens", async () => {
  const originalFetch = globalThis.fetch;
  let siteverifyCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input) !== "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
      return originalFetch(input, init);
    }
    siteverifyCalls += 1;
    const submitted = new URLSearchParams(String(init?.body));
    assert.equal(submitted.get("secret"), "synthetic-turnstile-secret");
    const valid = submitted.get("response") === "valid-contact-token";
    return new Response(JSON.stringify({
      success: valid,
      action: valid ? "contact" : "",
      hostname: valid ? "legalos.vn" : "",
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const postMessage = (token?: string) => fetch(`${baseUrl}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Synthetic contact",
      phone: "0900000000",
      content: "synthetic verification test",
      ...(token ? { turnstileToken: token } : {}),
    }),
  });

  try {
    assert.equal((await postMessage()).status, 400);
    assert.equal((await postMessage("invalid-token")).status, 403);
    const accepted = await postMessage("valid-contact-token");
    assert.equal(accepted.status, 200);
    assert.equal(siteverifyCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
