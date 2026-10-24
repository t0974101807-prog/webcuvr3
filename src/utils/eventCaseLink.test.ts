import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveEventCaseLink } from "./eventCaseLink";

const record = {
  id: "record-key",
  systemId: "system-1",
  code: "HS:2026- 001",
};

test("normalizes the event case code and persists the record's stable system ID", () => {
  assert.deepEqual(
    resolveEventCaseLink([record], {
      caseId: "record-key",
      caseCode: "HS-2026-001",
    }),
    { status: "linked", caseId: "system-1", caseCode: "HS-2026-001" },
  );
});

test("resolves a legacy case-code-only event to its stable system ID", () => {
  assert.deepEqual(
    resolveEventCaseLink([record], { case_code: "hs 2026 001" }),
    { status: "linked", caseId: "system-1", caseCode: "HS-2026-001" },
  );
});

test("preserves an unavailable record ID without inventing a case code", () => {
  assert.deepEqual(
    resolveEventCaseLink([], { caseId: "system-1" }),
    { status: "linked", caseId: "system-1", caseCode: "" },
  );
});

test("rejects conflicting case IDs and codes", () => {
  assert.deepEqual(
    resolveEventCaseLink(
      [record, { id: "record-key-2", systemId: "system-2", code: "DS-2026-014" }],
      { caseId: "system-1", caseCode: "DS-2026-014" },
    ),
    { status: "mismatch" },
  );
});

test("rejects an unavailable case ID paired with another known case code", () => {
  assert.deepEqual(
    resolveEventCaseLink(
      [record],
      { caseId: "unknown-system-id", caseCode: "HS-2026-001" },
    ),
    { status: "mismatch" },
  );
});

test("rejects a known ID paired with a code belonging to another record with no code", () => {
  assert.deepEqual(
    resolveEventCaseLink(
      [
        { id: "record-no-code", systemId: "system-no-code" },
        record,
      ],
      { caseId: "system-no-code", caseCode: "HS-2026-001" },
    ),
    { status: "mismatch" },
  );
});

test("does not accept an ambiguous code when the selected record has no code to verify it", () => {
  assert.deepEqual(
    resolveEventCaseLink(
      [
        { id: "record-no-code", systemId: "system-no-code" },
        record,
        { id: "record-duplicate", systemId: "system-duplicate", code: "HS-2026-001" },
      ],
      { caseId: "system-no-code", caseCode: "HS-2026-001" },
    ),
    { status: "ambiguous" },
  );
});

test("does not resolve an opaque case ID through records without case codes", () => {
  assert.deepEqual(
    resolveEventCaseLink([{ id: "record-key", systemId: "system-1" }], { caseId: "opaque-reference" }),
    { status: "linked", caseId: "opaque-reference", caseCode: "" },
  );
});

test("reports ambiguous legacy case codes instead of linking an arbitrary record", () => {
  assert.deepEqual(
    resolveEventCaseLink(
      [
        record,
        { id: "record-key-2", systemId: "system-2", code: "HS-2026-001" },
      ],
      { caseCode: "HS-2026-001" },
    ),
    { status: "ambiguous" },
  );
});

test("rejects opaque values as event case codes", () => {
  assert.deepEqual(
    resolveEventCaseLink([], { caseCode: "system-1" }),
    { status: "invalid" },
  );
});

test("rejects a case code that cannot be tied to a stable record ID", () => {
  assert.deepEqual(
    resolveEventCaseLink([], { caseCode: "HS-2026-001" }),
    { status: "invalid" },
  );
});
