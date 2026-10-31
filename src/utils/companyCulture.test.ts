import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_COMPANY_CULTURE,
  normalizeCompanyCulture,
  toPublicCompanyCulture,
  validateCompanyCultureWorkflow,
} from "./companyCulture";

test("default company culture has 12 public sections, six values, 30 draft policies, and 20 forms", () => {
  const culture = normalizeCompanyCulture(DEFAULT_COMPANY_CULTURE);

  assert.equal(culture.sections.length, 12);
  assert.equal(culture.values.length, 6);
  assert.equal(culture.policies.length, 30);
  assert.equal(culture.forms.length, 20);
  assert.ok(culture.policies.every(policy => policy.status === "draft"));
  assert.ok(culture.forms.every(form => form.status === "draft"));
  assert.ok([...culture.policies, ...culture.forms].every(item => !item.owner && !item.reviewer));
  assert.ok(culture.policies.slice(0, 10).every(policy => policy.content.length > 500));
  assert.ok(culture.policies.slice(10).every(policy => policy.content.length > 200));
  assert.deepEqual(culture.policies.map(policy => policy.code), Array.from({ length: 30 }, (_, index) => `VH-${String(index + 1).padStart(2, "0")}`));
  assert.deepEqual(culture.forms.map(form => form.code), Array.from({ length: 20 }, (_, index) => `BM-${String(index + 1).padStart(2, "0")}`));
  assert.equal(culture.policies[13].title, "Sử dụng AI và công nghệ");
  assert.equal(culture.policies[14].title, "Bảo mật và xử lý sự cố");
  assert.ok(culture.policies[7].content.includes("chất lượng/kết quả 35%"));
  assert.ok(culture.policies[29].content.includes("tích hợp Legal OS"));
  assert.ok(culture.forms[13].fields.some(field => field.includes("Công cụ AI")));
});

test("legacy ten-policy and ten-form records are extended without overwriting existing drafts", () => {
  const legacy = normalizeCompanyCulture({
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.slice(0, 10).map((policy, index) => ({
      ...policy,
      title: index === 0 ? "Tên chính sách đã tùy chỉnh" : policy.title,
    })),
    forms: DEFAULT_COMPANY_CULTURE.forms.slice(0, 10),
  });

  assert.equal(legacy.policies.length, 30);
  assert.equal(legacy.policies[0].title, "Tên chính sách đã tùy chỉnh");
  assert.ok(legacy.policies[0].content.includes("PHỤ LỤC DỰ THẢO: Nội quy lao động và sổ tay nhân sự"));
  assert.equal(legacy.policies[10].code, "VH-11");
  assert.equal(legacy.forms.length, 20);
  assert.equal(legacy.forms[10].code, "BM-11");
});

test("public culture includes only published sections and never includes internal policies", () => {
  const culture = normalizeCompanyCulture({
    ...DEFAULT_COMPANY_CULTURE,
    sections: DEFAULT_COMPANY_CULTURE.sections.map((section, index) => ({
      ...section,
      published: index === 1,
    })),
    policies: DEFAULT_COMPANY_CULTURE.policies.map(policy => ({
      ...policy,
      content: "Confidential internal draft",
    })),
    forms: DEFAULT_COMPANY_CULTURE.forms.map(form => ({
      ...form,
      purpose: "Confidential internal template",
    })),
  });

  const payload = toPublicCompanyCulture(culture);
  assert.deepEqual(Object.keys(payload).sort(), ["sections", "subtitle", "title", "values"]);
  assert.deepEqual(payload.sections.map(section => section.id), [culture.sections[1].id]);
  assert.equal(JSON.stringify(payload).includes("Confidential internal draft"), false);
  assert.equal(JSON.stringify(payload).includes("Confidential internal template"), false);
});

test("default public content stays high-level and contains no internal operational details", () => {
  const payload = toPublicCompanyCulture(normalizeCompanyCulture(DEFAULT_COMPANY_CULTURE));
  const publicCopy = payload.sections
    .map(section => `${section.summary}\n${section.content}\n${section.highlight}`)
    .join("\n")
    .toLocaleLowerCase("vi");

  for (const internalTerm of ["quy trình", "phân công", "lương", "thưởng", "chi phí", "tiến độ", "bàn giao", "hồ sơ", "sự cố", "phê duyệt", "dữ liệu"]) {
    assert.equal(publicCopy.includes(internalTerm), false, `Public content contains internal term: ${internalTerm}`);
  }
});

test("normalization rejects duplicate public slugs and invalid policy codes", () => {
  const duplicateSlug = {
    ...DEFAULT_COMPANY_CULTURE,
    sections: DEFAULT_COMPANY_CULTURE.sections.map(section => ({ ...section })),
  };
  duplicateSlug.sections[1].slug = duplicateSlug.sections[0].slug;
  assert.throws(() => normalizeCompanyCulture(duplicateSlug), /phải là duy nhất/);

  const invalidPolicyCode = {
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.map(policy => ({ ...policy })),
  };
  invalidPolicyCode.policies[0].code = "VH-10";
  assert.throws(() => normalizeCompanyCulture(invalidPolicyCode), /đủ và đúng thứ tự/);

  const invalidFormCode = {
    ...DEFAULT_COMPANY_CULTURE,
    forms: DEFAULT_COMPANY_CULTURE.forms.map(form => ({ ...form })),
  };
  invalidFormCode.forms[0].code = "BM-10";
  assert.throws(() => normalizeCompanyCulture(invalidFormCode), /đủ và đúng thứ tự/);
});

test("policy and form approvals require review and effective-date metadata", () => {
  const incompleteApproval = {
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.map((policy, index) => index === 0
      ? { ...policy, status: "approved" as const, owner: "Chủ trì", reviewer: "Người rà soát" }
      : { ...policy }),
  };
  assert.throws(() => normalizeCompanyCulture(incompleteApproval), /người phê duyệt và ngày phê duyệt/);
  const invalidApprovalDate = {
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.map((policy, index) => index === 0
      ? { ...policy, status: "approved" as const, owner: "Chủ trì", reviewer: "Người rà soát", approver: "Director", approvalDate: "2026-02-30" }
      : { ...policy }),
  };
  assert.throws(() => normalizeCompanyCulture(invalidApprovalDate), /định dạng YYYY-MM-DD/);

  const incompleteReview = {
    ...DEFAULT_COMPANY_CULTURE,
    forms: DEFAULT_COMPANY_CULTURE.forms.map((form, index) => index === 0
      ? { ...form, status: "review" as const, owner: "Chủ trì" }
      : { ...form }),
  };
  assert.throws(() => normalizeCompanyCulture(incompleteReview), /người rà soát/);

  const missingOwner = {
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.map((policy, index) => index === 0
      ? { ...policy, status: "review" as const, reviewer: "Người rà soát" }
      : { ...policy }),
  };
  assert.throws(() => normalizeCompanyCulture(missingOwner), /người phụ trách/);
  const formMissingOwner = {
    ...DEFAULT_COMPANY_CULTURE,
    forms: DEFAULT_COMPANY_CULTURE.forms.map((form, index) => index === 0
      ? { ...form, status: "review" as const, reviewer: "Người rà soát" }
      : { ...form }),
  };
  assert.throws(() => normalizeCompanyCulture(formMissingOwner), /người phụ trách/);

  const effectivePolicy = {
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.map((policy, index) => index === 0
      ? { ...policy, status: "effective" as const, owner: "Chủ trì", reviewer: "Người rà soát", approver: "Giám đốc", approvalDate: "2026-04-01", effectiveDate: "2026-04-15" }
      : { ...policy }),
  };
  assert.equal(normalizeCompanyCulture(effectivePolicy).policies[0].status, "effective");

  const approvedPolicyWithEffectiveDate = {
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.map((policy, index) => index === 0
      ? { ...policy, status: "approved" as const, owner: "Chủ trì", reviewer: "Người rà soát", approver: "Giám đốc", approvalDate: "2026-04-01", effectiveDate: "2026-04-15" }
      : { ...policy }),
  };
  assert.throws(() => normalizeCompanyCulture(approvedPolicyWithEffectiveDate), /chỉ được có ngày hiệu lực/);

  const effectiveBeforeApproval = {
    ...DEFAULT_COMPANY_CULTURE,
    policies: DEFAULT_COMPANY_CULTURE.policies.map((policy, index) => index === 0
      ? { ...policy, status: "effective" as const, owner: "Chủ trì", reviewer: "Người rà soát", approver: "Giám đốc", approvalDate: "2026-04-15", effectiveDate: "2026-04-01" }
      : { ...policy }),
  };
  assert.throws(() => normalizeCompanyCulture(effectiveBeforeApproval), /không thể trước ngày phê duyệt/);
});

test("policy approval follows review stages and approved content changes return to review", () => {
  const previous = normalizeCompanyCulture(DEFAULT_COMPANY_CULTURE);
  const skippedReview = normalizeCompanyCulture({
    ...previous,
    policies: previous.policies.map((policy, index) => index === 0
      ? { ...policy, status: "approved" as const, owner: "Owner", reviewer: "Reviewer", approver: "Director", approvalDate: "2026-10-26" }
      : { ...policy }),
  });
  assert.throws(() => validateCompanyCultureWorkflow(previous, skippedReview), /chuyển lần lượt/);

  const approved = normalizeCompanyCulture({
    ...previous,
    policies: previous.policies.map((policy, index) => index === 0
      ? { ...policy, status: "review" as const, owner: "Owner", reviewer: "Reviewer" }
      : { ...policy }),
  });
  const approvedNext = normalizeCompanyCulture({
    ...approved,
    policies: approved.policies.map((policy, index) => index === 0
      ? { ...policy, status: "approved" as const, approver: "Director", approvalDate: "2026-10-26" }
      : { ...policy }),
  });
  validateCompanyCultureWorkflow(approved, approvedNext);

  const editedWithoutReview = normalizeCompanyCulture({
    ...approvedNext,
    policies: approvedNext.policies.map((policy, index) => index === 0
      ? { ...policy, content: "Updated policy draft." }
      : { ...policy }),
  });
  assert.throws(() => validateCompanyCultureWorkflow(approvedNext, editedWithoutReview), /thay đổi nội dung phải chuyển lại/);

  const versionNotChanged = normalizeCompanyCulture({
    ...editedWithoutReview,
    policies: editedWithoutReview.policies.map((policy, index) => index === 0
      ? { ...policy, status: "review" as const, reviewer: "Reviewer", approver: "", approvalDate: "" }
      : { ...policy }),
  });
  assert.throws(() => validateCompanyCultureWorkflow(approvedNext, versionNotChanged), /cần tăng phiên bản/);

  const returnedToReview = normalizeCompanyCulture({
    ...versionNotChanged,
    policies: versionNotChanged.policies.map((policy, index) => index === 0
      ? { ...policy, version: "0.2" }
      : { ...policy }),
  });
  validateCompanyCultureWorkflow(approvedNext, returnedToReview);

  const effective = normalizeCompanyCulture({
    ...approvedNext,
    policies: approvedNext.policies.map((policy, index) => index === 0
      ? { ...policy, status: "effective" as const, effectiveDate: "2026-10-27" }
      : { ...policy }),
  });
  const editedWhilePromoting = normalizeCompanyCulture({
    ...effective,
    policies: effective.policies.map((policy, index) => index === 0
      ? { ...policy, status: "approved" as const, content: "Changed after approval.", effectiveDate: "" }
      : { ...policy }),
  });
  assert.throws(() => validateCompanyCultureWorkflow(effective, editedWhilePromoting), /thay đổi nội dung phải chuyển lại trạng thái rà soát/);

  const editedEffective = normalizeCompanyCulture({
    ...effective,
    policies: effective.policies.map((policy, index) => index === 0
      ? { ...policy, content: "Changed while effective." }
      : { ...policy }),
  });
  assert.throws(() => validateCompanyCultureWorkflow(effective, editedEffective), /thay đổi nội dung phải chuyển lại trạng thái rà soát/);

  const editedAndReturnedToReview = normalizeCompanyCulture({
    ...effective,
    policies: effective.policies.map((policy, index) => index === 0
      ? { ...policy, status: "review" as const, reviewer: "Reviewer", approver: "", approvalDate: "", effectiveDate: "", content: "Updated policy.", version: "0.2" }
      : { ...policy }),
  });
  validateCompanyCultureWorkflow(effective, editedAndReturnedToReview);

  const effectiveForm = normalizeCompanyCulture({
    ...approvedNext,
    forms: approvedNext.forms.map((form, index) => index === 0
      ? { ...form, status: "effective" as const, owner: "Owner", reviewer: "Reviewer", approver: "Director", approvalDate: "2026-10-26", effectiveDate: "2026-10-27" }
      : { ...form }),
  });
  const editedEffectiveForm = normalizeCompanyCulture({
    ...effectiveForm,
    forms: effectiveForm.forms.map((form, index) => index === 0
      ? { ...form, status: "approved" as const, purpose: "Changed after approval.", effectiveDate: "" }
      : { ...form }),
  });
  assert.throws(() => validateCompanyCultureWorkflow(effectiveForm, editedEffectiveForm), /thay đổi nội dung phải chuyển lại trạng thái rà soát/);
});
