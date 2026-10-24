import assert from "node:assert/strict";
import { test } from "node:test";
import { uploadRecordAttachment } from "./recordAttachments";

test("uploads attachment bytes against the record and returns a server URL", async () => {
  let requestedEndpoint = "";
  const uploaded = { file: null as FormDataEntryValue | null };
  let uploadedRecordId: FormDataEntryValue | null = null;
  const file = new File(["attachment contents"], "petition.pdf", { type: "application/pdf" });

  const result = await uploadRecordAttachment(file, "CASE-42", {
    async upload(endpoint, formData) {
      requestedEndpoint = endpoint;
      uploaded.file = formData.get("file");
      uploadedRecordId = formData.get("caseId");
      return { success: true, fileId: "file-42", fileUrl: "/api/files/download/file-42" };
    },
  }, "CASE-42_PETITION.pdf");

  assert.equal(requestedEndpoint, "/api/upload");
  assert.equal(uploadedRecordId, "CASE-42");
  assert.ok(uploaded.file instanceof File);
  assert.equal(result.url, "/api/files/download/file-42");
  assert.equal(result.fileId, "file-42");
  assert.equal(result.name, "CASE-42_PETITION.pdf");
  assert.equal(result.originalName, "petition.pdf");
});

test("rejects attachments without a record ID", async () => {
  await assert.rejects(
    uploadRecordAttachment(new File(["x"], "file.pdf"), "", { upload: async () => ({}) }),
    /chưa có mã/i,
  );
});
