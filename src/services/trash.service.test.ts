import assert from "node:assert/strict";
import { testNow } from "../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-trash-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.ADMIN_INITIAL_PASSWORD ||= randomBytes(32).toString("hex");

const [{ default: db }, { SystemDataAccess }, { TrashService }] = await Promise.all([
  import("../db/database"),
  import("../system/data-access/SystemDataAccess"),
  import("./trash.service")
]);

test("empty trash tolerates malformed canonical JSON without deleting it", async () => {
  const malformedId = `trash-malformed-${testNow()}`;

  try {
    db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)").run(
      malformedId,
      "not-json"
    );

    await assert.doesNotReject(() => TrashService.emptyTrash("trash-test"));

    const row = db.prepare(
      "SELECT id, data FROM erp_records WHERE id = ?"
    ).get(malformedId) as any;

    assert.ok(row, "malformed record must not be accidentally deleted");
    assert.equal(row.data, "not-json");
  } finally {
    db.prepare("DELETE FROM erp_records WHERE id = ?").run(malformedId);
  }
});

test("trash restore preserves attachments and empty trash removes every local source", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const caseId = `trash-test-${suffix}`;
  const fileId = `trash-file-${suffix}`;
  const orphanFileId = `trash-orphan-file-${suffix}`;
  const channelId = Math.floor(testNow() % 1_000_000_000);
  const uploadRoot = path.join(isolatedRoot, "uploads");
  const filePath = path.join(uploadRoot, `${fileId}.txt`);
  const orphanFilePath = path.join(uploadRoot, `${orphanFileId}.txt`);
  mkdirSync(uploadRoot, { recursive: true });
  writeFileSync(filePath, "trash lifecycle regression fixture");
  writeFileSync(orphanFilePath, "orphan file regression fixture");

  const record = {
    id: caseId,
    systemId: caseId,
    title: "Trash lifecycle fixture",
    client: "Fixture client",
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Chờ phê duyệt",
    feeAmount: 0,
    deleted: false,
    is_deleted: false
  } as any;

  SystemDataAccess.saveRecord(record);
  db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)").run(caseId, record.title, record.client, 0);
  db.prepare(`
    INSERT INTO files (id, case_id, filename, path, is_deleted)
    VALUES (?, ?, ?, ?, 0)
  `).run(fileId, caseId, `${fileId}.txt`, filePath);

  await TrashService.softDelete(caseId, "trash-test");
  assert.equal(existsSync(filePath), true, "soft delete must preserve attachment bytes for restore");
  assert.equal((db.prepare("SELECT is_deleted FROM files WHERE id = ?").get(fileId) as any)?.is_deleted, 1);
  const trashedCanonical = JSON.parse((db.prepare("SELECT data FROM erp_records WHERE id = ?").get(caseId) as any).data);
  assert.equal(trashedCanonical.deleted, true, "soft delete must update the canonical legacy record cache");
  assert.equal(trashedCanonical.status, "TRASHED");

  await TrashService.restore(caseId, "trash-test");
  assert.equal(existsSync(filePath), true, "restore must retain the original attachment");
  assert.equal((db.prepare("SELECT is_deleted FROM files WHERE id = ?").get(fileId) as any)?.is_deleted, 0);
  const restoredCanonical = JSON.parse((db.prepare("SELECT data FROM erp_records WHERE id = ?").get(caseId) as any).data);
  assert.equal(restoredCanonical.deleted, false, "restore must clear the canonical legacy delete state");
  assert.equal(restoredCanonical.status, "Chờ phê duyệt", "restore must preserve the record's status from before deletion");
  assert.notEqual(restoredCanonical.status, "TRASHED");

  await TrashService.softDelete(caseId, "trash-test");
  db.prepare(`
    INSERT INTO chat_channels (id, name, is_deleted, deleted_at, deleted_by, delete_reason)
    VALUES (?, ?, 1, ?, ?, ?)
  `).run(channelId, "Trash channel fixture", new Date().toISOString(), "trash-test", "fixture");
  db.prepare("INSERT INTO chat_channel_members (channel_id, user_id) VALUES (?, ?)").run(channelId, 1);
  db.prepare("INSERT INTO chat_messages (channel_id, sender_id, content) VALUES (?, ?, ?)").run(channelId, 1, "fixture");
  db.prepare(`
    INSERT INTO files (id, case_id, filename, path, is_deleted, deleted_at, deleted_by, delete_reason)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?)
  `).run(orphanFileId, "", `${orphanFileId}.txt`, orphanFilePath, new Date().toISOString(), "trash-test", "fixture");

  const listedBeforePurge = await TrashService.listTrash();
  assert.ok(listedBeforePurge.some(item => item.id === String(channelId)), "orphaned deleted channels should be backfilled");
  assert.ok(listedBeforePurge.some(item => item.id === orphanFileId), "orphaned deleted files should be backfilled");

  const count = await TrashService.emptyTrash("trash-test");

  assert.ok(count > 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM recycle_bin").get() as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM cases WHERE id = ?").get(caseId) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM files WHERE id = ? OR case_id = ?").get(fileId, caseId) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM files WHERE id = ?").get(orphanFileId) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM chat_channels WHERE id = ?").get(channelId) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM chat_channel_members WHERE channel_id = ?").get(channelId) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM chat_messages WHERE channel_id = ?").get(channelId) as any).count, 0);
  assert.equal(SystemDataAccess.getRecordById(caseId), null);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM erp_records WHERE id = ?").get(caseId) as any).count, 0);
  assert.equal(existsSync(filePath), false, "permanent purge must remove attachment bytes");
  assert.equal(existsSync(orphanFilePath), false, "permanent purge must remove orphan file bytes");
  assert.deepEqual(await TrashService.listTrash(), []);
});

test("soft delete hides every stored record copy with the same system ID", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const systemId = `SYS-${suffix}`;
  const primaryId = `HS-${suffix}`;
  const duplicateId = `legacy-${suffix}`;
  const recordBase = {
    systemId,
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Đang xử lý",
    deleted: false,
    is_deleted: false
  };

  SystemDataAccess.saveRecord({
    ...recordBase,
    id: primaryId,
    title: "Primary record copy",
  } as any);
  SystemDataAccess.saveRecord({
    ...recordBase,
    id: duplicateId,
    title: "Duplicate record copy",
  } as any);

  await TrashService.softDelete(primaryId, "trash-test");

  const activeCopies = SystemDataAccess.getAllRecords(["litigation"]).filter((record: any) =>
    String(record.systemId) === systemId &&
    record.deleted !== true &&
    record.is_deleted !== true &&
    record.status !== "TRASHED"
  );

  assert.deepEqual(activeCopies, [], "no active copy of a deleted system ID may remain visible");
});

test("restoring a system ID reactivates every stored record copy", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const systemId = `SYS-${suffix}`;
  const primaryId = `HS-${suffix}`;
  const duplicateId = `legacy-${suffix}`;
  const recordBase = {
    systemId,
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Đang xử lý",
    deleted: false,
    is_deleted: false
  };

  SystemDataAccess.saveRecord({ ...recordBase, id: primaryId, title: "Primary copy" } as any);
  SystemDataAccess.saveRecord({ ...recordBase, id: duplicateId, title: "Duplicate copy" } as any);
  await TrashService.softDelete(primaryId, "trash-test");

  await TrashService.restore(systemId, "trash-test");

  const copies = SystemDataAccess.getAllRecords(["litigation"]).filter((record: any) =>
    String(record.systemId) === systemId
  );
  assert.equal(copies.length, 2);
  assert.ok(copies.every((record: any) =>
    record.deleted !== true && record.is_deleted !== true && record.status !== "TRASHED"
  ));
  assert.equal(copies.find((record: any) => record.id === primaryId)?.title, "Primary copy");
  assert.equal(copies.find((record: any) => record.id === duplicateId)?.title, "Duplicate copy");
});

test("permanent delete resolves a changed trash-row ID through immutable systemId", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const systemId = `SYS-${suffix}`;
  const caseCode = `HS-${suffix}`;
  const record = {
    id: caseCode,
    masterId: caseCode,
    systemId,
    title: "Stable system identity fixture",
    client: "Fixture client",
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Đang xử lý",
    feeAmount: 0,
    deleted: false,
    is_deleted: false
  } as any;

  SystemDataAccess.saveRecord(record);
  db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)").run(caseCode, record.title, record.client, 0);
  await TrashService.softDelete(caseCode, "trash-test");

  const legacyRows = db.prepare("SELECT id, data FROM recycle_bin WHERE master_id = ? OR id = ?").all(caseCode, caseCode) as any[];
  for (const row of legacyRows) {
    const legacyData = JSON.parse(row.data);
    legacyData.systemId = caseCode;
    db.prepare("UPDATE recycle_bin SET systemId = ?, data = ? WHERE id = ?")
      .run(caseCode, JSON.stringify(legacyData), row.id);
  }
  db.prepare("UPDATE recycle_bin SET id = ?, originalId = ? WHERE id = ?")
    .run(`legacy-bin-${suffix}`, `old-${suffix}`, caseCode);

  const listed = await TrashService.listTrash();
  const item = listed.find(entry => entry.systemId === systemId);
  assert.ok(item, "trash listing should retain stable systemId");
  assert.equal(item?.id, systemId, "actions should use the immutable systemId");
  assert.equal(item?.data?.id, caseCode, "display data should retain the business case code");

  const restoredRecord = await TrashService.restore(systemId, "trash-test");
  assert.equal(restoredRecord.systemId, systemId, "restore must preserve the immutable systemId");
  await TrashService.softDelete(caseCode, "trash-test");
  const rowsAfterRetrashed = db.prepare("SELECT id, data FROM recycle_bin WHERE master_id = ? OR id = ?").all(caseCode, caseCode) as any[];
  for (const row of rowsAfterRetrashed) {
    const legacyData = JSON.parse(row.data);
    legacyData.systemId = caseCode;
    db.prepare("UPDATE recycle_bin SET systemId = ?, data = ? WHERE id = ?")
      .run(caseCode, JSON.stringify(legacyData), row.id);
  }
  db.prepare("UPDATE recycle_bin SET id = ?, originalId = ? WHERE id = ?")
    .run(`legacy-bin-${suffix}`, `old-${suffix}`, caseCode);

  const deleted = await TrashService.permanentDelete(systemId, "trash-test");
  assert.equal(deleted, true);
  assert.equal(SystemDataAccess.getRecordById(caseCode), null);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM cases WHERE id = ?").get(caseCode) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM recycle_bin WHERE systemId = ? OR id = ?").get(systemId, `legacy-bin-${suffix}`) as any).count, 0);
});

test("restore resolves a changed trash-row ID through the immutable systemId", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const systemId = `SYS-${suffix}`;
  const caseCode = `HS-${suffix}`;
  const record = {
    id: caseCode,
    masterId: caseCode,
    systemId,
    title: "Stable restore identity fixture",
    client: "Fixture client",
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Đang xử lý",
    feeAmount: 0,
    deleted: false,
    is_deleted: false
  } as any;

  SystemDataAccess.saveRecord(record);
  db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?) ").run(caseCode, record.title, record.client, 0);
  await TrashService.softDelete(caseCode, "trash-test");

  const legacyRows = db.prepare("SELECT id, data FROM recycle_bin WHERE master_id = ? OR id = ?").all(caseCode, caseCode) as any[];
  for (const [index, row] of legacyRows.entries()) {
    const legacyData = JSON.parse(row.data);
    legacyData.systemId = caseCode;
    legacyData.masterId = caseCode;
    const replacementId = `legacy-bin-${suffix}-${index}`;
    db.prepare("UPDATE recycle_bin SET id = ?, master_id = ?, masterId = ?, systemId = ?, data = ? WHERE id = ?")
      .run(replacementId, caseCode, caseCode, caseCode, JSON.stringify(legacyData), row.id);
  }

  const listed = await TrashService.listTrash();
  const item = listed.find(entry => entry.systemId === systemId);
  assert.ok(item, "trash listing should keep the immutable systemId for action selection");

  const restoredRecord = await TrashService.restore(systemId, "trash-test");
  assert.equal(restoredRecord.systemId, systemId, "restore must resolve a legacy row ID via systemId");
  assert.equal(restoredRecord.status, "Đang xử lý", "restore must restore the original business status");
  assert.equal(SystemDataAccess.getRecordById(caseCode)?.systemId, systemId);
});

test("restore does not create synthetic case IDs for a numeric systemId", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const systemId = `001${suffix.replace(/\D/g, "").slice(-6)}`;
  const caseCode = `DN-${suffix}`;
  const record = {
    id: caseCode,
    masterId: caseCode,
    systemId,
    title: "Numeric system identity fixture",
    client: "Fixture client",
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Tiếp nhận",
    feeAmount: 0,
    deleted: false,
    is_deleted: false
  } as any;

  SystemDataAccess.saveRecord(record);
  db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)").run(caseCode, record.title, record.client, 0);
  await TrashService.softDelete(caseCode, "trash-test");

  const rows = db.prepare("SELECT id FROM recycle_bin WHERE master_id = ? OR systemId = ?").all(caseCode, systemId) as any[];
  for (const [index, row] of rows.entries()) {
    db.prepare("UPDATE recycle_bin SET id = ? WHERE id = ?").run(`legacy-row-${suffix}-${index}`, row.id);
  }

  const restoredRecord = await TrashService.restore(systemId, "trash-test");

  assert.equal(restoredRecord.systemId, systemId);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM recycle_bin WHERE master_id = ? OR systemId = ?").get(caseCode, systemId) as any).count, 0);
  assert.deepEqual(
    (db.prepare("SELECT id FROM cases WHERE id LIKE ? ORDER BY id").all(`HS%${systemId}%`) as any[]).map(row => row.id),
    [],
    "restore must not insert generated HS-prefixed identities as separate cases"
  );
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM cases WHERE id = ?").get(systemId) as any).count, 0);
  assert.equal((db.prepare("SELECT is_deleted FROM cases WHERE id = ?").get(caseCode) as any)?.is_deleted, 0);
});

test("trash backfill does not duplicate a case already tracked by a legacy row ID", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const caseId = `HS-${suffix}`;
  const systemId = `SYS-${suffix}`;
  const legacyRowId = `legacy-row-${suffix}`;
  const deletedAt = new Date().toISOString();
  const record = {
    id: caseId,
    masterId: caseId,
    systemId,
    title: "Legacy trash backfill fixture",
    client: "Fixture client",
    status: "TRASHED",
    previousStatus: "Tiếp nhận",
    deleted: true,
    is_deleted: true,
    deletedAt,
    deleted_at: deletedAt
  };

  db.prepare("INSERT INTO cases (id, name, client, fee, is_deleted, deleted_at) VALUES (?, ?, ?, 0, 1, ?)")
    .run(caseId, record.title, record.client, deletedAt);
  db.prepare(`
    INSERT INTO recycle_bin (id, master_id, masterId, systemId, originalId, original_table, data, deleted_at)
    VALUES (?, ?, ?, ?, ?, 'cases', ?, ?)
  `).run(legacyRowId, caseId, caseId, systemId, caseId, JSON.stringify(record), deletedAt);

  await TrashService.syncAndBackfillTrash();

  const relatedRows = db.prepare("SELECT id FROM recycle_bin WHERE id IN (?, ?)").all(legacyRowId, caseId);
  assert.equal(relatedRows.length, 1, "backfill must recognize the case through the legacy row's stable identities");
  const listed = (await TrashService.listTrash()).filter(item => item.systemId === systemId || item.data?.systemId === systemId);
  assert.equal(listed.length, 1, "the same trashed record must render as one UI item");
});

test("automatic expiry purge removes case attachments and extracted text", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const caseId = `expired-case-${suffix}`;
  const fileId = `expired-file-${suffix}`;
  const uploadRoot = path.join(isolatedRoot, "expired-uploads");
  const filePath = path.join(uploadRoot, `${fileId}.txt`);
  mkdirSync(uploadRoot, { recursive: true });
  writeFileSync(filePath, "expired attachment");
  process.env.UPLOAD_DIR = uploadRoot;

  const expiredAt = new Date(testNow() - 31 * 24 * 60 * 60 * 1000).toISOString();
  const record = {
    id: caseId,
    systemId: caseId,
    title: "Expired case fixture",
    client: "Fixture client",
    status: "TRASHED",
    deleted: true,
    is_deleted: true,
    deletedAt: expiredAt,
    category: "tranh_tung"
  };
  SystemDataAccess.saveRecord(record);
  db.prepare("INSERT INTO cases (id, name, client, fee, is_deleted, deleted_at) VALUES (?, ?, ?, ?, 1, ?)")
    .run(caseId, record.title, record.client, 0, expiredAt);
  db.prepare("INSERT INTO recycle_bin (id, master_id, original_table, data, deleted_at) VALUES (?, ?, 'cases', ?, ?)")
    .run(caseId, caseId, JSON.stringify(record), expiredAt);
  db.prepare("INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?, ?, ?, ?, 1)")
    .run(fileId, caseId, `${fileId}.txt`, filePath);
  db.prepare("INSERT INTO case_text (file_id, content) VALUES (?, ?)").run(fileId, "extracted OCR fixture");

  const purgedCount = await TrashService.cleanupExpired(30);

  assert.ok(purgedCount > 0);
  assert.equal(existsSync(filePath), false, "expiry purge should remove attached file bytes");
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM files WHERE id = ?").get(fileId) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM case_text WHERE file_id = ?").get(fileId) as any).count, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM cases WHERE id = ?").get(caseId) as any).count, 0);
  assert.equal(SystemDataAccess.getRecordById(caseId), null);
});

test("permanent delete removes active legacy copies sharing a trashed system ID", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const systemId = `SYS-${suffix}`;
  const primaryId = `HS-${suffix}`;
  const activeCopyId = `legacy-${suffix}`;
  const unrelatedId = `unrelated-${suffix}`;

  const recordBase = {
    systemId,
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Đang xử lý",
    deleted: false,
    is_deleted: false
  };

  SystemDataAccess.saveRecord({ ...recordBase, id: primaryId, title: "Target record" } as any);
  db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, 0)")
    .run(primaryId, "Target record", "Fixture client");
  await TrashService.softDelete(primaryId, "trash-test");

  SystemDataAccess.saveRecord({ ...recordBase, id: activeCopyId, title: "Duplicate record copy" } as any);
  SystemDataAccess.saveRecord({
    ...recordBase,
    id: unrelatedId,
    systemId: `OTHER-${suffix}`,
    title: "Unrelated record"
  } as any);

  await TrashService.permanentDelete(systemId, "trash-test");

  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM erp_records WHERE id = ?").get(activeCopyId) as any).count,
    0,
    "the legacy mirror of an active duplicate must be removed"
  );
  assert.equal(SystemDataAccess.getRecordById(activeCopyId), null);
  assert.ok(SystemDataAccess.getRecordById(unrelatedId), "unrelated records must be preserved");
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM recycle_bin WHERE systemId = ?").get(systemId) as any).count,
    0
  );
});

test("permanent case deletion removes linked payment records and QR tokens only", async () => {
  const suffix = `${testNow()}-${Math.random().toString(16).slice(2)}`;
  const caseId = `purge-case-${suffix}`;
  const unrelatedCaseId = `keep-case-${suffix}`;
  const paymentId = `payment-${suffix}`;
  const unrelatedPaymentId = `keep-payment-${suffix}`;
  const scheduleId = `schedule-${suffix}`;
  const unrelatedScheduleId = `keep-schedule-${suffix}`;
  const paymentRef = `ref-${suffix}`;
  const qrToken = `qr-${suffix}`;

  for (const id of [caseId, unrelatedCaseId]) {
    SystemDataAccess.saveRecord({
      id,
      systemId: id,
      category: "tranh_tung",
      practice_area: "tranh_tung",
      title: id,
      status: "Đang xử lý",
      deleted: false,
      is_deleted: false
    } as any);
    db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, 0)")
      .run(id, id, "Fixture client");
  }

  await TrashService.softDelete(caseId, "trash-test");
  db.prepare("INSERT INTO payments (id, case_id, case_code) VALUES (?, ?, ?)")
    .run(paymentId, caseId, `HS-${suffix}`);
  db.prepare("INSERT INTO payments (id, case_id) VALUES (?, ?)")
    .run(unrelatedPaymentId, unrelatedCaseId);
  db.prepare(`
    INSERT INTO payment_schedules (id, payment_id, case_id, payment_ref, qr_token)
    VALUES (?, ?, ?, ?, ?)
  `).run(scheduleId, paymentId, caseId, paymentRef, qrToken);
  db.prepare("INSERT INTO payment_schedules (id, payment_id, case_id) VALUES (?, ?, ?)")
    .run(unrelatedScheduleId, unrelatedPaymentId, unrelatedCaseId);
  db.prepare("INSERT INTO payment_transactions (id, payment_ref, schedule_id, case_id) VALUES (?, ?, ?, ?)")
    .run(`transaction-${suffix}`, paymentRef, scheduleId, caseId);
  db.prepare("INSERT INTO payment_events (event_type, case_id, payment_ref) VALUES (?, ?, ?)")
    .run("payment.created", caseId, paymentRef);
  db.prepare("INSERT INTO case_qr_tokens (id, case_id, token) VALUES (?, ?, ?)")
    .run(`case-qr-${suffix}`, caseId, qrToken);

  await TrashService.permanentDelete(caseId, "trash-test");

  for (const [table, id] of [
    ["payments", paymentId],
    ["payment_schedules", scheduleId],
    ["payment_transactions", `transaction-${suffix}`],
    ["case_qr_tokens", `case-qr-${suffix}`]
  ]) {
    assert.equal(
      (db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE id = ?`).get(id) as any).count,
      0,
      `${table} linked to the deleted case must be removed`
    );
  }
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM payment_events WHERE case_id = ? OR payment_ref = ?")
      .get(caseId, paymentRef) as any).count,
    0,
    "payment events linked by case ID or payment reference must be removed"
  );
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM payments WHERE id = ?").get(unrelatedPaymentId) as any).count, 1);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM payment_schedules WHERE id = ?").get(unrelatedScheduleId) as any).count, 1);
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM audit_logs WHERE entityId = ?").get(caseId) as any).count,
    0,
    "case-specific audit entries must not retain the erased identifier"
  );
  const deletionAudit = db.prepare(`
    SELECT entityId, details FROM audit_logs
    WHERE action = 'PERMANENT_DELETE_CASE' AND performedBy = ? AND entityId = 'redacted'
    ORDER BY time DESC LIMIT 1
  `).get("trash-test") as { entityId: string; details: string } | undefined;
  assert.ok(deletionAudit, "the purge must retain a non-identifying audit event");
  assert.doesNotMatch(deletionAudit.details, new RegExp(caseId));
  assert.doesNotMatch(deletionAudit.details, /Fixture client/);
});