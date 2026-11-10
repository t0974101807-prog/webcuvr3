import db from "../src/db/database";
import jwt from "jsonwebtoken";
import { config } from "../src/config/env";
import { TrashService } from "../src/services/trash.service";
import { AuthService } from "../src/modules/auth/auth.service";
import { getAiRuntimeStatus, recordAiSuccess } from "../src/modules/ai/ai.gateway";
import { checkResourceAccess, getDataScope, requirePermission, requireResourceAccess } from "../src/middleware/auth";
import { createCmykPrintPdf } from "../src/utils/printReadyCardPdf";
import { DEFAULT_BRAND_IDENTITY, hexToCmyk, normalizeBrandIdentity } from "../src/utils/brandIdentity";
import { canJoinLiveChatRoom, createAnonymousLiveChatSession } from "../src/modules/contact/liveChatCapability";
import { createPrivateUploadToken, verifyPrivateUploadToken } from "../src/modules/contact/liveChatCapability";

interface TestResult {
  id: string;
  category: string;
  test: string;
  expected: string;
  actual: string;
  status: "PASS" | "FAIL" | "BLOCKED";
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  details?: string;
}

const results: TestResult[] = [];

function record(res: TestResult) {
  results.push(res);
  const color = res.status === "PASS" ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m";
  console.log(`[${color}] [${res.category}] ${res.test} => ${res.actual}`);
}

async function runAcceptanceGate() {
  console.log("============================================================");
  console.log(" LEGAL OS – PRODUCTION ACCEPTANCE & VERIFICATION GATE");
  console.log("============================================================");

  const sessionSecretValid = config.SESSION_SECRET !== "lawfirm_secret" && config.SESSION_SECRET.length >= 32;
  record({
    id: "AUTH-000",
    category: "AUTHENTICATION",
    test: "Session signing secret is non-default and sufficiently long",
    expected: "At least 32 characters and not a known fallback",
    actual: sessionSecretValid ? "Strong secret configured/generated" : "Weak session secret",
    status: sessionSecretValid ? "PASS" : "FAIL",
    severity: "CRITICAL"
  });

  try {
    const invalidToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.invalid";
    let tokenVerified = false;
    try {
      jwt.verify(invalidToken, config.SESSION_SECRET);
      tokenVerified = true;
    } catch {
      tokenVerified = false;
    }

    record({
      id: "AUTH-001",
      category: "AUTHENTICATION",
      test: "Invalid JWT token verification rejection",
      expected: "Token rejected",
      actual: tokenVerified ? "Accepted (Vulnerability)" : "Rejected as expected",
      status: tokenVerified ? "FAIL" : "PASS",
      severity: "CRITICAL"
    });

    const adminUser = db.prepare("SELECT * FROM users WHERE role IN ('admin', 'director') LIMIT 1").get() as any;
    if (adminUser) {
      const sessionId = `acceptance-session-${adminUser.id}-${Date.now()}`;
      AuthService.claimLoginSession(adminUser.id, sessionId, Date.now() + 60_000);
      const generatedToken = AuthService.generateJwtToken({
        id: adminUser.id,
        username: adminUser.username,
        name: adminUser.name,
        role: adminUser.role,
      }, sessionId);
      const decoded = jwt.verify(generatedToken, config.SESSION_SECRET) as any;
      record({
        id: "AUTH-002",
        category: "AUTHENTICATION",
        test: "Valid user JWT signing and verification",
        expected: `User ID ${adminUser.id}`,
        actual: `Decoded ID ${decoded?.id}, Role: ${decoded?.role}`,
        status: decoded?.id === adminUser.id ? "PASS" : "FAIL",
        severity: "CRITICAL"
      });
      AuthService.releaseLoginSession(adminUser.id, sessionId);
    }

    const testHash = AuthService.hashPassword("SecurePassword2026!");
    const passMatches = AuthService.verifyPassword("SecurePassword2026!", testHash);
    const passMismatch = AuthService.verifyPassword("WrongPassword", testHash);

    record({
      id: "AUTH-003",
      category: "AUTHENTICATION",
      test: "Argon2/PBKDF2 Password cryptographic verification",
      expected: "Matches on true, rejects on wrong",
      actual: passMatches && !passMismatch ? "Strict verification passed" : "Verification failed",
      status: passMatches && !passMismatch ? "PASS" : "FAIL",
      severity: "CRITICAL"
    });
  } catch (err: any) {
    record({
      id: "AUTH-ERR",
      category: "AUTHENTICATION",
      test: "Authentication suite execution",
      expected: "Clean execution",
      actual: err.message,
      status: "FAIL",
      severity: "CRITICAL"
    });
  }

  try {
    const roles = db.prepare("SELECT role, viewAllRecords, editAllRecords, deleteRecords FROM role_permissions").all() as any[];
    const clientRole = roles.find(r => r.role === "client");
    const adminRole = roles.find(r => r.role === "admin" || r.role === "director");

    const clientRestricted = !clientRole || (clientRole.viewAllRecords === 0 && clientRole.deleteRecords === 0);
    const adminPermitted = adminRole && (adminRole.deleteRecords === 1 || adminRole.role === "admin");

    record({
      id: "AUTHZ-001",
      category: "AUTHORIZATION",
      test: "Client role isolation (No viewAll / delete permissions)",
      expected: "viewAllRecords=0, deleteRecords=0",
      actual: clientRestricted ? "Strictly restricted" : "Over-privileged",
      status: clientRestricted ? "PASS" : "FAIL",
      severity: "CRITICAL"
    });

    record({
      id: "AUTHZ-002",
      category: "AUTHORIZATION",
      test: "Admin role management capability",
      expected: "deleteRecords=1 or admin privilege",
      actual: adminPermitted ? "Properly provisioned" : "Missing privileges",
      status: adminPermitted ? "PASS" : "FAIL",
      severity: "HIGH"
    });

    const accountantPermission = db.prepare("SELECT viewAllRecords, viewPersonalRecords FROM role_permissions WHERE role = 'accountant'").get() as {
      viewAllRecords?: number;
      viewPersonalRecords?: number;
    } | undefined;
    const expectedAccountantScope = accountantPermission?.viewAllRecords
      ? "ALL"
      : accountantPermission?.viewPersonalRecords ? "ASSIGNED" : "OWN";
    const accountantScopeMatchesPermission = getDataScope({ role: "accountant" }) === expectedAccountantScope;
    const unknownResourceDenied = !checkResourceAccess({ role: "admin" }, "unknown", "record-1");
    let missingIdStatus = 0;
    let missingIdContinued = false;
    const acceptanceSessionExpiry = Date.now() + 60_000;
    const missingIdSessionId = `acceptance-missing-id-${Date.now()}`;
    const deputySessionId = `acceptance-deputy-${Date.now()}`;
    db.prepare(`
      INSERT INTO users (id, username, password, name, role, account_type)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(900001, "acceptance-resource-user", "unused-test-hash", "Acceptance User", "admin", "INTERNAL");
    db.prepare(`
      INSERT INTO users (id, username, password, name, role, account_type)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(900002, "acceptance-deputy-user", "unused-test-hash", "Acceptance Deputy", "deputyDirector", "INTERNAL");
    AuthService.claimLoginSession(900001, missingIdSessionId, acceptanceSessionExpiry);
    AuthService.claimLoginSession(900002, deputySessionId, acceptanceSessionExpiry);
    requireResourceAccess("record")(
      { headers: {}, sessionID: missingIdSessionId, session: { user: { id: 900001, role: "admin" } }, params: {}, body: {}, query: {} },
      {
        status(statusCode: number) {
          missingIdStatus = statusCode;
          return this;
        },
        json() {
          return this;
        }
      } as any,
      () => { missingIdContinued = true; }
    );
    let deputyFinanceStatus = 0;
    let deputyFinanceContinued = false;
    requirePermission("manageFinance")(
      { headers: {}, sessionID: deputySessionId, session: { user: { id: 900002, role: "deputyDirector" } }, params: {}, body: {}, query: {} },
      {
        status(statusCode: number) {
          deputyFinanceStatus = statusCode;
          return this;
        },
        json() {
          return this;
        }
      } as any,
      () => { deputyFinanceContinued = true; }
    );
    const scopeTestRecordId = `AUTHZ-SCOPE-${Date.now()}`;
    db.prepare("INSERT OR REPLACE INTO erp_records (id, data) VALUES (?, ?)").run(scopeTestRecordId, JSON.stringify({ id: scopeTestRecordId }));
    const missingAssignmentIdentityDenied = !checkResourceAccess({ role: "specialist" }, "record", scopeTestRecordId);
    const missingBranchDenied = !checkResourceAccess({ role: "manager" }, "record", scopeTestRecordId);
    db.prepare("DELETE FROM erp_records WHERE id = ?").run(scopeTestRecordId);
    AuthService.releaseLoginSession(900001, missingIdSessionId);
    AuthService.releaseLoginSession(900002, deputySessionId);
    const accessChecksPassed = accountantScopeMatchesPermission && unknownResourceDenied && missingIdStatus === 400 && !missingIdContinued && deputyFinanceStatus === 403 && !deputyFinanceContinued && missingAssignmentIdentityDenied && missingBranchDenied;
    record({
      id: "AUTHZ-003",
      category: "AUTHORIZATION",
      test: "Role matrix and resource access fail-closed enforcement",
      expected: "Unknown resources denied, missing IDs rejected, empty assignment/branch denied, scopes follow role permissions, deputy finance denied",
      actual: accessChecksPassed ? "Role and resource checks passed" : `scope=${accountantScopeMatchesPermission}, unknownDenied=${unknownResourceDenied}, missingIdStatus=${missingIdStatus}, missingIdContinued=${missingIdContinued}, deputyFinanceStatus=${deputyFinanceStatus}, deputyFinanceContinued=${deputyFinanceContinued}, missingIdentityDenied=${missingAssignmentIdentityDenied}, missingBranchDenied=${missingBranchDenied}`,
      status: accessChecksPassed ? "PASS" : "FAIL",
      severity: "CRITICAL"
    });
  } catch (err: any) {
    record({
      id: "AUTHZ-ERR",
      category: "AUTHORIZATION",
      test: "Role permissions lookup",
      expected: "Valid table lookup",
      actual: err.message,
      status: "FAIL",
      severity: "CRITICAL"
    });
  }

  try {
    const testRecordId = `TEST-CASE-${Date.now()}`;
    const testRecordData = {
      id: testRecordId,
      systemId: testRecordId,
      title: "Hồ sơ kiểm thử Auto-Verification",
      client: "Khách hàng Test",
      status: "Đang xử lý",
      feeAmount: 50000000,
      date: new Date().toLocaleDateString("vi-VN")
    };

    db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)").run(testRecordId, JSON.stringify(testRecordData));

    const softDeleted = await TrashService.softDelete(testRecordId, "AutomatedTester", "Kiểm thử vòng đời Recycle Bin");
    const inRecycleBin = db.prepare("SELECT * FROM recycle_bin WHERE id = ?").get(testRecordId) as any;

    record({
      id: "TRASH-001",
      category: "TRASH",
      test: "Soft delete movement to recycle_bin table",
      expected: "Record present in recycle_bin with status TRASHED",
      actual: inRecycleBin && softDeleted.status === "TRASHED" ? "Successfully Trashed" : "Soft delete failed",
      status: inRecycleBin && softDeleted.status === "TRASHED" ? "PASS" : "FAIL",
      severity: "CRITICAL"
    });

    const restored = await TrashService.restore(testRecordId, "AutomatedTester");
    const restoredInDb = db.prepare("SELECT data FROM erp_records WHERE id = ?").get(testRecordId) as any;
    const restoredParsed = restoredInDb ? JSON.parse(restoredInDb.data) : null;

    record({
      id: "TRASH-002",
      category: "TRASH",
      test: "Record restoration from recycle_bin to ACTIVE",
      expected: "status restored, deleted flag false",
      actual: restoredParsed && !restoredParsed.deleted && restored.status !== "TRASHED" ? "Successfully Restored" : "Restore failed",
      status: restoredParsed && !restoredParsed.deleted ? "PASS" : "FAIL",
      severity: "CRITICAL"
    });

    await TrashService.softDelete(testRecordId, "AutomatedTester", "Re-trashing before permanent purge verification");
    await TrashService.permanentDelete(testRecordId, "AutomatedTester");
    const finalCheck = db.prepare("SELECT id FROM erp_records WHERE id = ?").get(testRecordId);
    const binFinalCheck = db.prepare("SELECT id FROM recycle_bin WHERE id = ?").get(testRecordId);

    record({
      id: "TRASH-003",
      category: "TRASH",
      test: "Permanent data purge verification",
      expected: "Completely removed from database",
      actual: !finalCheck && !binFinalCheck ? "Permanently purged" : "Residual data found",
      status: !finalCheck && !binFinalCheck ? "PASS" : "FAIL",
      severity: "HIGH"
    });
  } catch (err: any) {
    record({
      id: "TRASH-ERR",
      category: "TRASH",
      test: "Recycle bin lifecycle execution",
      expected: "Clean lifecycle",
      actual: err.message,
      status: "FAIL",
      severity: "CRITICAL"
    });
  }

  try {
    const auditCountBefore = (db.prepare("SELECT COUNT(*) as c FROM audit_logs").get() as any).c;
    TrashService.logAudit({
      action: "SECURITY_AUDIT_PROBE",
      entityType: "SYSTEM_GATE",
      entityId: "GATE-001",
      performedBy: "ACCEPTANCE_RUNNER",
      performedAt: new Date().toISOString(),
      reason: "Automated verification test",
      result: "SUCCESS",
      details: { probe: true }
    });

    const auditCountAfter = (db.prepare("SELECT COUNT(*) as c FROM audit_logs").get() as any).c;
    const latestAudit = db.prepare("SELECT * FROM audit_logs ORDER BY rowid DESC LIMIT 1").get() as any;

    record({
      id: "AUDIT-001",
      category: "AUDIT",
      test: "Audit log append-only insertion and indexing",
      expected: `Count incremented (+1), action recorded`,
      actual: auditCountAfter > auditCountBefore && latestAudit?.action === "SECURITY_AUDIT_PROBE" ? "Audit recorded" : "Audit failed",
      status: auditCountAfter > auditCountBefore ? "PASS" : "FAIL",
      severity: "CRITICAL"
    });
  } catch (err: any) {
    record({
      id: "AUDIT-ERR",
      category: "AUDIT",
      test: "Audit logging execution",
      expected: "Audit recorded",
      actual: err.message,
      status: "FAIL",
      severity: "CRITICAL"
    });
  }

  try {
    const initialStatus = getAiRuntimeStatus();
    const canAttempt = initialStatus.state !== "DEGRADED";

    record({
      id: "AI-001",
      category: "AI",
      test: "AI runtime healthy state inspection",
      expected: "READY or NOT_CONFIGURED, not DEGRADED",
      actual: `Current State: ${initialStatus.state}`,
      status: canAttempt ? "PASS" : "FAIL",
      severity: "HIGH"
    });

    recordAiSuccess();
    const refreshedStatus = getAiRuntimeStatus();

    record({
      id: "AI-002",
      category: "AI FALLBACK",
      test: "AI runtime success telemetry feedback",
      expected: "State should remain healthy after success reset",
      actual: `State: ${refreshedStatus.state}`,
      status: refreshedStatus.state !== "DEGRADED" ? "PASS" : "FAIL",
      severity: "HIGH"
    });
  } catch (err: any) {
    record({
      id: "AI-ERR",
      category: "AI",
      test: "AI Circuit breaker probe",
      expected: "Clean probe",
      actual: err.message,
      status: "FAIL",
      severity: "HIGH"
    });
  }

  try {
    const anonymousSession = createAnonymousLiveChatSession();
        const privateFilename = "private-123e4567-e89b-12d3-a456-426614174000.pdf";
        const privateFileToken = createPrivateUploadToken(privateFilename);
        const privateFileScoped = verifyPrivateUploadToken(privateFileToken, privateFilename)
          && !verifyPrivateUploadToken(privateFileToken, "private-someone-else.pdf");
    const anonymousOwnerAllowed = canJoinLiveChatRoom(null, anonymousSession.visitorId, anonymousSession.token);
    const anonymousCrossRoomDenied = !canJoinLiveChatRoom(null, "v_someone_else", anonymousSession.token);
    let visitorTokenRejectedByUserAuth = false;
    try {
      jwt.verify(anonymousSession.token, config.SESSION_SECRET);
    } catch {
      visitorTokenRejectedByUserAuth = true;
    }
    const customerOwnerAllowed = canJoinLiveChatRoom({ id: 15, role: "user", username: "client-a" }, "client-a");
    const customerCrossRoomDenied = !canJoinLiveChatRoom({ id: 15, role: "user", username: "client-a" }, "client-b");
    const partnerOwnerAllowed = canJoinLiveChatRoom({ id: 16, role: "partner", account_type: "PARTNER", username: "partner-a" }, "partner-a");
    const partnerCrossRoomDenied = !canJoinLiveChatRoom({ id: 16, role: "partner", account_type: "PARTNER", username: "partner-a" }, "partner-b");
    const chatBoundaryPassed = anonymousOwnerAllowed && anonymousCrossRoomDenied && visitorTokenRejectedByUserAuth && privateFileScoped && customerOwnerAllowed && customerCrossRoomDenied && partnerOwnerAllowed && partnerCrossRoomDenied;
    record({
      id: "CHAT-001",
      category: "LIVE CHAT SECURITY",
      test: "Anonymous chat capability and customer room ownership",
      expected: "Owner-only rooms, isolated chat/file tokens, customer and partner ownership",
      actual: chatBoundaryPassed ? "Chat and private-file boundaries enforced" : "Authorization boundary failed",
      status: chatBoundaryPassed ? "PASS" : "FAIL",
      severity: "CRITICAL"
    });
  } catch (err: any) {
    record({
      id: "CHAT-ERR",
      category: "LIVE CHAT SECURITY",
      test: "Live chat room authorization boundary",
      expected: "Owner-only visitor room access",
      actual: err.message,
      status: "FAIL",
      severity: "CRITICAL"
    });
  }

  try {
    const migrated = normalizeBrandIdentity({ logoUrl: "/logo.svg" });
    const uploadedLogo = "/uploads/brand_upload_20261001.png";
    const selectedUpload = normalizeBrandIdentity({ logoUrl: uploadedLogo, logoAssets: [uploadedLogo] });
    const goldCmyk = hexToCmyk(DEFAULT_BRAND_IDENTITY.accentColor);
    const migratedLogo = migrated.logoUrl === DEFAULT_BRAND_IDENTITY.logoUrl;
    const uploadedLogoReusable = selectedUpload.logoUrl === uploadedLogo && selectedUpload.logoAssets.includes(uploadedLogo);
    const cmykValuesValid = Object.values(goldCmyk).every(value => Number.isFinite(value) && value >= 0 && value <= 100);
    record({
      id: "BRAND-001",
      category: "BRAND IDENTITY",
      test: "Shared uploaded logo selection and RGB-to-CMYK palette values",
      expected: "Uploaded logo persists as active and library asset; CMYK channels remain 0-100%",
      actual: `AD logo ${migratedLogo ? "mapped" : "not mapped"}, upload ${uploadedLogoReusable ? "reusable" : "lost"}, CMYK ${Object.values(goldCmyk).join("/")}%`,
      status: migratedLogo && uploadedLogoReusable && cmykValuesValid ? "PASS" : "FAIL",
      severity: "HIGH"
    });
  } catch (err: any) {
    record({
      id: "BRAND-ERR",
      category: "BRAND IDENTITY",
      test: "Brand identity migration and color conversion",
      expected: "Valid default logo and CMYK colors",
      actual: err.message,
      status: "FAIL",
      severity: "HIGH"
    });
  }

  try {
    const page = { width: 1, height: 1, rgba: new Uint8ClampedArray([16, 47, 61, 255]) };
    const pdfBlob = createCmykPrintPdf([page, page], 90, 54);
    const pdfText = new TextDecoder().decode(await pdfBlob.arrayBuffer());
    const pageCount = pdfText.match(/\/Type \/Page \/Parent/g)?.length || 0;
    const hasCardDimensions = /\/MediaBox \[0 0 255\.1\d* 153\.0\d*\]/.test(pdfText);
    const isPrintReadyCmyk = pdfText.startsWith("%PDF-1.4")
      && pdfText.includes("/ColorSpace /DeviceCMYK")
      && pdfText.includes("/BitsPerComponent 8")
      && pageCount === 2
      && hasCardDimensions;
    record({
      id: "CARD-001",
      category: "PRINT EXPORT",
      test: "Two-sided card CMYK PDF color space and 90x54mm pages",
      expected: "Two exact-size pages with 8-bit DeviceCMYK raster images",
      actual: `PDF ${pdfText.startsWith("%PDF-") ? "valid header" : "invalid header"}, ${pageCount} pages, CMYK ${pdfText.includes("/ColorSpace /DeviceCMYK") ? "yes" : "no"}`,
      status: isPrintReadyCmyk ? "PASS" : "FAIL",
      severity: "HIGH"
    });
  } catch (err: any) {
    record({
      id: "CARD-ERR",
      category: "PRINT EXPORT",
      test: "Two-sided card CMYK PDF generation",
      expected: "Valid 90x54mm CMYK PDF",
      actual: err.message,
      status: "FAIL",
      severity: "HIGH"
    });
  }

  try {
    const journalMode = (db.pragma("journal_mode") as any)[0]?.journal_mode;
    record({
      id: "DB-001",
      category: "DATABASE",
      test: "Database WAL (Write-Ahead Logging) concurrency mode",
      expected: "wal",
      actual: `Journal Mode: ${journalMode}`,
      status: journalMode === "wal" ? "PASS" : "FAIL",
      severity: "HIGH"
    });

    const foreignKeys = (db.pragma("foreign_keys") as any)[0]?.foreign_keys;
    record({
      id: "DB-002",
      category: "DATABASE",
      test: "Database Foreign Key integrity enforcement",
      expected: "Enabled (1)",
      actual: `Foreign Keys: ${foreignKeys}`,
      status: foreignKeys === 1 ? "PASS" : "FAIL",
      severity: "HIGH"
    });
  } catch (err: any) {
    record({
      id: "DB-ERR",
      category: "DATABASE",
      test: "Database pragma verification",
      expected: "Pragma values",
      actual: err.message,
      status: "FAIL",
      severity: "HIGH"
    });
  }

  console.log("============================================================");
  console.log(" PRODUCTION ACCEPTANCE TEST RESULTS SUMMARY");
  console.log("============================================================");

  const passed = results.filter(r => r.status === "PASS").length;
  const failed = results.filter(r => r.status === "FAIL").length;
  const criticalFails = results.filter(r => r.status === "FAIL" && r.severity === "CRITICAL").length;

  console.log(`TOTAL TESTS:     ${results.length}`);
  console.log(`PASSED:          ${passed}`);
  console.log(`FAILED:          ${failed}`);
  console.log(`CRITICAL FAILS:  ${criticalFails}`);
  console.log("------------------------------------------------------------");

  if (failed > 0) {
    console.error(criticalFails > 0
      ? "GATE STATUS: NOT PRODUCTION READY (Critical failures detected)"
      : "GATE STATUS: FAIL (Acceptance checks failed)");
    process.exit(1);
  } else {
    console.log("GATE STATUS: ALL ACCEPTANCE GATES PASSED (100% Core Compliance)");
    process.exit(0);
  }
}

runAcceptanceGate().catch((err) => {
  console.error("FATAL ERROR IN ACCEPTANCE GATE:", err);
  process.exit(1);
});
