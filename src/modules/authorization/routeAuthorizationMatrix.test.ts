import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { after, test } from "node:test";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-route-auth-matrix-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [
  { default: db },
  { AuthService },
  { auth, requireAdmin, requirePermission, requireRoles, getDataScope },
  { mapRoleToDb },
  { requireAuditLogAccess, requireInternalAccountAccess, requireInternalAuditLogWrite, requireInternalRoleAccess },
  { requireSystemMonitorAccess, canMonitorSystem },
] = await Promise.all([
  import("../../db/database"),
  import("../auth/auth.service"),
  import("../../middleware/auth"),
  import("../../utils/role"),
  import("../cases/auditLogAccess"),
  import("../system/systemAccess"),
]);
(db as any).isSyncingFromFirestore = true;

const moduleRoot = path.join(repoRoot, "src/modules");
const routeMethods = new Set(["get", "post", "put", "patch", "delete", "head", "options", "all"]);
const authGuardPattern = /auth|require|permission|role|admin|access|guard|protect|token|key|signature|capability|device|gateway|scope|can[A-Z]/i;
const middlewareRequiresAuthorization = (middleware: string) => authGuardPattern.test(middleware) && !/\boptionalAuth\b/i.test(middleware);

const unauthenticatedRoutePolicies = new Map<string, string>([
  ["src/modules/VideoMeeting/meeting.routes.ts|POST|/token", "signed room-bound meeting invite"],
  ["src/modules/auth/auth.routes.ts|POST|/login", "public credential-authentication endpoint with rate limiting"],
  ["src/modules/auth/auth.routes.ts|POST|/auth/login", "public credential-authentication alias with rate limiting"],
  ["src/modules/auth/auth.routes.ts|POST|/logout-all", "self-service route requires the account password"],
  ["src/modules/auth/auth.routes.ts|POST|/auth/logout-all", "self-service alias requires the account password"],
  ["src/modules/cases/cases.routes.ts|GET|/sync/looker-studio-analytics", "requires the configured Looker sync secret in the handler"],
  ["src/modules/cms/cms.routes.ts|GET|/legal-services", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/team", "public website directory"],
  ["src/modules/cms/cms.routes.ts|GET|/services", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/news", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/legal-forms", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/judgments", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/precedents", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/testimonials", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/land-prices", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/subdivision-limits", "public approved website content"],
  ["src/modules/cms/cms.routes.ts|GET|/recruitment", "public approved recruitment content"],
  ["src/modules/cms/cms.routes.ts|GET|/recruitment-benefits", "public recruitment content"],
  ["src/modules/cms/cms.routes.ts|GET|/recruitment-process", "public recruitment content"],
  ["src/modules/cms/cms.routes.ts|GET|/offices", "public office directory"],
  ["src/modules/cms/cms.routes.ts|POST|/testimonials/public", "public customer submission stored pending moderation"],
  ["src/modules/cms/cms.routes.ts|GET|/land-documents", "public land-information source documents"],
  ["src/modules/contact/contact.routes.ts|GET|/contact", "public contact API metadata"],
  ["src/modules/contact/contact.routes.ts|GET|/contact/settings", "public settings response redacts the AI key"],
  ["src/modules/contact/contact.routes.ts|POST|/contact/messages", "public contact form submission"],
  ["src/modules/contact/contact.routes.ts|GET|/settings", "public settings response redacts the AI key"],
  ["src/modules/contact/contact.routes.ts|POST|/messages", "public contact form submission"],
  ["src/modules/contact/contact.routes.ts|POST|/live-chat/session", "issues a limited anonymous visitor capability"],
  ["src/modules/contact/contact.routes.ts|GET|/secure-files/:filename", "requires a signed file capability in the handler"],
  ["src/modules/contact/contact.routes.ts|POST|/record-view", "public aggregate page-view counter"],
  ["src/modules/contact/contact.routes.ts|POST|/record-visitor", "public aggregate visitor counter"],
  ["src/modules/payment/payment.routes.ts|GET|/public/case-qr/:token", "requires a signed case QR capability"],
  ["src/modules/payment/payment.routes.ts|POST|/bank-webhook", "requires a configured bank webhook signature"],
  ["src/modules/licensing/licensing.routes.ts|GET|/status", "public desktop entitlement status requires a valid installation id"],
  ["src/modules/licensing/licensing.routes.ts|POST|/trial", "public desktop trial activation is bound to an installation id"],
  ["src/modules/licensing/licensing.routes.ts|POST|/activate", "public key activation is validated and rate-limited by the API"],
  ["src/modules/system/system.routes.ts|GET|/company-culture/public", "public company-culture content"],
  ["src/modules/system/system.routes.ts|GET|/brand-theme", "public brand palette contains no private configuration"],
  ["src/modules/system/system.routes.ts|GET|/releases/latest", "public app update metadata is gated by APP_UPDATES_PUBLIC"],
  ["src/modules/system/system.routes.ts|GET|/prometheus", "requires a configured Prometheus bearer token"],
]);

type RouteRegistration = {
  file: string;
  method: string;
  routePath: string;
  start: number;
  directMiddleware: string[];
  inheritedMiddleware: string[];
};

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return entry.isFile() && file.endsWith(".ts") && !file.endsWith(".test.ts") ? [file] : [];
  });
}

function expressionName(node: ts.Expression, source: ts.SourceFile): string {
  if (ts.isCallExpression(node)) return expressionName(node.expression, source);
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isIdentifier(node)) return node.text;
  return node.getText(source);
}

function stringArgument(node: ts.Expression | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return undefined;
}

function collectRouteRegistrations(): RouteRegistration[] {
  const registrations: RouteRegistration[] = [];
  for (const absoluteFile of sourceFiles(moduleRoot)) {
    const file = path.relative(repoRoot, absoluteFile).split(path.sep).join("/");
    const source = ts.createSourceFile(file, readFileSync(absoluteFile, "utf8"), ts.ScriptTarget.Latest, true);
    const uses: Array<{ start: number; prefix: string; middleware: string[] }> = [];
    const routes: Array<RouteRegistration & { source: ts.SourceFile }> = [];

    function visit(node: ts.Node) {
      if (
        ts.isCallExpression(node)
        && ts.isPropertyAccessExpression(node.expression)
        && node.expression.expression.getText(source) === "router"
      ) {
        const method = node.expression.name.text.toLowerCase();
        if (method === "use") {
          const prefix = stringArgument(node.arguments[0]) ?? "";
          const middlewareStart = prefix ? 1 : 0;
          uses.push({
            start: node.getStart(source),
            prefix,
            middleware: node.arguments.slice(middlewareStart).map((arg) => arg.getText(source)),
          });
        } else if (routeMethods.has(method)) {
          const routePath = stringArgument(node.arguments[0]);
          assert.ok(routePath !== undefined, `${file} has a non-static router.${method} path`);
          routes.push({
            file,
            method: method.toUpperCase(),
            routePath,
            start: node.getStart(source),
            directMiddleware: node.arguments.slice(1, -1).map((arg) => arg.getText(source)),
            inheritedMiddleware: [],
            source,
          });
        }
      }
      ts.forEachChild(node, visit);
    }

    visit(source);
    for (const route of routes) {
      route.inheritedMiddleware = uses
        .filter((use) => {
          const pathMatches = !use.prefix
            || route.routePath === use.prefix
            || route.routePath.startsWith(use.prefix.endsWith("/") ? use.prefix : `${use.prefix}/`);
          return use.start < route.start && pathMatches && use.middleware.some(middlewareRequiresAuthorization);
        })
        .flatMap((use) => use.middleware.filter(middlewareRequiresAuthorization));
      const { source: _source, ...registration } = route;
      registrations.push(registration);
    }
  }
  return registrations;
}

const routes = collectRouteRegistrations();

function invokeMiddleware(middleware: Function, token?: string) {
  let nextCalled = false;
  let statusCode: number | undefined;
  const req = {
    method: "GET",
    originalUrl: "/api/authorization-matrix-test",
    headers: { authorization: `Bearer ${token}` },
    session: {},
  };
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    },
  };
  middleware(req, res, () => {
    nextCalled = true;
  });
  return { allowed: nextCalled, statusCode };
}

const roleRows = db.prepare("SELECT * FROM role_permissions ORDER BY role").all() as Array<Record<string, any>>;
const internalActors = new Map<string, { token: string; permissionRow: Record<string, any> }>();
const externalActors: Array<{ token: string; role: string; accountType: "CUSTOMER" | "PARTNER" }> = [];
for (const permissionRow of roleRows) {
  const username = `route-matrix-${permissionRow.role}`;
  const userId = Number(db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, 'INTERNAL')
  `).run(username, username, permissionRow.role).lastInsertRowid);
  const sessionId = `route-matrix-session-${userId}`;
  assert.equal(AuthService.claimLoginSession(userId, sessionId, testNow() + 60_000), true);
  const token = AuthService.generateJwtToken({
    id: userId,
    username,
    name: username,
    role: permissionRow.role,
    account_type: "INTERNAL",
  }, sessionId);
  internalActors.set(permissionRow.role, { token, permissionRow });
  for (const accountType of ["CUSTOMER", "PARTNER"] as const) {
    const externalUsername = `route-matrix-${accountType.toLowerCase()}-${permissionRow.role}`;
    const externalUserId = Number(db.prepare(`
      INSERT INTO users (username, password, name, role, account_type)
      VALUES (?, 'unused-test-hash', ?, ?, ?)
    `).run(externalUsername, externalUsername, permissionRow.role, accountType).lastInsertRowid);
    const externalSessionId = `route-matrix-session-${externalUserId}`;
    assert.equal(AuthService.claimLoginSession(externalUserId, externalSessionId, testNow() + 60_000), true);
    externalActors.push({
      token: AuthService.generateJwtToken({
        id: externalUserId,
        username: externalUsername,
        name: externalUsername,
        role: permissionRow.role,
        account_type: accountType,
      }, externalSessionId),
      role: permissionRow.role,
      accountType,
    });
  }
}

const externalAdminId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES ('route-matrix-external-admin', 'unused-test-hash', 'External Admin', 'admin', 'CUSTOMER')
`).run().lastInsertRowid);
const externalAdminSessionId = `route-matrix-session-${externalAdminId}`;
assert.equal(AuthService.claimLoginSession(externalAdminId, externalAdminSessionId, testNow() + 60_000), true);
const externalAdminToken = AuthService.generateJwtToken({
  id: externalAdminId,
  username: "route-matrix-external-admin",
  name: "External Admin",
  role: "admin",
  account_type: "CUSTOMER",
}, externalAdminSessionId);

function stringCallArguments(node: ts.CallExpression, source: ts.SourceFile, callName: string): string[] | undefined {
  if (expressionName(node.expression, source) !== callName) return undefined;
  const args = node.arguments.map(stringArgument);
  assert.ok(args.every((arg) => arg !== undefined), `${callName} must use a static policy in ${source.fileName}`);
  return args as string[];
}

function collectPolicyCalls(callName: string): string[][] {
  const policies = new Map<string, string[]>();
  for (const absoluteFile of sourceFiles(moduleRoot)) {
    const file = path.relative(repoRoot, absoluteFile).split(path.sep).join("/");
    const source = ts.createSourceFile(file, readFileSync(absoluteFile, "utf8"), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node)) {
        const args = stringCallArguments(node, source, callName);
        if (args) policies.set(args.join("\u0000"), args);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return [...policies.values()];
}

test("every registered module route has a guard or an explicit public/capability policy", () => {
  const uncovered: string[] = [];
  const expectedExceptions = new Map(unauthenticatedRoutePolicies);
  const actualExceptions = new Map<string, number>();

  for (const route of routes) {
    const hasDirectGuard = route.directMiddleware.some(middlewareRequiresAuthorization);
    const hasInheritedGuard = route.inheritedMiddleware.length > 0;
    if (hasDirectGuard || hasInheritedGuard) continue;

    const key = `${route.file}|${route.method}|${route.routePath}`;
    if (!expectedExceptions.has(key)) {
      uncovered.push(key);
      continue;
    }
    actualExceptions.set(key, (actualExceptions.get(key) || 0) + 1);
  }

  const expectedExceptionCounts = new Map([...expectedExceptions.keys()].map((key) => [key, 1]));
  expectedExceptionCounts.set("src/modules/contact/contact.routes.ts|GET|/settings", 2);
  expectedExceptionCounts.set("src/modules/contact/contact.routes.ts|POST|/messages", 2);
  const staleExceptions = [...expectedExceptionCounts].flatMap(([key, expected]) =>
    (actualExceptions.get(key) || 0) === expected ? [] : [`${key}: expected ${expected}, found ${actualExceptions.get(key) || 0}`]
  );
  const unknownExceptions = [...actualExceptions.keys()].filter((key) => !expectedExceptionCounts.has(key));
  assert.deepEqual(uncovered, [], "New unguarded routes require an explicit policy entry or authorization middleware");
  assert.deepEqual(staleExceptions, [], "Update explicit public/capability policy counts when route registrations change");
  assert.deepEqual(unknownExceptions, [], "Remove or explicitly document unclassified unguarded routes");
  assert.ok(routes.length >= 400, `Expected a full module route scan, found only ${routes.length}`);

  const guarded = routes.filter((route) => route.directMiddleware.some(middlewareRequiresAuthorization)
    || route.inheritedMiddleware.length > 0).length;
  console.log(`Route authorization inventory: ${routes.length} declarations; ${guarded} middleware-gated; ${[...actualExceptions.values()].reduce((sum, count) => sum + count, 0)} explicit public/capability policies.`);
});

test("every permission middleware used by module routes is evaluated for all persisted roles", () => {
  const permissionKeys = new Set<string>();
  for (const absoluteFile of sourceFiles(moduleRoot)) {
    const file = path.relative(repoRoot, absoluteFile).split(path.sep).join("/");
    const source = ts.createSourceFile(file, readFileSync(absoluteFile, "utf8"), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node) && !ts.isCallExpression(node.expression)) {
        const args = stringCallArguments(node, source, "requirePermission");
        if (args) permissionKeys.add(args[0]);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }

  assert.ok(permissionKeys.size > 0, "No permission middleware calls were found");
  const columns = new Set((db.prepare("PRAGMA table_info(role_permissions)").all() as Array<{ name: string }>).map(({ name }) => name));
  for (const key of permissionKeys) assert.ok(columns.has(key), `Permission ${key} is missing from role_permissions`);

  for (const permission of permissionKeys) {
    const middleware = requirePermission(permission);
    for (const [role, actor] of internalActors) {
      const result = invokeMiddleware(middleware, actor.token);
      const expected = role === "admin" || Boolean(actor.permissionRow[permission]);
      assert.equal(result.allowed, expected, `${role} ${expected ? "should" : "should not"} pass ${permission}`);
    }
    for (const actor of externalActors) {
      assert.equal(invokeMiddleware(middleware, actor.token).allowed, false,
        `${actor.accountType} ${actor.role} must not pass ${permission}`);
    }
    assert.equal(invokeMiddleware(middleware, externalAdminToken).allowed, false, `External admin must not pass ${permission}`);
  }
});

test("every literal role middleware used by module routes is evaluated across persisted roles", () => {
  const rolePolicies = collectPolicyCalls("requireRoles");
  assert.ok(rolePolicies.length > 0, "No literal role policies were found");

  for (const allowedRoles of rolePolicies) {
    const middleware = requireRoles(...allowedRoles);
    const normalizedAllowed = new Set(allowedRoles.map(mapRoleToDb));
    for (const [role, actor] of internalActors) {
      const expected = role === "admin" || normalizedAllowed.has(mapRoleToDb(role));
      const result = invokeMiddleware(middleware, actor.token);
      assert.equal(result.allowed, expected, `${role} ${expected ? "should" : "should not"} pass roles ${allowedRoles.join(",")}`);
    }
    for (const actor of externalActors) {
      assert.equal(invokeMiddleware(middleware, actor.token).allowed, false,
        `${actor.accountType} ${actor.role} must not pass roles ${allowedRoles.join(",")}`);
    }
    assert.equal(invokeMiddleware(middleware, externalAdminToken).allowed, false, "External admin must not pass internal role middleware");
  }
});

test("shared authorization middleware is verified across every seeded role and account type", () => {
  const administratorRoles = new Set(["admin", "director", "deputyDirector"]);
  const systemMonitorRoles = new Set(["admin", "director", "deputyDirector", "controller", "manager"]);
  const explicitInternalRoles = ["admin", "director", "controller"];
  const internalRoleMiddleware = requireInternalRoleAccess(...explicitInternalRoles);

  for (const [role, actor] of internalActors) {
    assert.equal(invokeMiddleware(requireAdmin, actor.token).allowed, administratorRoles.has(role),
      `requireAdmin role policy mismatch for ${role}`);
    assert.equal(invokeMiddleware(requireInternalAccountAccess, actor.token).allowed, true,
      `internal account access should allow ${role}`);
    assert.equal(invokeMiddleware(requireInternalAuditLogWrite, actor.token).allowed, true,
      `internal audit writes should allow ${role}`);
    assert.equal(invokeMiddleware(internalRoleMiddleware, actor.token).allowed, explicitInternalRoles.includes(role),
      `explicit internal role policy mismatch for ${role}`);
    assert.equal(invokeMiddleware(requireSystemMonitorAccess, actor.token).allowed, systemMonitorRoles.has(role),
      `system monitor policy mismatch for ${role}`);
    assert.equal(invokeMiddleware(requireAuditLogAccess, actor.token).allowed, true,
      `authenticated audit reads should allow ${role}`);

    const expectedScope = role === "admin"
      ? "ALL"
      : actor.permissionRow.viewAllRecords
        ? "ALL"
        : actor.permissionRow.viewPersonalRecords
          ? "ASSIGNED"
          : "OWN";
    assert.equal(getDataScope({ id: 1, role, account_type: "INTERNAL" }), expectedScope,
      `record data scope mismatch for internal ${role}`);
  }

  for (const actor of externalActors) {
    const expectedScope = actor.accountType === "CUSTOMER" ? "OWN" : "ASSIGNED";
    assert.equal(invokeMiddleware(requireAdmin, actor.token).allowed, false,
      `${actor.accountType} ${actor.role} must not pass requireAdmin`);
    assert.equal(invokeMiddleware(requireInternalAccountAccess, actor.token).allowed, false,
      `${actor.accountType} ${actor.role} must not pass internal-account middleware`);
    assert.equal(invokeMiddleware(requireInternalAuditLogWrite, actor.token).allowed, false,
      `${actor.accountType} ${actor.role} must not write internal audit logs`);
    assert.equal(invokeMiddleware(internalRoleMiddleware, actor.token).allowed, false,
      `${actor.accountType} ${actor.role} must not pass internal-role middleware`);
    assert.equal(invokeMiddleware(requireSystemMonitorAccess, actor.token).allowed, false,
      `${actor.accountType} ${actor.role} must not monitor the system`);
    assert.equal(invokeMiddleware(requireAuditLogAccess, actor.token).allowed, true,
      `${actor.accountType} ${actor.role} should retain authenticated audit reads`);
    assert.equal(getDataScope({ id: 1, role: actor.role, account_type: actor.accountType }), expectedScope,
      `record data scope mismatch for ${actor.accountType} ${actor.role}`);
    assert.equal(canMonitorSystem({ role: actor.role, account_type: actor.accountType }), false,
      `${actor.accountType} ${actor.role} must not satisfy the system monitor predicate`);
  }
});

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});
