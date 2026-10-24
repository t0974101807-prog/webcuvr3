import assert from "node:assert/strict";
import { test } from "node:test";
import { createCmykPrintPdf } from "./printReadyCardPdf";

test("creates one CMYK PDF page per product side at the requested physical size", async () => {
  const pdf = createCmykPrintPdf([
    { width: 1, height: 1, rgba: new Uint8ClampedArray([200, 159, 60, 255]) },
    { width: 1, height: 1, rgba: new Uint8ClampedArray([1, 67, 78, 255]) }
  ], 90, 54);
  const source = new TextDecoder().decode(await pdf.arrayBuffer());

  assert.equal(pdf.type, "application/pdf");
  assert.match(source, /\/ColorSpace \/DeviceCMYK/);
  assert.match(source, /\/Count 2/);
  assert.match(source, /\/MediaBox \[0 0 255\.\d+ 153\.\d+\]/);
});

test("rejects image data that cannot represent a complete print page", () => {
  assert.throws(
    () => createCmykPrintPdf([{ width: 2, height: 1, rgba: new Uint8ClampedArray([0, 0, 0, 255]) }], 90, 54),
    /Dữ liệu ảnh in không đầy đủ/
  );
});
