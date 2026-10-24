import assert from "node:assert/strict";
import { test } from "node:test";
import { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from "docx";
import { extractDocxText } from "./docxText";

async function createDocxFixture() {
  const document = new Document({
    sections: [{
      children: [
        new Paragraph({ children: [new TextRun("Hợp đồng thử nghiệm")] }),
        new Paragraph({ children: [new TextRun("Điều khoản thanh toán")] }),
        new Table({
          rows: [
            new TableRow({
              children: [
                new TableCell({ children: [new Paragraph({ text: "Bên A" })] }),
                new TableCell({ children: [new Paragraph({ text: "Bên B" })] }),
              ],
            }),
          ],
        }),
      ],
    }],
  });
  return Packer.toBuffer(document);
}

test("extracts DOCX paragraphs and table content from a Node buffer", async () => {
  const text = await extractDocxText(await createDocxFixture());

  assert.match(text, /Hợp đồng thử nghiệm/);
  assert.match(text, /Điều khoản thanh toán/);
  assert.match(text, /Bên A/);
  assert.match(text, /Bên B/);
});

test("extracts DOCX content from a browser-compatible ArrayBuffer", async () => {
  const bytes = await createDocxFixture();
  const exactBuffer = Uint8Array.from(bytes).buffer;

  const text = await extractDocxText(exactBuffer);

  assert.match(text, /Hợp đồng thử nghiệm/);
});

test("rejects invalid DOCX data instead of returning empty text", async () => {
  await assert.rejects(extractDocxText(Buffer.from("not a DOCX archive")));
});
