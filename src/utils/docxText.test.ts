import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { extractDocxText } from "./docxText";

const documentXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Luật &amp; văn bản</w:t></w:r></w:p>
    <w:p>
      <w:r><w:t>Dòng 1</w:t></w:r>
      <w:r><w:tab/></w:r>
      <w:r><w:t>Dòng 2</w:t><w:br/><w:t>Dòng 3</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

async function createDocx(): Promise<Uint8Array> {
  const archive = new JSZip();
  archive.file("word/document.xml", documentXml);
  return archive.generateAsync({ type: "uint8array" });
}

test("extracts paragraph text, tabs, and breaks from browser-compatible DOCX bytes", async () => {
  const bytes = await createDocx();
  const browserArrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

  assert.equal(
    await extractDocxText(browserArrayBuffer),
    "Luật & văn bản\nDòng 1\tDòng 2\nDòng 3",
  );
});

test("extracts text from server-side Buffer input", async () => {
  const bytes = await createDocx();

  assert.equal(
    await extractDocxText(Buffer.from(bytes)),
    "Luật & văn bản\nDòng 1\tDòng 2\nDòng 3",
  );
});

test("rejects archives without a Word document body", async () => {
  const archive = new JSZip();
  archive.file("not-a-document.xml", "<root/>");
  const bytes = await archive.generateAsync({ type: "uint8array" });

  await assert.rejects(
    extractDocxText(bytes),
    /missing word\/document\.xml/,
  );
});

test("rejects malformed Word document XML", async () => {
  const archive = new JSZip();
  archive.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p>',
  );
  const bytes = await archive.generateAsync({ type: "uint8array" });

  await assert.rejects(
    extractDocxText(bytes),
    /Invalid DOCX document XML/,
  );
});
