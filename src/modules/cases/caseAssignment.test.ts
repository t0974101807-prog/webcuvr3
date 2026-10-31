import assert from "node:assert/strict";
import test from "node:test";
import {
  orderCasesForAssignment,
  planRoleAssignments,
  type AssignmentStaff,
} from "./caseAssignment";

const lawyers: AssignmentStaff[] = [
  { id: 1, username: "lawyer-a", name: "Luật sư A", practice_areas: "tranh_tung" },
  { id: 2, username: "lawyer-b", name: "Luật sư B", practice_areas: "tranh tụng, tư vấn" },
];

test("area assignment matches practice areas and rotates evenly", () => {
  const nextUserByScope = new Map<string, string>();
  const assignments = planRoleAssignments(
    Array.from({ length: 4 }, (_, index) => ({ id: `case-${index}`, category: "Tranh tụng" })),
    lawyers,
    "area",
    "lawyer",
    nextUserByScope,
    new Map(),
    () => 0,
  );

  assert.deepEqual(assignments.map((item) => item.staff.id), [1, 2, 1, 2]);
  assert.equal(assignments.some((item) => item.areaFallback), false);
});

test("area assignment falls back to the full pool when nobody matches", () => {
  const assignments = planRoleAssignments(
    [{ id: "case-1", category: "Trọng tài" }],
    lawyers,
    "area",
    "lawyer",
    new Map(),
    new Map(),
    () => 0,
  );
  assert.equal(assignments[0].staff.id, 1);
  assert.equal(assignments[0].areaFallback, true);
});

test("area rotation starts with a least-loaded staff member", () => {
  const assignments = planRoleAssignments(
    [{ id: "case-1", category: "Tranh tụng" }],
    lawyers,
    "area",
    "lawyer",
    new Map(),
    new Map([["Luật sư A", 6], ["Luật sư B", 2]]),
    () => 0,
  );
  assert.equal(assignments[0].staff.id, 2);
});

test("random assignment uses the supplied random choice", () => {
  const assignments = planRoleAssignments(
    [{ id: "case-1", category: "Trọng tài" }],
    lawyers,
    "random",
    "lawyer",
    new Map(),
    new Map(),
    (maximum) => maximum - 1,
  );
  assert.equal(assignments[0].staff.id, 2);
  assert.equal(assignments[0].areaFallback, false);
});

test("case ordering groups practice areas or shuffles without mutating input", () => {
  const input = [
    { id: "c", category: "Tư vấn" },
    { id: "a", category: "Tranh tụng" },
    { id: "b", category: "Tranh tụng" },
  ];
  const byArea = orderCasesForAssignment(input, "area", () => 0);
  assert.deepEqual(byArea.map((item) => item.id), ["a", "b", "c"]);
  assert.deepEqual(input.map((item) => item.id), ["c", "a", "b"]);
  const shuffled = orderCasesForAssignment(input, "random", () => 0);
  assert.deepEqual(shuffled.map((item) => item.id), ["a", "b", "c"]);
});
