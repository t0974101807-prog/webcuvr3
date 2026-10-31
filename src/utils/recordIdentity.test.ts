import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveRecordIdentityForSave } from "./recordIdentity";

test("uses one canonical ID for a new record before attachments are uploaded", () => {
  const identity = resolveRecordIdentityForSave(
    [],
    null,
    undefined,
    () => "1234567890",
  );

  assert.deepEqual(identity, { id: "1234567890", systemId: "1234567890" });
});

test("preserves an existing record ID while repairing a missing canonical system ID", () => {
  const identity = resolveRecordIdentityForSave(
    [{ id: "legacy-record-id" }],
    { id: "legacy-record-id" },
    undefined,
    () => "1234567890",
  );

  assert.deepEqual(identity, { id: "legacy-record-id", systemId: "1234567890" });
});

test("preserves an existing canonical identity", () => {
  const identity = resolveRecordIdentityForSave(
    [{ id: "1234567890", systemId: "1234567890" }],
    { id: "1234567890", systemId: "1234567890" },
    undefined,
    () => "0987654321",
  );

  assert.deepEqual(identity, { id: "1234567890", systemId: "1234567890" });
});

test("ignores an invalid requested system ID and creates a canonical one", () => {
  const identity = resolveRecordIdentityForSave(
    [],
    null,
    "record-123",
    () => "1234567890",
  );

  assert.deepEqual(identity, { id: "1234567890", systemId: "1234567890" });
});

test("replaces a requested system ID that is already assigned to another record", () => {
  const identity = resolveRecordIdentityForSave(
    [{ id: "1234567890", systemId: "1234567890" }],
    null,
    "1234567890",
    () => "0987654321",
  );

  assert.deepEqual(identity, { id: "0987654321", systemId: "0987654321" });
});
