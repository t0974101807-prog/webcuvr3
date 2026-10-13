import assert from "node:assert/strict";
import { test } from "node:test";
import {
  convertBrandProductDimensions,
  getBrandProductSize,
  isValidCustomBrandProductSize,
  resizeBrandProductDimensions,
} from "./brandProductSizing";
import { getBrandProductTemplate } from "./brandProducts";

const letterhead = getBrandProductTemplate("stationery-giay-tieu-de-letterhead")!;
const banner = getBrandProductTemplate("stationery-chu-ky-email")!;

test("resolves ISO A-series sizes while preserving the chosen orientation", () => {
  const a4Portrait = getBrandProductSize(letterhead, {
    id: letterhead.id,
    sizePreset: "A4",
    sizeOrientation: "portrait",
  });
  const a4Landscape = getBrandProductSize(letterhead, {
    id: letterhead.id,
    sizePreset: "A4",
    sizeOrientation: "landscape",
  });

  assert.equal(a4Portrait.widthMm, 210);
  assert.equal(a4Portrait.heightMm, 297);
  assert.equal(a4Landscape.widthMm, 297);
  assert.equal(a4Landscape.heightMm, 210);
});

test("converts custom pixels to print dimensions and retains requested raster size", () => {
  const sized = getBrandProductSize(banner, {
    id: banner.id,
    sizePreset: "custom",
    customWidth: 1200,
    customHeight: 600,
    customUnit: "px",
  });

  assert.equal(sized.pixelWidth, 1200);
  assert.equal(sized.pixelHeight, 600);
  assert.equal(sized.widthMm, 317.5);
  assert.equal(sized.heightMm, 158.75);
  assert.match(sized.dimensions, /1200 × 600 px/);
});

test("converts mm, cm, and meters into consistent physical dimensions", () => {
  const sizeInMm = getBrandProductSize(letterhead, {
    id: letterhead.id,
    sizePreset: "custom",
    customWidth: 300,
    customHeight: 400,
    customUnit: "mm",
  });
  const sizeInCm = getBrandProductSize(letterhead, {
    id: letterhead.id,
    sizePreset: "custom",
    customWidth: 30,
    customHeight: 40,
    customUnit: "cm",
  });
  const sizeInMeters = getBrandProductSize(letterhead, {
    id: letterhead.id,
    sizePreset: "custom",
    customWidth: 0.3,
    customHeight: 0.4,
    customUnit: "m",
  });

  assert.deepEqual(
    [sizeInMm.widthMm, sizeInMm.heightMm],
    [sizeInCm.widthMm, sizeInCm.heightMm],
  );
  assert.deepEqual(
    [sizeInMm.widthMm, sizeInMm.heightMm],
    [sizeInMeters.widthMm, sizeInMeters.heightMm],
  );
});

test("converts units without changing the physical dimensions", () => {
  const px = convertBrandProductDimensions(1200, 600, "px", "mm");
  const centimeters = convertBrandProductDimensions(px.width, px.height, "mm", "cm");

  assert.ok(Math.abs(px.width - 317.5) < 0.000001);
  assert.ok(Math.abs(px.height - 158.75) < 0.000001);
  assert.ok(Math.abs(centimeters.width - 31.75) < 0.000001);
  assert.ok(Math.abs(centimeters.height - 15.875) < 0.000001);
});

test("preserves the current aspect ratio when changing one custom dimension", () => {
  assert.deepEqual(
    resizeBrandProductDimensions(300, 200, "width", 450, true),
    { width: 450, height: 300 }
  );
  assert.deepEqual(
    resizeBrandProductDimensions(300, 200, "height", 100, true),
    { width: 150, height: 100 }
  );
});

test("allows custom dimensions to use a different ratio when unlocked", () => {
  assert.deepEqual(
    resizeBrandProductDimensions(300, 200, "width", 450, false),
    { width: 450, height: 200 }
  );
});

test("keeps template dimensions when size is not customized", () => {
  const resolved = getBrandProductSize(letterhead, { id: letterhead.id });

  assert.equal(resolved.widthMm, letterhead.widthMm);
  assert.equal(resolved.heightMm, letterhead.heightMm);
  assert.equal(resolved.dimensions, letterhead.dimensions);
});

test("rejects zero, negative, non-finite, and oversized custom dimensions", () => {
  assert.equal(isValidCustomBrandProductSize(0, 10, "mm"), false);
  assert.equal(isValidCustomBrandProductSize(-1, 10, "cm"), false);
  assert.equal(isValidCustomBrandProductSize(Number.NaN, 10, "m"), false);
  assert.equal(isValidCustomBrandProductSize(6001, 10, "px"), false);
  assert.equal(isValidCustomBrandProductSize(10, 10, "mm"), true);
});
