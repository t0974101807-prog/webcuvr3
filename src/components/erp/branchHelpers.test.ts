import assert from "node:assert/strict";
import { test } from "node:test";
import { isUserInBranch, normalizeBranchName } from "./branchHelpers";

test("does not assign personnel with a missing branch to the headquarters", () => {
  assert.equal(normalizeBranchName(""), "");
  assert.equal(isUserInBranch("", "Trụ sở chính TP. Hồ Chí Minh"), false);
});

test("matches legacy branch names against canonical office names", () => {
  assert.equal(isUserInBranch("Hội sở Đà Nẵng", "Chi nhánh Đà Nẵng"), true);
});
