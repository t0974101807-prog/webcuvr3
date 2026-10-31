import assert from "node:assert/strict";
import test from "node:test";
import { createCaseReceiptDraft, restoreCaseReceiptDraft } from "./caseReceipt";

test("prefills case identity, practice area, client, receiver, and received documents", () => {
  const draft = createCaseReceiptDraft({
    id: "record-123",
    systemId: "HS-2026-014",
    title: "Tranh chấp hợp đồng",
    category: "Tranh tụng",
    caseDescription: "Yêu cầu giải quyết tranh chấp hợp đồng dịch vụ.",
    client: "Nguyễn Văn A",
    clientPhone: "0900000000",
    attachments: [{ name: "Hop-dong.pdf", type: "application/pdf" }],
  }, { name: "Luật sư B" }, new Date(2026, 9, 26, 9, 7));

  assert.equal(draft.caseCode, "HS-2026-014");
  assert.equal(draft.caseTitle, "Tranh chấp hợp đồng");
  assert.equal(draft.category, "Tranh tụng");
  assert.equal(draft.caseContent, "Yêu cầu giải quyết tranh chấp hợp đồng dịch vụ.");
  assert.equal(draft.clientName, "Nguyễn Văn A");
  assert.equal(draft.receivedBy, "Luật sư B");
  assert.equal(draft.receivedDate, "2026-10-26");
  assert.equal(draft.receivedTime, "09:07");
  assert.deepEqual(draft.documents, [{ name: "Hop-dong.pdf", type: "application/pdf", quantity: "1" }]);
});

test("uses the system record id when a legacy case has no formatted case code", () => {
  const draft = createCaseReceiptDraft({ id: "legacy-case-29", module: "Tư vấn" }, null, new Date(2026, 0, 2));

  assert.equal(draft.caseCode, "legacy-case-29");
  assert.equal(draft.category, "Tư vấn");
  assert.equal(draft.receivedBy, "");
  assert.deepEqual(draft.documents, []);
});

test("keeps case-bound fields sourced from the saved record", () => {
  const draft = createCaseReceiptDraft({
    code: "AD-2026-001",
    systemId: "different-system-id",
    practice_area: "Dân sự",
    category: "Tranh tụng",
    contractDetails: {
      requestContent: "Nội dung theo hợp đồng",
      attachments: [{ originalName: "Phu-luc.docx" }],
    },
  }, null);

  assert.equal(draft.caseCode, "AD-2026-001");
  assert.equal(draft.category, "Tranh tụng");
  assert.equal(draft.caseContent, "Nội dung theo hợp đồng");
  assert.equal(draft.documents[0].name, "Phu-luc.docx");
});

test("restores editable receipt fields without using stale case-bound values", () => {
  const draft = restoreCaseReceiptDraft({
    code: "AD-2026-001",
    category: "Dân sự",
    caseDescription: "Nội dung mới của hồ sơ",
    caseReceipt: {
      draft: {
        caseCode: "OLD-CODE",
        category: "Lĩnh vực cũ",
        caseContent: "Nội dung cũ",
        receivedDate: "2026-10-20",
        receivedTime: "14:30",
        receivedBy: "Nhân viên tiếp nhận",
        expectedReturnDate: "2026-11-01",
        expectedReturnTime: "09:00",
        notes: "Bản gốc",
        documents: [{ name: "Giấy ủy quyền", type: "Bản chính", quantity: 2 }],
      },
    },
  }, null, new Date(2026, 9, 26, 9, 7));

  assert.equal(draft.caseCode, "AD-2026-001");
  assert.equal(draft.category, "Dân sự");
  assert.equal(draft.caseContent, "Nội dung mới của hồ sơ");
  assert.equal(draft.receivedDate, "2026-10-20");
  assert.equal(draft.receivedTime, "14:30");
  assert.equal(draft.expectedReturnDate, "2026-11-01");
  assert.equal(draft.expectedReturnTime, "09:00");
  assert.equal(draft.notes, "Bản gốc");
  assert.deepEqual(draft.documents, [{ name: "Giấy ủy quyền", type: "Bản chính", quantity: "2" }]);
});
