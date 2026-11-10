import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canExecuteAiMutation,
  filterAiClientRows,
  canReadAiDataTool,
  filterAiCallHistory,
} from "./aiToolAuthorization";

const assignedToUser = (user: { id: string; username: string }) =>
  (employeeId: string) => [user.id, user.username].includes(employeeId);
const canAccessCase = (caseId: string) => caseId === "assigned-case";
const validDraft = {
  title: "Dự thảo hợp đồng",
  documentType: "Hợp đồng",
  clientName: "Khách hàng thử nghiệm",
  content: "Nội dung dự thảo hợp đồng.",
};

test("draft generation requires legal-document management permission", () => {
  assert.equal(canExecuteAiMutation(
    "generate_legal_document",
    validDraft,
    { role: "specialist" },
    { manageLegalDocs: false },
    canAccessCase,
    () => false,
  ), false);

  assert.equal(canExecuteAiMutation(
    "generate_legal_document",
    validDraft,
    { role: "lawyer" },
    { manageLegalDocs: true },
    canAccessCase,
    () => false,
  ), true);

  assert.equal(canExecuteAiMutation(
    "generate_legal_document",
    { ...validDraft, documentType: "Lệnh chuyển tiền" },
    { role: "lawyer" },
    { manageLegalDocs: true },
    canAccessCase,
    () => false,
  ), false);
});

test("director AI mutations follow configured permissions while admin retains the override", () => {
  const target = { targetType: "erp_records", targetId: "unassigned-case", status: "completed" };
  assert.equal(canExecuteAiMutation(
    "generate_legal_document",
    validDraft,
    { role: "director" },
    { manageLegalDocs: false },
    canAccessCase,
    () => false,
  ), false);
  assert.equal(canExecuteAiMutation(
    "update_record_status",
    target,
    { role: "director" },
    { editAllRecords: false, editPersonalRecords: false },
    canAccessCase,
    () => false,
  ), false);
  assert.equal(canExecuteAiMutation(
    "update_record_status",
    target,
    { role: "admin" },
    {},
    canAccessCase,
    () => false,
  ), true);
});

test("status updates reject unknown targets, missing IDs, and unsupported status values", () => {
  const user = { id: "user-1", username: "lawyer-1", role: "lawyer" };
  const permissions = { editPersonalRecords: true };

  assert.equal(canExecuteAiMutation("update_record_status", { targetType: "users", targetId: "1", status: "active" }, user, permissions, canAccessCase, assignedToUser(user)), false);
  assert.equal(canExecuteAiMutation("update_record_status", { targetType: "tasks", targetId: "", status: "completed" }, user, permissions, canAccessCase, assignedToUser(user)), false);
  assert.equal(canExecuteAiMutation("update_record_status", { targetType: "tasks", targetId: "task-1", status: "deleted" }, user, permissions, canAccessCase, assignedToUser(user)), false);
});

test("personal record editors can only change assigned cases", () => {
  const user = { id: "user-1", username: "lawyer-1", role: "lawyer" };
  const permissions = { editPersonalRecords: true };

  assert.equal(canExecuteAiMutation(
    "update_record_status",
    { targetType: "erp_records", targetId: "assigned-case", status: "processing" },
    user,
    permissions,
    canAccessCase,
    () => false,
  ), true);
  assert.equal(canExecuteAiMutation(
    "update_record_status",
    { targetType: "erp_records", targetId: "other-case", status: "processing" },
    user,
    permissions,
    canAccessCase,
    assignedToUser(user),
  ), false);
});

test("personal task editors can only change their own tasks", () => {
  const user = { id: "user-1", username: "lawyer-1", role: "lawyer" };
  const permissions = { editPersonalRecords: true };

  assert.equal(canExecuteAiMutation(
    "update_record_status",
    { targetType: "tasks", targetId: "task-1", status: "completed" },
    user,
    permissions,
    canAccessCase,
    (taskId) => taskId === "task-1",
  ), true);
  assert.equal(canExecuteAiMutation(
    "update_record_status",
    { targetType: "tasks", targetId: "task-2", status: "completed" },
    user,
    permissions,
    canAccessCase,
    () => false,
  ), false);
});

test("AI read tools require report, call-history, and finance permissions", () => {
  assert.equal(canReadAiDataTool("get_system_statistics", "", { viewReports: false }), false);
  assert.equal(canReadAiDataTool("get_system_statistics", "", { viewReports: true }), true);
  assert.equal(canReadAiDataTool("search_call_history", "", { viewEventHistory: false, viewReports: false, viewAllRecords: false }), false);
  assert.equal(canReadAiDataTool("search_call_history", "", { viewEventHistory: true }), true);
  assert.equal(canReadAiDataTool("search_system_data", "invoices", { manageFinance: false }), false);
  assert.equal(canReadAiDataTool("search_system_data", "invoices", { manageFinance: true }), true);
});

test("call-history results are filtered by case access and unlinked calls require global visibility", () => {
  const rows = [
    { id: "call-1", dossierId: "assigned-case" },
    { id: "call-2", dossierId: "other-case" },
    { id: "call-3", dossierId: null },
  ];

  assert.deepEqual(
    filterAiCallHistory(rows, canAccessCase, false).map((row) => row.id),
    ["call-1"],
  );
  assert.deepEqual(
    filterAiCallHistory(rows, canAccessCase, true).map((row) => row.id),
    ["call-1", "call-2", "call-3"],
  );
});

test("client search results are limited to clients with an accessible linked case", () => {
  const rows = [
    { id: "client-1", name: "Assigned client", phone: "111" },
    { id: "client-2", name: "Private client", phone: "222" },
  ];

  assert.deepEqual(
    filterAiClientRows(rows, client => client.id === "client-1"),
    [rows[0]],
  );
});
