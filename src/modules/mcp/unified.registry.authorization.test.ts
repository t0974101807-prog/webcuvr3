import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-mcp-authorization-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { executeUnifiedMcpTool }] = await Promise.all([
  import("../../db/database"),
  import("./unified.registry"),
]);
(db as any).isSyncingFromFirestore = true;

const clientId = "mcp-finance-client";
const clientName = "MCP Finance Client";
const caseId = "mcp-finance-case";
const caseFee = 9_000_000;
const invoiceAmount = 2_500_000;
const lawSearchPhrase = "MCP shared legal search phrase";
const memorySearchPhrase = "MCP shared memory authorization phrase";
const inaccessibleCaseId = "mcp-inaccessible-case";

db.prepare("INSERT INTO clients (id, name, phone) VALUES (?, ?, ?)")
  .run(clientId, clientName, "0900000000");
db.prepare("INSERT INTO clients (id, name, phone) VALUES (?, ?, ?)")
  .run("mcp-inaccessible-client", "MCP Inaccessible Client", "0900000001");
db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)")
  .run(caseId, "MCP Finance Case", clientName, caseFee);
db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)")
  .run(caseId, JSON.stringify({ mainAssignee: "Case Assignee" }));
db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)")
  .run(inaccessibleCaseId, "MCP Inaccessible Case", "MCP Inaccessible Client", caseFee);
db.prepare("INSERT INTO tasks (id, employee_id, title, deadline, status) VALUES (?, ?, ?, ?, ?)")
  .run("mcp-private-case-task", "other-employee", `Review ${caseId} documents`, "2026-12-31", "pending");
db.prepare("INSERT INTO tasks (id, employee_id, title, deadline, status) VALUES (?, ?, ?, ?, ?)")
  .run("mcp-owned-case-task", "case-assignee", `Prepare ${caseId} filing`, "2026-12-31", "pending");
db.prepare("INSERT INTO invoices (id, client_id, case_id, amount, status, created) VALUES (?, ?, ?, ?, ?, ?)")
  .run("mcp-finance-invoice", clientId, caseId, invoiceAmount, "pending", "2026-01-01");
db.prepare(`
  INSERT INTO legal_documents
    (title, document_number, issue_date, effective_date, agency, signer, content, status, summary, category, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run("MCP published legal reference", "LAW-MCP-1", "2026-01-01", "2026-01-01", "Test", "Test", lawSearchPhrase, "Đang có hiệu lực", "", "Luật", "2026-01-01");
db.prepare(`
  INSERT INTO legal_documents
    (title, document_number, issue_date, effective_date, agency, signer, content, status, summary, category, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run("MCP confidential AI draft", "AI-123456", "2026-01-01", "2026-01-01", "Ánh Dương Law AI", clientName, lawSearchPhrase, "Nháp", "Private client draft", "Hợp đồng", "2026-01-01");
db.prepare(`
  INSERT INTO ai_agent_memories
    (user_email, memory_type, category, title, content, entity_type, entity_id, importance_score, status, tags, metadata)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run("system", "client_fact", "client_profile", "Shared client memory", memorySearchPhrase, "CLIENT", "mcp-inaccessible-client", 0.95, "active", "[]", "{}");
db.prepare(`
  INSERT INTO ai_agent_memories
    (user_email, memory_type, category, title, content, entity_type, entity_id, importance_score, status, tags, metadata)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run("system", "case_insight", "case_note", "Inaccessible case memory", memorySearchPhrase, "CASE", inaccessibleCaseId, 0.95, "active", "[]", "{}");
db.prepare(`
  INSERT INTO ai_agent_memories
    (user_email, memory_type, category, title, content, entity_type, importance_score, status, tags, metadata)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run("system", "semantic", "rule", "Shared general memory", memorySearchPhrase, "SYSTEM", 0.8, "active", "[]", "{}");
const caseMemoryId = Number(db.prepare(`
  INSERT INTO ai_agent_memories
    (user_email, memory_type, category, title, content, entity_type, entity_id, importance_score, status, tags, metadata)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run("system", "case_insight", "case_note", "Authorized case memory", `Notes for ${caseId}`, "CASE", caseId, 0.9, "active", "[]", "{}").lastInsertRowid);
const unrelatedMemoryId = Number(db.prepare(`
  INSERT INTO ai_agent_memories
    (user_email, memory_type, category, title, content, entity_type, entity_id, importance_score, status, tags, metadata)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run("system", "case_insight", "case_note", "Unrelated case memory", `A different matter references ${caseId}`, "CASE", "mcp-other-case", 0.9, "active", "[]", "{}").lastInsertRowid);
db.prepare("UPDATE role_permissions SET viewAllRecords = 1, manageFinance = 1 WHERE role = 'accountant'").run();

const lawyer = {
  userEmail: "case-assignee@example.test",
  userRole: "lawyer",
  actor: { id: "case-assignee", username: "case-assignee", name: "Case Assignee", role: "lawyer" },
};
const accountant = {
  userEmail: "finance-user@example.test",
  userRole: "accountant",
  actor: { id: "finance-user", username: "finance-user", name: "Case Assignee", role: "accountant" },
};
const restrictedReader = {
  userEmail: "restricted-reader@example.test",
  userRole: "specialist",
  actor: { id: "restricted-reader", username: "restricted-reader", name: "Restricted Reader", role: "specialist" },
};

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("MCP finance amounts are hidden from case readers without finance permission", async () => {
  const searchResult = await executeUnifiedMcpTool("search_cases", { query: caseId }, lawyer) as {
    cases: Array<Record<string, unknown>>;
  };
  const caseResult = await executeUnifiedMcpTool("get_case", { case_id: caseId }, lawyer) as {
    case: Record<string, unknown>;
  };
  const clientResult = await executeUnifiedMcpTool("get_client", { client_id: clientId }, lawyer) as {
    cases: Array<Record<string, unknown>>;
    invoices?: Array<Record<string, unknown>>;
  };

  assert.equal(searchResult.cases.length, 1);
  assert.equal(searchResult.cases[0].fee, undefined);
  assert.equal(caseResult.case.fee, undefined);
  assert.equal(clientResult.cases.length, 1);
  assert.equal(clientResult.cases[0].fee, undefined);
  assert.equal(clientResult.invoices, undefined);
});

test("MCP case details only include matching tasks assigned to the requesting user", async () => {
  const result = await executeUnifiedMcpTool("get_case", { case_id: caseId }, lawyer) as {
    related_tasks: Array<{ id: string }>;
  };

  assert.deepEqual(result.related_tasks.map(task => task.id), ["mcp-owned-case-task"]);
});

test("MCP finance amounts remain available to users with finance permission", async () => {
  const caseResult = await executeUnifiedMcpTool("get_case", { case_id: caseId }, accountant) as {
    case: Record<string, unknown>;
  };
  const clientResult = await executeUnifiedMcpTool("get_client", { client_id: clientId }, accountant) as {
    invoices: Array<Record<string, unknown>>;
  };

  assert.equal(caseResult.case.fee, caseFee);
  assert.equal(clientResult.invoices[0].amount, invoiceAmount);
});

test("MCP legal search excludes AI-generated draft documents", async () => {
  const result = await executeUnifiedMcpTool("search_laws", { query: lawSearchPhrase }, lawyer) as {
    documents: Array<{ title: string }>;
  };

  assert.deepEqual(result.documents.map(document => document.title), ["MCP published legal reference"]);
});

test("MCP general memory search excludes shared client facts", async () => {
  const result = await executeUnifiedMcpTool("search_memories", { query: memorySearchPhrase   }, restrictedReader) as {
    memories: Array<{ title: string }>;
  };

  const titles = result.memories.map(memory => memory.title);
  assert.ok(titles.includes("Shared general memory"));
  assert.ok(!titles.includes("Shared client memory"));
  assert.ok(!titles.includes("Inaccessible case memory"));
});

test("MCP memory search rejects an inaccessible case entity", async () => {
  const result = await executeUnifiedMcpTool("search_memories", {
    query: memorySearchPhrase,
    entity_id: inaccessibleCaseId,
  }, restrictedReader) as { success: boolean; error: { code: string } };

  assert.equal(result.success, false);
  assert.equal(result.error.code, "FORBIDDEN");
});

test("MCP case memory only returns memories explicitly linked to that case", async () => {
  const result = await executeUnifiedMcpTool("get_case_memory", { case_id: caseId }, lawyer) as {
    insights: Array<{ id: string }>;
  };

  assert.deepEqual(result.insights.map(memory => memory.id), [caseMemoryId]);
});
