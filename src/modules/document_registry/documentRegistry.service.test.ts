import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { createDocumentRegistryService } from "./documentRegistry.service";
import { initializeDocumentRegistrySchema } from "./documentRegistrySchema";

function createTestService() {
  const database = new Database(":memory:");
  database.pragma("foreign_keys = ON");
  database.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY, username TEXT, name TEXT, role TEXT, branch TEXT,
      account_type TEXT DEFAULT 'INTERNAL'
    );
    CREATE TABLE settings (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, value TEXT);
    CREATE TABLE audit_logs (
      id TEXT PRIMARY KEY, user TEXT, action TEXT, entityType TEXT, entityId TEXT,
      performedBy TEXT, performedAt TEXT, reason TEXT, result TEXT, time TEXT, details TEXT
    );
  `);
  database.prepare("INSERT INTO users (id, username, name, role, branch, account_type) VALUES (?, ?, ?, ?, ?, 'INTERNAL')")
    .run(actor.id, actor.username, actor.name, "lawyer", actor.branch);
  database.prepare("INSERT INTO users (id, username, name, role, branch, account_type) VALUES (4, 'director-4', 'Giám đốc', 'director', 'Hà Nội', 'INTERNAL')")
    .run();
  initializeDocumentRegistrySchema(database);
  return { database, service: createDocumentRegistryService(database) };
}

const actor = { id: 12, username: "lawyer-12", name: "Luật sư 12", branch: "Hà Nội" };

test("allows authorized staff to save and receive a sequence without authority approval", () => {
  const { database, service } = createTestService();
  const document = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng tư vấn doanh nghiệp",
  }, new Date("2026-06-12T03:00:00.000Z"));

  assert.equal(document.registrationNumber, "0001/2026/HDDVPL-ADL");
  assert.equal(document.status, "REGISTERED");
  assert.equal(service.listDocuments()[0].registrationNumber, "0001/2026/HDDVPL-ADL");
  assert.equal((database.prepare("SELECT COUNT(*) AS count FROM document_number_counters").get() as { count: number }).count, 1);
});

test("requires source content before numbering a document linked to a case", () => {
  const { database, service } = createTestService();
  const draftId = service.createDraft(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Tranh chấp hợp đồng",
    caseId: "case-1",
  }).id;

  assert.throws(() => service.register(draftId, actor), /cần có trích yếu và nội dung/);
  assert.equal((database.prepare("SELECT COUNT(*) AS count FROM document_number_counters").get() as { count: number }).count, 0);

  const updated = service.updateDraft(draftId, actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Tranh chấp hợp đồng",
    caseId: "case-1",
    content: "Nội dung gốc của hồ sơ.",
  });
  assert.equal(service.register(updated.id, actor).status, "REGISTERED");
});

test("creates new document types active without code approval", () => {
  const { service } = createTestService();
  const type = service.createType(actor, {
    id: "legal-consultation",
    name: "Phiếu tư vấn pháp lý",
    code: "PTVPL",
    group: "Tư vấn",
  }) as { isActive: number; codeApprovedAt: string | null };

  assert.equal(type.isActive, 1);
  assert.equal(type.codeApprovedAt, null);
  const document = service.createRegistered(actor, {
    typeId: "legal-consultation",
    documentDate: "2026-06-12",
    title: "Phiếu tư vấn",
  }, new Date("2026-06-12T03:00:00.000Z"));
  assert.equal(document.registrationNumber, "0001/2026/PTVPL-ADL");
});

test("allows a registry manager to reactivate a retired document type", () => {
  const { service } = createTestService();
  service.updateType("legal-service-contract", actor, { isActive: false });
  const reactivated = service.updateType("legal-service-contract", actor, { isActive: true }) as { isActive: number };

  assert.equal(reactivated.isActive, 1);
});

test("does not reactivate a retired custom document type during schema initialization", () => {
  const { database, service } = createTestService();
  service.createType(actor, {
    id: "custom-memo",
    name: "Ghi chú nội bộ riêng",
    code: "GNC",
    group: "Nội bộ",
  });
  database.prepare("UPDATE document_registry_types SET is_active = 0 WHERE id = ?").run("custom-memo");

  initializeDocumentRegistrySchema(database);

  assert.equal((database.prepare("SELECT is_active AS isActive FROM document_registry_types WHERE id = ?")
    .get("custom-memo") as { isActive: number }).isActive, 0);
});

test("reactivates legacy built-in types once, even when they have old approval metadata", () => {
  const { database } = createTestService();
  database.prepare("DELETE FROM settings WHERE key = ?").run("document_registry.seed_types_active_v1");
  database.prepare(`
    UPDATE document_registry_types
    SET is_active = 0, code_approved_at = '2025-01-01T00:00:00.000Z'
  `).run();

  initializeDocumentRegistrySchema(database);

  assert.equal((database.prepare("SELECT is_active AS isActive FROM document_registry_types WHERE id = ?")
    .get("legal-service-contract") as { isActive: number }).isActive, 1);
  database.prepare("UPDATE document_registry_types SET is_active = 0 WHERE id = ?").run("legal-service-contract");
  initializeDocumentRegistrySchema(database);
  assert.equal((database.prepare("SELECT is_active AS isActive FROM document_registry_types WHERE id = ?")
    .get("legal-service-contract") as { isActive: number }).isActive, 0);
});

test("uses one atomic sequence across document types within the Vietnam calendar year", () => {
  const { service } = createTestService();
  service.approveNumberingPolicy(actor);
  service.approveTypeCode("legal-service-contract", "HDDVPL", actor);
  service.approveTypeCode("power-of-attorney", "HGUQ", actor);

  const first = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ",
  }, new Date("2025-12-31T17:00:00.000Z"));
  const second = service.createRegistered(actor, {
    typeId: "power-of-attorney",
    documentDate: "2026-06-12",
    title: "Hợp đồng ủy quyền",
  }, new Date("2026-01-01T01:00:00.000Z"));
  const nextYear = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2027-01-01",
    title: "Hợp đồng năm mới",
  }, new Date("2027-01-01T01:00:00.000Z"));

  assert.equal(first.registrationNumber, "0001/2026/HDDVPL-ADL");
  assert.equal(second.registrationNumber, "0002/2026/HGUQ-ADL");
  assert.equal(nextYear.registrationNumber, "0001/2027/HDDVPL-ADL");
});

test("persists the authored document content with the registered entry", () => {
  const { service } = createTestService();
  service.approveNumberingPolicy(actor);
  service.approveTypeCode("legal-service-contract", "HDDVPL", actor);

  const content = "Điều 1. Phạm vi dịch vụ.\nBên A đồng ý sử dụng dịch vụ pháp lý.";
  const document = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý",
    content,
  }, new Date("2026-06-12T03:00:00.000Z"));

  assert.equal(document.content, content);
});

test("stores the selected page layout for future Word and PDF exports", () => {
  const { service } = createTestService();
  const document = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý",
    content: "Nội dung được trình bày theo định dạng đã chọn.",
    fontSize: 14,
    pageSize: "LETTER",
    pageOrientation: "landscape",
    pageMarginMm: 20,
  }, new Date("2026-06-12T03:00:00.000Z"));

  assert.equal(document.fontSize, 14);
  assert.equal(document.pageSize, "LETTER");
  assert.equal(document.pageOrientation, "landscape");
  assert.equal(document.pageMarginMm, 20);
});

test("stores an uploaded DOCX with the same record that receives its sequence number", () => {
  const { database, service } = createTestService();
  const document = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý",
    sourceDocx: {
      bytes: Buffer.from("private-docx-content"),
      filename: "contract.docx",
      sha256: "a".repeat(64),
    },
  }, new Date("2026-06-12T03:00:00.000Z"));
  const stored = database.prepare(`
    SELECT length(source_docx) AS byteLength, source_docx_name AS filename
    FROM document_registry WHERE id = ?
  `).get(document.id) as { byteLength: number; filename: string };

  assert.equal(document.registrationNumber, "0001/2026/HDDVPL-ADL");
  assert.equal(document.hasSourceDocx, 1);
  assert.equal(stored.byteLength, Buffer.byteLength("private-docx-content"));
  assert.equal(stored.filename, "contract.docx");
});

test("keeps the registered Word original unchanged for matching and mismatched uploads until QC", () => {
  const { database, service } = createTestService();
  const originalBytes = Buffer.from("registered-word-original");
  const document = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý doanh nghiệp",
    content: "Phạm vi, thời hạn, trách nhiệm, thanh toán và giải quyết tranh chấp.",
    sourceDocx: {
      bytes: originalBytes,
      filename: "original.docx",
      sha256: "0".repeat(64),
    },
  }, new Date("2026-06-12T03:00:00.000Z"));
  const firstBytes = Buffer.from("matching-word-document");
  const firstVersion = service.submitDocxVersion(document.id, actor, {
    bytes: firstBytes,
    filename: "hop-dong.docx",
    sha256: "a".repeat(64),
  }, { matches: true, coverage: 0.95, comparedKeywords: ["dich", "phap"], missingKeywords: [] });
  const changedVersion = service.submitDocxVersion(document.id, actor, {
    bytes: Buffer.from("different-word-document"),
    filename: "sai-noi-dung.docx",
    sha256: "b".repeat(64),
  }, { matches: false, coverage: 0.25, comparedKeywords: ["dich", "phap"], missingKeywords: ["dich", "phap"] });
  const currentSource = database.prepare("SELECT source_docx AS bytes FROM document_registry WHERE id = ?")
    .get(document.id) as { bytes: Buffer };

  assert.equal(firstVersion.status, "MATCHED");
  assert.equal(changedVersion.status, "PENDING_QC");
  assert.deepEqual(currentSource.bytes, originalBytes);
  assert.deepEqual(service.getComparisonSource(document.id)?.sourceDocx, originalBytes);
  assert.equal(service.getDocxVersions(document.id).length, 2);
});

test("uses the registered title and content when no source Word file was registered", () => {
  const { service } = createTestService();
  const document = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý",
    content: "Nội dung đầy đủ đã được khóa khi cấp số.",
  }, new Date("2026-06-12T03:00:00.000Z"));

  assert.deepEqual(service.getComparisonSource(document.id), {
    sourceDocx: null,
    registeredText: "Hợp đồng dịch vụ pháp lý\nNội dung đầy đủ đã được khóa khi cấp số.",
  });
});

test("QC approval promotes a pending Word version and rejection keeps that approved source", () => {
  const { database, service } = createTestService();
  const document = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý",
  }, new Date("2026-06-12T03:00:00.000Z"));
  const pendingBytes = Buffer.from("candidate-approved-by-quality-control");
  const pending = service.submitDocxVersion(document.id, actor, {
    bytes: pendingBytes,
    filename: "candidate.docx",
    sha256: "c".repeat(64),
  }, { matches: false, coverage: 0, comparedKeywords: ["dich"], missingKeywords: ["dich"] });
  const reviewer = { id: 4, username: "director-4", name: "Giám đốc" };

  assert.throws(() => service.reviewDocxVersion(document.id, pending.id, actor, "approve"), /không thể tự duyệt/i);
  service.reviewDocxVersion(document.id, pending.id, reviewer, "approve", "Đã đối chiếu hồ sơ");
  const currentSource = database.prepare("SELECT source_docx AS bytes FROM document_registry WHERE id = ?")
    .get(document.id) as { bytes: Buffer };

  assert.deepEqual(currentSource.bytes, pendingBytes);
  assert.equal(service.getDocxVersions(document.id)[0].status, "QC_APPROVED");
  const rejected = service.submitDocxVersion(document.id, actor, {
    bytes: Buffer.from("rejected-word-document"),
    filename: "rejected.docx",
    sha256: "d".repeat(64),
  }, { matches: false, coverage: 0, comparedKeywords: ["dich"], missingKeywords: ["dich"] });
  service.reviewDocxVersion(document.id, rejected.id, reviewer, "reject", "Không đúng trích yếu đã đăng ký");
  const retainedSource = database.prepare("SELECT source_docx AS bytes FROM document_registry WHERE id = ?")
    .get(document.id) as { bytes: Buffer };

  assert.deepEqual(retainedSource.bytes, pendingBytes);
  assert.equal(service.getDocxVersions(document.id)[0].status, "QC_REJECTED");
});

test("lists pending Word versions with their registered summary for the QC queue", () => {
  const { service } = createTestService();
  const first = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý",
  }, new Date("2026-06-12T03:00:00.000Z"));
  const second = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Thông báo thanh lý hợp đồng",
  }, new Date("2026-06-12T03:01:00.000Z"));
  const pendingFile = {
    bytes: Buffer.from("pending"),
    filename: "pending.docx",
    sha256: "e".repeat(64),
  };

  service.submitDocxVersion(first.id, actor, pendingFile, {
    matches: false, coverage: 0.25, comparedKeywords: ["hop-dong"], missingKeywords: ["dich-vu"],
  });
  service.submitDocxVersion(second.id, actor, {
    ...pendingFile,
    filename: "matched.docx",
    sha256: "f".repeat(64),
  }, {
    matches: true, coverage: 1, comparedKeywords: ["thong-bao"], missingKeywords: [],
  });

  assert.deepEqual(service.getPendingDocxVersions().map(version => ({
    documentId: version.documentId,
    title: version.title,
    fileName: version.fileName,
    uploadedByName: version.uploadedByName,
  })), [{
    documentId: first.id,
    title: "Hợp đồng dịch vụ pháp lý",
    fileName: "pending.docx",
    uploadedByName: actor.name,
  }]);
});

test("does not reuse a registered number after cancellation", () => {
  const { service } = createTestService();
  service.approveNumberingPolicy(actor);
  service.approveTypeCode("legal-service-contract", "HDDVPL", actor);

  const first = service.createRegistered(actor, { typeId: "legal-service-contract", documentDate: "2026-06-12", title: "Đã đăng ký" }, new Date("2026-06-12T03:00:00.000Z"));
  service.cancel(first.id, actor, "Hủy theo quyết định có thẩm quyền");
  const second = service.createRegistered(actor, { typeId: "legal-service-contract", documentDate: "2026-06-13", title: "Đăng ký tiếp" }, new Date("2026-06-13T03:00:00.000Z"));

  assert.equal(service.getDocument(first.id)?.status, "CANCELLED");
  assert.equal(second.registrationNumber, "0002/2026/HDDVPL-ADL");
  assert.deepEqual(service.listDocuments().map(document => document.id), [second.id]);
  assert.equal(service.listDocuments({ status: "CANCELLED" })[0].registrationNumber, "0001/2026/HDDVPL-ADL");
});

test("grants one time field-scoped edits without allowing registration number changes", () => {
  const { service } = createTestService();
  service.approveNumberingPolicy(actor);
  service.approveTypeCode("legal-service-contract", "HDDVPL", actor);
  const registered = service.createRegistered(actor, { typeId: "legal-service-contract", documentDate: "2026-06-12", title: "Tên trước" }, new Date("2026-06-12T03:00:00.000Z"));
  const request = service.requestEdit(registered.id, actor, "Sửa trích yếu", ["title"]);

  assert.throws(() => service.approveEdit(request.id, actor, ["title"]), /không thể tự duyệt/i);
  const reviewer = { id: 4, username: "director-4", name: "Giám đốc" };
  service.approveEdit(request.id, reviewer, ["title"], new Date("2026-06-12T04:00:00.000Z"));
  const updated = service.applyAuthorizedEdit(registered.id, request.id, actor, { title: "Tên sau" }, new Date("2026-06-12T04:30:00.000Z"));

  if (!updated) throw new Error("Authorized document edit did not return the updated document.");
  assert.equal(updated.title, "Tên sau");
  assert.equal(updated.registrationNumber, "0001/2026/HDDVPL-ADL");
  const secondRequest = service.requestEdit(registered.id, actor, "Sửa trích yếu lần nữa", ["title"]);
  service.approveEdit(secondRequest.id, reviewer, ["title"], new Date("2026-06-12T05:00:00.000Z"));
  assert.throws(
    () => service.applyAuthorizedEdit(registered.id, secondRequest.id, actor, { registrationNumber: "0002/2026/HDDVPL-ADL" }, new Date("2026-06-12T05:30:00.000Z")),
    /trường.*được duyệt/i,
  );
  assert.throws(
    () => service.applyAuthorizedEdit(registered.id, request.id, actor, { title: "Tái sử dụng" }, new Date("2026-06-12T05:31:00.000Z")),
    /quyền chỉnh sửa/i,
  );
});

test("allows the approving authority to apply the granted document edit", () => {
  const { service } = createTestService();
  const registered = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Tên trước",
  }, new Date("2026-06-12T03:00:00.000Z"));
  const request = service.requestEdit(registered.id, actor, "Sửa trích yếu", ["title"]);
  const reviewer = { id: 4, username: "director-4", name: "Giám đốc" };
  service.approveEdit(request.id, reviewer, ["title"], new Date("2026-06-12T04:00:00.000Z"));

  const grant = service.getActiveEditGrant(registered.id, reviewer.id, new Date("2026-06-12T04:30:00.000Z")) as { id: string } | undefined;
  assert.ok(grant);
  const updated = service.applyAuthorizedEdit(
    registered.id,
    grant!.id,
    reviewer,
    { title: "Tên đã sửa theo phê duyệt" },
    new Date("2026-06-12T04:30:00.000Z"),
  );

  if (!updated) throw new Error("Authorized document edit did not return the updated document.");
  assert.equal(updated.title, "Tên đã sửa theo phê duyệt");
  assert.equal(updated.registrationNumber, "0001/2026/HDDVPL-ADL");
});

test("allows document content changes only through the authorized field-edit workflow", () => {
  const { service } = createTestService();
  service.approveNumberingPolicy(actor);
  service.approveTypeCode("legal-service-contract", "HDDVPL", actor);
  const registered = service.createRegistered(actor, {
    typeId: "legal-service-contract",
    documentDate: "2026-06-12",
    title: "Hợp đồng dịch vụ pháp lý",
    content: "Nội dung ban đầu",
  }, new Date("2026-06-12T03:00:00.000Z"));
  const request = service.requestEdit(registered.id, actor, "Bổ sung nội dung", ["content"]);
  const reviewer = { id: 4, username: "director-4", name: "Giám đốc" };
  service.approveEdit(request.id, reviewer, ["content"], new Date("2026-06-12T04:00:00.000Z"));

  const updated = service.applyAuthorizedEdit(
    registered.id,
    request.id,
    actor,
    { content: "Nội dung đã được duyệt\nĐiều khoản bổ sung" },
    new Date("2026-06-12T04:30:00.000Z"),
  );

  if (!updated) throw new Error("Authorized document edit did not return the updated document.");
  assert.equal(updated.content, "Nội dung đã được duyệt\nĐiều khoản bổ sung");
});
