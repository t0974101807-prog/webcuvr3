import assert from "node:assert/strict";
import { test } from "node:test";
import { findIdentityCandidate } from "./identityReconciliation";

test("finds matching CCCD and reports differences without overwriting system values", () => {
  const records = [{
    id: "case-1",
    clientName: "NGUYỄN VĂN AN",
    clientIdCard: "012345678901",
    clientDob: "01/02/1990",
  }];
  const result = findIdentityCandidate({
    name: "NGUYEN VAN AN",
    idNumber: "012345678901",
    dob: "02/01/1990",
  }, records);

  assert.ok(result);
  assert.equal(result.record.id, "case-1");
  assert.deepEqual(result.differences.map(item => item.field), ["dob"]);
  assert.equal(records[0].clientDob, "01/02/1990");
});

test("does not match unrelated records based only on partial identity data", () => {
  const result = findIdentityCandidate(
    { name: "Nguyen Van A", idNumber: "", dob: "" },
    [{ id: "case-1", clientName: "Nguyễn Văn An", clientIdCard: "012345678901" }],
  );
  assert.equal(result, null);
});

test("does not flag matching name and date of birth as a discrepancy", () => {
  const result = findIdentityCandidate(
    { name: "Nguyen Van An", dob: "01/02/1990" },
    [{ id: "case-1", clientName: "NGUYỄN VĂN AN", clientDob: "01/02/1990" }],
  );
  assert.equal(result, null);
});

test("normalizes OCR and stored date-of-birth formats before comparison", () => {
  const result = findIdentityCandidate(
    { name: "Nguyen Van An", dob: "01/02/1990", idNumber: "012345678901" },
    [{ id: "case-1", clientName: "Nguyễn Văn An", clientDob: "1990-02-01", clientIdCard: "012345678901" }],
  );
  assert.equal(result, null);
});
