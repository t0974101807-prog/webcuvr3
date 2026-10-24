import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveCaseIdentity } from "./caseIdentity";

test("resolves an edited case code through the stable system ID", () => {
  const record = { id: "record-key-1", systemId: "system-1", code: "DS-2026-009" };

  assert.deepEqual(resolveCaseIdentity([record], "system-1"), {
    status: "found",
    record
  });
});

test("resolves the current case code without using it as the internal key", () => {
  const record = { id: "record-key-1", systemId: "system-1", code: "DS-2026-009" };

  assert.deepEqual(resolveCaseIdentity([record], "DS-2026-009"), {
    status: "found",
    record
  });
});

test("matches legacy case-code separators and spacing", () => {
  const record = { id: "record-key-1", systemId: "system-1", code: "DS-2026-009" };

  assert.deepEqual(resolveCaseIdentity([record], "DS:2026- 009"), {
    status: "found",
    record
  });
});

test("prefers a system-ID match when it collides with another record's case code", () => {
  const systemIdMatch = { id: "record-1", systemId: "HS-2026-010", code: "DS-2026-009" };
  const caseCodeMatch = { id: "record-2", systemId: "system-2", code: "HS-2026-010" };

  assert.deepEqual(resolveCaseIdentity([caseCodeMatch, systemIdMatch], "HS-2026-010"), {
    status: "found",
    record: systemIdMatch
  });
});

test("reports ambiguous duplicate case codes instead of selecting a record", () => {
  const records = [
    { id: "record-1", systemId: "system-1", code: "HS-2026-010" },
    { id: "record-2", systemId: "system-2", code: "HS-2026-010" }
  ];

  assert.deepEqual(resolveCaseIdentity(records, "HS-2026-010"), { status: "ambiguous" });
});

test("reports missing identifiers explicitly", () => {
  assert.deepEqual(resolveCaseIdentity([], "missing"), { status: "not_found" });
});

test("does not treat a missing case-code field as a match for an opaque identifier", () => {
  const record = { id: "record-key-1", systemId: "system-1" };

  assert.deepEqual(resolveCaseIdentity([record], "opaque-reference"), { status: "not_found" });
});
