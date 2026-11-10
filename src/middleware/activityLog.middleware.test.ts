import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-activity-log-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { activityLogMiddleware }] = await Promise.all([
  import("../db/database"),
  import("./activityLog.middleware"),
]);

const app = express();
app.use(express.json());
app.use("/api", (req, _res, next) => {
  (req as typeof req & { user?: { username: string } }).user = { username: "activity-log-test-user" };
  next();
});
app.use("/api", activityLogMiddleware);
const apiRoutes = express.Router();
apiRoutes.post("/cases", (_req, res) => res.status(201).json({ success: true }));
apiRoutes.put("/clients/:id", (_req, res) => res.json({ success: true }));
apiRoutes.post("/cases/:id/decision", (_req, res) => res.json({ success: true }));
apiRoutes.post("/cases/:id/restore", (_req, res) => res.json({ success: true }));
apiRoutes.delete("/cases/:id", (_req, res) => res.status(204).end());
apiRoutes.post("/cases/failed", (_req, res) => res.json({ success: false }));
apiRoutes.post("/cases/error", (_req, res) => res.status(500).json({ success: false }));
apiRoutes.post("/auth/login", (_req, res) => res.json({ success: true }));
apiRoutes.post("/verify-device", (_req, res) => res.json({ success: true }));
apiRoutes.post("/logout-all", (_req, res) => res.json({ success: true }));
apiRoutes.post("/change-password", (_req, res) => res.json({ success: true }));
apiRoutes.post("/ai/ask", (_req, res) => res.json({ success: true }));
apiRoutes.post("/logs", (_req, res) => res.json({ success: true }));
app.use("/api", apiRoutes);
const meetingsRoutes = express.Router();
meetingsRoutes.post("/schedules", (_req, res) => res.status(201).json({ success: true }));
app.use("/api/meetings", meetingsRoutes);
const aiRoutes = express.Router();
aiRoutes.post("/memory", (_req, res) => res.status(201).json({ success: true }));
app.use("/api/ai", aiRoutes);
const gatewayRoutes = express.Router();
gatewayRoutes.post("/api/v1/cases", (_req, res) => res.status(201).json({ success: true }));
app.use(gatewayRoutes);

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

async function request(method: string, route: string) {
  return fetch(`${baseUrl}/api/${route}`, { method });
}

test("records successful CRUD mutations with safe route templates and actor attribution", async () => {
  assert.equal((await request("POST", "cases")).status, 201);
  assert.equal((await request("PUT", "clients/private-client-id")).status, 200);
  assert.equal((await request("POST", "cases/private-case-id/decision")).status, 200);
  assert.equal((await request("POST", "cases/private-case-id/restore")).status, 200);
  assert.equal((await request("DELETE", "cases/private-case-id")).status, 204);
  assert.equal((await fetch(`${baseUrl}/api/meetings/schedules`, { method: "POST" })).status, 201);
  assert.equal((await fetch(`${baseUrl}/api/ai/memory`, { method: "POST" })).status, 201);
  assert.equal((await fetch(`${baseUrl}/api/v1/cases`, { method: "POST" })).status, 201);

  const logs = db.prepare(`
    SELECT username, action_type, module_name, description
    FROM activity_logs ORDER BY id
  `).all() as Array<{ username: string; action_type: string; module_name: string; description: string }>;

  assert.deepEqual(logs.map(({ action_type: action }) => action), [
    "CREATE",
    "UPDATE",
    "UPDATE",
    "RESTORE",
    "DELETE",
    "CREATE",
    "CREATE",
    "CREATE",
  ]);
  assert.ok(logs.every(log => log.username === "activity-log-test-user"));
  assert.equal(logs[0].module_name, "HỒ SƠ VỤ VIỆC");
  assert.match(logs[1].description, /\/api\/clients\/:id/);
  assert.equal(logs[5].module_name, "CUỘC HỌP");
  assert.equal(logs[5].description, "CREATE /api/meetings/schedules");
  assert.equal(logs[6].module_name, "AI");
  assert.equal(logs[7].module_name, "HỒ SƠ VỤ VIỆC");
  assert.ok(logs.every(log => !log.description.includes("private-")));
});

test("does not record failed responses or non-CRUD auth, AI-request, and client-error endpoints", async () => {
  assert.equal((await request("POST", "cases/failed")).status, 200);
  assert.equal((await request("POST", "cases/error")).status, 500);
  assert.equal((await request("POST", "auth/login")).status, 200);
  assert.equal((await request("POST", "verify-device")).status, 200);
  assert.equal((await request("POST", "logout-all")).status, 200);
  assert.equal((await request("POST", "change-password")).status, 200);
  assert.equal((await request("POST", "ai/ask")).status, 200);
  assert.equal((await request("POST", "logs")).status, 200);

  const count = (db.prepare("SELECT COUNT(*) AS count FROM activity_logs").get() as { count: number }).count;
  assert.equal(count, 8);
});
