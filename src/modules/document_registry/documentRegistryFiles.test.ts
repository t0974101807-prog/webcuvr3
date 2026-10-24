import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { validateDocxUpload } from "./documentRegistryFiles";

const DOCX_MIMETYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

async function createDocx(relationships = "") {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", "<Types/>");
  zip.file("word/document.xml", "<document/>");
  if (relationships) zip.file("word/_rels/document.xml.rels", relationships);
  return zip.generateAsync({ type: "nodebuffer" });
}

test("accepts a structurally valid DOCX and records its safe basename and digest", async () => {
  const bytes = await createDocx();
  const result = validateDocxUpload("folder\\legal-document.docx", DOCX_MIMETYPE, bytes);

  assert.equal(result.filename, "legal-document.docx");
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
});

test("rejects files that are not DOCX even when their name looks valid", async () => {
  assert.throws(
    () => validateDocxUpload("legal-document.docx", "application/octet-stream", Buffer.from("not a zip")),
    /Chỉ chấp nhận tệp Microsoft Word/,
  );
});

test("rejects DOCX relationships that point to external resources", async () => {
  const bytes = await createDocx('<Relationships><Relationship TargetMode="External" Target="https://example.test"/></Relationships>');
  assert.throws(
    () => validateDocxUpload("legal-document.docx", DOCX_MIMETYPE, bytes),
    /liên kết ngoài/,
  );
});
