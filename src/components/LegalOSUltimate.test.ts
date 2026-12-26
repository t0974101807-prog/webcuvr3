import assert from "node:assert/strict";
import { test } from "node:test";
import { PresignedUrlOrchestrator } from "./LegalOSUltimate";

test("presigned upload orchestration rejects oversized files", () => {
  assert.throws(
    () => PresignedUrlOrchestrator.generateUploadUrl(
      "document.pdf",
      100 * 1024 * 1024 + 1,
      "staff-user",
    ),
    /Tệp quá lớn/,
  );
});

test("presigned upload orchestration fails closed instead of returning a fake signature", () => {
  assert.throws(
    () => PresignedUrlOrchestrator.generateUploadUrl(
      "document.pdf",
      50 * 1024 * 1024,
      "staff-user",
    ),
    /Google Cloud Storage chưa được cấu hình/,
  );
});
