import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldOpenCaseReceipt } from "./contractReceipt";

test("opens a receipt after saving a signed contract with a contract code", () => {
  assert.equal(shouldOpenCaseReceipt({
    contractDetails: { contractCode: "HD-001", contractStatus: "signed" },
  }), true);
});

test("does not open a receipt for unsigned or already-signed records", () => {
  assert.equal(shouldOpenCaseReceipt({
    contractId: "HD-001",
    contractDetails: { contractStatus: "unsigned" },
  }), false);
  assert.equal(shouldOpenCaseReceipt(
    { contractId: "HD-001", contractDetails: { contractStatus: "signed" } },
    { contractDetails: { contractStatus: "signed" } },
  ), false);
});

test("does not open a receipt without a contract identifier", () => {
  assert.equal(shouldOpenCaseReceipt({
    contractDetails: { contractStatus: "signed" },
  }), false);
});
