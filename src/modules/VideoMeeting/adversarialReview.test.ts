import assert from "node:assert/strict";
import test from "node:test";
import {
  getReviewCandidateGroup,
  getReviewCandidateGroups,
  getReviewRolePair,
  selectReviewAssignment,
} from "./adversarialReview";

const candidates = [
  { id: 1, name: "Người phụ trách", role: "lawyer", accountType: "INTERNAL" },
  { id: 2, name: "Luật sư A", role: "lawyer", accountType: "INTERNAL" },
  { id: 3, name: "Chuyên viên B", role: "specialist", accountType: "INTERNAL" },
  { id: 4, name: "Tài khoản ngoài", role: "partner", accountType: "EXTERNAL" },
];

test("maps litigation categories to the configured adversarial roles", () => {
  assert.deepEqual(getReviewRolePair("Hình sự"), {
    caseSide: "Người bào chữa/người bảo vệ",
    opposingSide: "Kiểm sát viên/Viện kiểm sát",
  });
  assert.deepEqual(getReviewRolePair("Dân sự"), {
    caseSide: "Người bảo vệ quyền và lợi ích hợp pháp cho nguyên đơn",
    opposingSide: "Người bảo vệ quyền và lợi ích hợp pháp cho bị đơn",
  });
  assert.equal(getReviewRolePair("Không tồn tại"), null);
});

test("selects a deterministic lead and support reviewer while excluding the owner and external accounts", () => {
  const assignment = selectReviewAssignment(candidates, 1, 1, () => 0);
  assert.deepEqual(assignment, {
    leadReviewer: candidates[1],
    supportReviewers: [candidates[2]],
  });
});

test("returns no assignment when the owner is the only eligible internal person", () => {
  assert.equal(selectReviewAssignment([candidates[0], candidates[3]], 1, 1, () => 0), null);
});

test("groups candidates by professional group", () => {
  assert.equal(getReviewCandidateGroup({ role: "lawyer", department: "Tranh tụng" }), "Luật sư");
  assert.equal(getReviewCandidateGroup({ role: "specialist", department: "Tư vấn" }), "Chuyên viên pháp lý");
  assert.equal(getReviewCandidateGroup({ role: "user", department: "Luật sư" }), "Luật sư");
  assert.equal(getReviewCandidateGroup({ role: "user", department: "Chuyên viên pháp lý" }), "Chuyên viên pháp lý");
  assert.equal(getReviewCandidateGroup({ role: "staff", department: "Nhân sự" }), "Nhân sự");
});

test("selects reviewers only from selected professional groups", () => {
  const assignment = selectReviewAssignment(
    [
      { id: 1, name: "Owner", role: "lawyer", group: "Luật sư" },
      { id: 2, name: "Lawyer", role: "lawyer", group: "Luật sư" },
      { id: 3, name: "Specialist", role: "specialist", group: "Chuyên viên pháp lý" },
    ],
    1,
    0,
    () => 0.99,
    ["Chuyên viên pháp lý"],
  );
  assert.equal(assignment?.leadReviewer.id, 3);
});

test("lists unique candidate groups in encounter order", () => {
  assert.deepEqual(
    getReviewCandidateGroups([
      { id: 1, name: "A", role: "lawyer", group: "Luật sư" },
      { id: 2, name: "B", role: "specialist", group: "Chuyên viên pháp lý" },
      { id: 3, name: "C", role: "lawyer", group: "Luật sư" },
    ]),
    ["Luật sư", "Chuyên viên pháp lý"],
  );
});
