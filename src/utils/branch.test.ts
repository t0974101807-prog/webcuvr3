import assert from "node:assert/strict";
import { test } from "node:test";
import { CANONICAL_BRANCHES, normalizeBranchName, normalizeRecordBranch } from "./branch";

test("keeps branch names aligned with the canonical office list", () => {
  assert.equal(CANONICAL_BRANCHES[0], "Trụ sở chính TP. Hồ Chí Minh");
  assert.equal(normalizeBranchName("Trụ sở chính"), CANONICAL_BRANCHES[0]);
  assert.equal(normalizeBranchName("Hội sở Đà Nẵng"), "Chi nhánh Đà Nẵng");
  assert.equal(normalizeBranchName("Đà Nẵng"), "Chi nhánh Đà Nẵng");
});

test("preserves already canonical branch names and unknown legacy values", () => {
  assert.equal(normalizeBranchName("Chi nhánh Cần Thơ"), "Chi nhánh Cần Thơ");
  assert.equal(normalizeBranchName("Văn phòng thử nghiệm"), "Văn phòng thử nghiệm");
  assert.equal(normalizeBranchName(null), "");
});

test("normalizes record branch names without assigning an unassigned record", () => {
  assert.deepEqual(normalizeRecordBranch({ id: "1", branch: "Hội sở Đà Nẵng" }), {
    id: "1",
    branch: "Chi nhánh Đà Nẵng",
  });
  assert.deepEqual(normalizeRecordBranch({ id: "2", branch: "" }), {
    id: "2",
    branch: "",
  });
});
