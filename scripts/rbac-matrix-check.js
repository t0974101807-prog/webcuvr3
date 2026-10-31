import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { getDataScope, requirePermission, requireRoles } from "../src/middleware/auth.ts";
import { mapRoleToDb } from "../src/utils/role.ts";
import { isAiChatRoleAllowed } from "../src/modules/ai/ai-access.ts";

const db = new Database("lawfirm.db", { readonly: true });
const permissions = db.prepare(`
  SELECT role, manageUsers, viewAllRecords, editAllRecords, deleteRecords,
         viewReports, manageWeb, manageFinance, viewPersonalRecords,
         editPersonalRecords, manageEvents, manageLegalDocs, viewEventHistory
  FROM role_permissions
  ORDER BY role
`).all();
const permissionsByRole = new Map(permissions.map((row) => [row.role, row]));
function checkMiddleware(role, permissionKey) {
  let nextCalled = false;
  let statusCode = null;
  const req = { headers: {}, session: { user: { role } } };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    }
  };

  requirePermission(permissionKey)(req, res, () => {
    nextCalled = true;
  });

  return nextCalled ? "Y" : statusCode === 403 ? "N" : "ERROR";
}

function checkRoleGate(role, ...allowedRoles) {
  let nextCalled = false;
  let statusCode = null;
  const req = { headers: {}, session: { user: { role } } };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    }
  };

  requireRoles(...allowedRoles)(req, res, () => {
    nextCalled = true;
  });
  return nextCalled ? "Y" : statusCode === 403 ? "N" : "ERROR";
}

function yes(value) {
  return value ? "Y" : "N";
}

function erpScope(row) {
  if (row.role === "user") return "OWN";
  if (row.viewAllRecords || ["admin", "director"].includes(row.role)) return "ALL";
  if (row.viewPersonalRecords) return "ASSIGNED";
  return "NONE";
}

const rows = permissions.map((row) => {
  const role = row.role;
  const canonicalRole = mapRoleToDb(role);
  const aiRole = String(canonicalRole).toLowerCase();
  return {
    role,
    erpRead: erpScope(row),
    erpWrite: row.role === "user"
      ? "NONE"
      : row.editAllRecords ? "ALL" : row.editPersonalRecords ? "ASSIGNED" : "NONE",
    erpDelete: yes(row.deleteRecords),
    finance: checkMiddleware(role, "manageFinance"),
    ai: yes(isAiChatRoleAllowed(aiRole)),
    aiSystemTools: yes(!!row.viewAllRecords || ["admin", "director"].includes(role)),
    hrStaff: checkMiddleware(role, "manageUsers"),
    hrPayroll: checkMiddleware(role, "manageFinance"),
    payment: checkMiddleware(role, "manageFinance"),
    audit: checkMiddleware(role, "viewEventHistory")
  };
});

console.log("RBAC matrix (actual database permissions + requirePermission middleware)");
console.log("Role | ERP read | ERP write | ERP delete | Finance | AI | AI system tools | HR staff | HR payroll | Payment | Audit");
for (const row of rows) {
  console.log([
    row.role,
    row.erpRead,
    row.erpWrite,
    row.erpDelete,
    row.finance,
    row.ai,
    row.aiSystemTools,
    row.hrStaff,
    row.hrPayroll,
    row.payment,
    row.audit
  ].join(" | "));
}

for (const role of ["admin", "director", "deputyDirector", "controller", "accountant", "manager", "lawyer", "user"]) {
  assert.ok(permissionsByRole.has(role), `Missing seeded role ${role}`);
}

assert.equal(checkMiddleware("deputyDirector", "manageFinance"), "N", "Deputy director must honor manageFinance=0");
assert.equal(checkMiddleware("accountant", "manageFinance"), "Y", "Accountants must retain configured finance access");
assert.equal(checkMiddleware("manager", "deleteRecords"), "N", "Edit-all permission must not imply delete permission");
assert.equal(checkMiddleware("manager", "manageFinance"), "N", "Managers must not have finance permission by default");
assert.equal(checkMiddleware("user", "manageFinance"), "N", "External users must not have finance permission");
assert.equal(erpScope(permissionsByRole.get("user")), "OWN", "External users must be restricted to their own ERP records");
assert.equal(erpScope(permissionsByRole.get("specialist")), "ASSIGNED", "Personal-record roles must not receive global ERP read scope");
assert.equal(
  rows.find((row) => row.role === "user").erpWrite,
  "NONE",
  "External users must not create or edit internal ERP case records"
);
assert.equal(mapRoleToDb("Phó giám đốc"), "deputyDirector", "Localized deputy-director roles must map to the canonical policy row");
assert.equal(mapRoleToDb("Luật sư"), "lawyer", "Localized lawyer roles must map to the canonical policy row");
assert.equal(permissionsByRole.get("uploader").viewAllRecords, 0, "Uploaders must not have global case visibility");
assert.equal(permissionsByRole.get("uploader").editAllRecords, 0, "Uploaders must not have global case edit access");
assert.equal(permissionsByRole.get("uploader").viewPersonalRecords, 1, "Uploaders must retain assigned-case access");
assert.equal(permissionsByRole.get("uploader").editPersonalRecords, 0, "Uploaders must not edit assigned case data");
assert.equal(permissionsByRole.get("consultant").viewAllRecords, 0, "Consultants must not have global case visibility");
assert.equal(permissionsByRole.get("consultant").viewPersonalRecords, 1, "Consultants must retain assigned-case visibility");
assert.equal(permissionsByRole.get("consultant").editPersonalRecords, 0, "Consultants must be read-only");
assert.equal(permissionsByRole.get("controller").manageFinance, 0, "Controllers must not inherit global finance management");
assert.equal(permissionsByRole.get("controller").manageUsers, 0, "Controllers must not inherit user administration");
assert.equal(permissionsByRole.get("controller").viewAllRecords, 0, "Controllers must not inherit global case visibility");
assert.equal(rows.find((row) => row.role === "controller").ai, "N", "Controllers must not receive general AI access by default");
assert.equal(isAiChatRoleAllowed("controller"), false, "Controllers must not pass the actual AI chat role gate");
for (const role of ["head_of_department", "manager", "prosecutor", "lawyer", "legal_associate"]) {
  assert.equal(permissionsByRole.get(role).viewAllRecords, 0, `${role} must only see assigned ERP records`);
  assert.equal(permissionsByRole.get(role).viewPersonalRecords, 1, `${role} must retain assigned ERP read access`);
  assert.equal(rows.find((row) => row.role === role).erpRead, "ASSIGNED", `${role} must have assigned-only ERP scope`);
}
for (const role of ["head_of_department", "manager", "prosecutor"]) {
  assert.equal(permissionsByRole.get(role).editAllRecords, 0, `${role} must not edit ERP records globally`);
}
assert.equal(getDataScope({ role: "uploader" }), "ASSIGNED", "Uploaders must only access assigned records");
assert.equal(getDataScope({ role: "consultant" }), "ASSIGNED", "Consultants must only access assigned records");
assert.equal(getDataScope({ role: "controller" }), "OWN", "Controllers must not receive a broad ERP data scope");
assert.equal(checkRoleGate("controller", "admin", "director"), "N", "Controllers must not pass admin-only routes");
assert.equal(checkRoleGate("controller", "controller"), "Y", "Controllers must retain explicitly scoped control workflows");

console.log("RBAC middleware and declared-policy assertions passed");
db.close();
