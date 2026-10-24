import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import JSZip from "jszip";
import mammoth from "mammoth";

test("Mammoth extracts DOCX text from server file and buffer inputs", async () => {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      "</Types>",
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      "</Relationships>",
  );
  zip.file(
    "word/document.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      "<w:body><w:p><w:r><w:t>DOCX extraction regression</w:t></w:r></w:p></w:body></w:document>",
  );
  const document = await zip.generateAsync({ type: "nodebuffer" });
  const directory = mkdtempSync(path.join(tmpdir(), "legalos-docx-"));

  try {
    const filePath = path.join(directory, "sample.docx");
    writeFileSync(filePath, document);

    const fromPath = await mammoth.extractRawText({ path: filePath });
    const fromBuffer = await mammoth.extractRawText({ buffer: document });

    for (const result of [fromPath, fromBuffer]) {
      assert.equal(result.value.trim(), "DOCX extraction regression");
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
