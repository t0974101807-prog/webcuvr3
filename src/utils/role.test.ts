import assert from "node:assert/strict";
import { test } from "node:test";
import { mapRoleToDb } from "./role";

test("maps Vietnamese HR titles to the dedicated HR role", () => {
  assert.equal(mapRoleToDb("hr_admin"), "hr_admin");
  assert.equal(mapRoleToDb("HR Admin"), "hr_admin");
  assert.equal(mapRoleToDb("Hành chính nhân sự"), "hr_admin");
  assert.equal(mapRoleToDb("Hành chính - Nhân sự"), "hr_admin");
});