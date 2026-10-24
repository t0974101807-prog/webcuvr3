import assert from "node:assert/strict";
import { test } from "node:test";
import { BRAND_CATALOGUE_PRINT_NOTICE, getCataloguePreviewPlacement } from "./brandProductExports";

test("clearly discloses RGB preview and generic CMYK conversion limits in catalogue exports", () => {
  assert.match(BRAND_CATALOGUE_PRINT_NOTICE, /RGB/);
  assert.match(BRAND_CATALOGUE_PRINT_NOTICE, /CMYK tổng quát/);
  assert.match(BRAND_CATALOGUE_PRINT_NOTICE, /ICC\/Pantone/);
});

test("fits catalog previews on standard A4 pages without changing product proportions", () => {
  for (const [widthMm, heightMm] of [[800, 300], [210, 297], [90, 54], [100, 100]]) {
    const placement = getCataloguePreviewPlacement(widthMm, heightMm);
    assert.ok(placement.xMm >= 15);
    assert.ok(placement.yMm >= 43);
    assert.ok(placement.xMm + placement.widthMm <= 195);
    assert.ok(placement.yMm + placement.heightMm <= 280);
    assert.ok(Math.abs(placement.widthMm / placement.heightMm - widthMm / heightMm) < 0.000001);
  }
});
