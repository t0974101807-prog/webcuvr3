import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCaseCode, getCanonicalCaseCode } from "./formatCaseCode";

test("preserves a canonical case code", () => {
  assert.equal(formatCaseCode("HS-2026-001"), "HS-2026-001");
  assert.equal(formatCaseCode("HS-2026-1000"), "HS-2026-1000");
});

test("preserves Vietnamese letters in case-code prefixes", () => {
  assert.equal(formatCaseCode("HNGĐ-2026-001"), "HNGĐ-2026-001");
  assert.equal(formatCaseCode("LĐ-2026-014"), "LĐ-2026-014");
});

test("does not fabricate a case code from an opaque system ID", () => {
  assert.equal(formatCaseCode("c6d9713e-4321-4abc-9def-0123456789ab"), "—");
});

test("does not turn a numeric contract identifier into a case code", () => {
  assert.equal(formatCaseCode("123456"), "—");
});

test("returns a neutral value when no case code exists", () => {
  assert.equal(formatCaseCode(undefined), "—");
});

test("normalizes legacy case code separators and spacing", () => {
  assert.equal(formatCaseCode("HS:2026- 001"), "HS-2026-001");
  assert.equal(formatCaseCode("ds 2026 014"), "DS-2026-014");
});

test("prefers an explicit case code over the system ID", () => {
  assert.equal(
    getCanonicalCaseCode({ id: "record-123", code: "DS-2026-014" }),
    "DS-2026-014"
  );
});

test("accepts a case code stored in the legacy ID field but rejects an opaque ID", () => {
  assert.equal(getCanonicalCaseCode({ id: "HS:2026- 015" }), "HS-2026-015");
  assert.equal(getCanonicalCaseCode({ id: "record-123" }), "—");
});

test("recovers a legacy case code stored in systemId while keeping it separate from a numeric ID", () => {
  assert.equal(
    getCanonicalCaseCode({ id: "098564539", systemId: "HS:2026- 0001" }),
    "HS-2026-0001",
  );
});
