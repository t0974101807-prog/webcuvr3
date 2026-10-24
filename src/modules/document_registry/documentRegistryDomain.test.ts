import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DOCUMENT_REGISTRY_TYPE_SEEDS,
  formatDocumentNumber,
  getNumberingYear,
  normalizeDocumentTypeCode,
  sortDocumentTypesAlphabetically,
} from "./documentRegistryDomain";

test("numbers documents with a shared sequence display format", () => {
  assert.equal(formatDocumentNumber(1, 2026, "BBGHI"), "0001/2026/BBGHI-ADL");
  assert.equal(formatDocumentNumber(10000, 2026, "HGUQ"), "10000/2026/HGUQ-ADL");
});

test("uses the Asia/Ho_Chi_Minh year at UTC year boundaries", () => {
  assert.equal(getNumberingYear(new Date("2025-12-31T17:00:00.000Z")), 2026);
  assert.equal(getNumberingYear(new Date("2026-12-31T16:59:59.000Z")), 2026);
});

test("normalizes approved document type codes and rejects invalid codes", () => {
  assert.equal(normalizeDocumentTypeCode("  hddvpl  "), "HDDVPL");
  assert.throws(() => normalizeDocumentTypeCode("HĐ-DV"), /mã viết tắt/i);
  assert.throws(() => normalizeDocumentTypeCode(""), /mã viết tắt/i);
});

test("seeds each document type once and leaves suggested codes pending approval", () => {
  assert.equal(DOCUMENT_REGISTRY_TYPE_SEEDS.length, 31);
  assert.equal(new Set(DOCUMENT_REGISTRY_TYPE_SEEDS.map(({ id }) => id)).size, 31);
  assert.equal(new Set(DOCUMENT_REGISTRY_TYPE_SEEDS.map(({ name }) => name)).size, 31);
  assert.ok(DOCUMENT_REGISTRY_TYPE_SEEDS.every(({ code }) => !code || /^[A-Z0-9-]+$/.test(code)));
});

test("sorts document types in Vietnamese alphabetical order without mutating the source", () => {
  const types = [
    { id: "rules", name: "Quy chế" },
    { id: "incoming", name: "Công văn đến" },
    { id: "charter", name: "Điều lệ" },
    { id: "appeal", name: "Đơn khởi kiện" },
    { id: "contract", name: "Hợp đồng" },
  ];

  const sorted = sortDocumentTypesAlphabetically(types);

  assert.deepEqual(sorted.map(type => type.name), [
    "Công văn đến",
    "Điều lệ",
    "Đơn khởi kiện",
    "Hợp đồng",
    "Quy chế",
  ]);
  assert.deepEqual(types.map(type => type.id), ["rules", "incoming", "charter", "appeal", "contract"]);
});
