import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findUniqueQaStaff,
  getQaEvaluationReadScope,
  getQaEvaluationSyncDisposition,
} from "../../utils/qualityAssurance";

test("quality reviewers can read all evaluations", () => {
  for (const role of ["admin", "director", "deputyDirector", "controller", "prosecutor", "QC"]) {
    assert.deepEqual(getQaEvaluationReadScope(role, "17"), { kind: "all" });
  }
});

test("employees are scoped to their authenticated user ID", () => {
  assert.deepEqual(getQaEvaluationReadScope("consultant", 17), {
    kind: "own",
    userId: "17",
  });
});

test("unknown users without a stable ID are denied evaluation reads", () => {
  assert.equal(getQaEvaluationReadScope("consultant", undefined), null);
});

test("resolves a staff name only when it uniquely identifies a user", () => {
  const staff = { id: 17, name: "Nguyễn Văn An" };
  assert.equal(findUniqueQaStaff("  NGUYỄN VĂN AN ", [staff]), staff);
  assert.equal(
    findUniqueQaStaff("Nguyễn Văn An", [staff, { id: 18, name: "nguyễn văn an" }]),
    null,
  );
});

test("defers forbidden QA syncs without treating them as success or retry failures", () => {
  assert.equal(getQaEvaluationSyncDisposition(403), "defer");
  assert.equal(getQaEvaluationSyncDisposition(401), "defer");
  assert.equal(getQaEvaluationSyncDisposition(201), "success");
  assert.equal(getQaEvaluationSyncDisposition(503), "retry");
});
