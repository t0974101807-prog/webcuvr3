import assert from "node:assert/strict";
import { test } from "node:test";
import { createUniqueSystemId, dedupeRecordsById, getRecordBusinessDomain, normalizeRecordIdentity } from "./recordHelpers";

test("normalizes a legacy numeric record ID into the preferred system ID", () => {
  const record = normalizeRecordIdentity({
    id: "0098564539",
    systemId: "HS-2026-0001",
    title: "Hồ sơ tranh tụng",
  });

  assert.equal(record.systemId, "0098564539");
  assert.equal(record.code, "HS-2026-0001");
  assert.equal(record.id, "0098564539");
});

test("prefers an already numeric system ID over the record ID", () => {
  const record = normalizeRecordIdentity({
    id: "record-key",
    systemId: "0098564539",
    code: "HS-2026-0001",
  });

  assert.equal(record.systemId, "0098564539");
  assert.equal(record.code, "HS-2026-0001");
});

test("does not treat a legacy nine-digit value as a canonical system ID", () => {
  const record = normalizeRecordIdentity({
    id: "098564539",
    systemId: "HS-2026-0001",
  });

  assert.equal(record.systemId, "HS-2026-0001");
  assert.equal(record.code, "HS-2026-0001");
});

test("generates a unique ten-digit system ID and retries collisions", () => {
  const candidates = ["0000000042", "0098564539"];
  const systemId = createUniqueSystemId(
    [{ id: "0000000042" }, { systemId: "HS-2026-0001" }],
    () => candidates.shift()!,
  );

  assert.equal(systemId, "0098564539");
});

test("does not merge records that share a display code but have distinct system IDs", () => {
  const records = dedupeRecordsById([
    { id: "record-a", systemId: "0000000001", code: "HS-2026-001", contractId: "contract-a" },
    { id: "record-b", systemId: "0000000002", code: "HS-2026-001", contractId: "contract-a" },
  ]);

  assert.equal(records.length, 2);
});

test("deduplicates a changed display code using the stable system ID", () => {
  const records = dedupeRecordsById([
    { id: "record-a", systemId: "0000000001", code: "HS-2026-001" },
    { id: "record-a", systemId: "0000000001", code: "HS-2026-009" },
  ]);

  assert.equal(records.length, 1);
});

test("classifies a record from its module metadata, not words in its content", () => {
  assert.equal(
    getRecordBusinessDomain({
      practice_area: "tranh_tung",
      category: "Hình sự",
      title: "Tư vấn nội bộ về hợp đồng doanh nghiệp",
      description: "Có nội dung hòa giải và đại diện khách hàng",
    }),
    "litigation",
  );
});

test("maps explicit business module aliases to one legal domain", () => {
  assert.equal(getRecordBusinessDomain({ module: "tu_van" }), "consultation");
  assert.equal(getRecordBusinessDomain({ domain: "representation" }), "representation");
  assert.equal(getRecordBusinessDomain({ practice_area: "phap_che_noi_bo" }), "compliance");
  assert.equal(getRecordBusinessDomain({ category: "Trọng tài" }), "arbitration");
});
