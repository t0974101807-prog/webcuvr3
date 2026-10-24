import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getCardInitials,
  getEmployeeCardLayout,
  getBrandProductCanvasDimensions,
  getBrandProductContentLayout,
  getBrandProductTypographyScale,
  getBrandProductLogoAndFrameLayout,
  shouldRenderBrandProductSubtitle,
  wrapBrandProductText
} from "./brandProductRenderer";

test("uses the first and last name initials for the employee card portrait placeholder", () => {
  assert.equal(getCardInitials("Nguyễn Văn Ánh Dương"), "ND");
});

test("uses up to two letters for a single-word name", () => {
  assert.equal(getCardInitials("Ánh"), "ÁN");
});

test("uses the firm initials when a card has no person name yet", () => {
  assert.equal(getCardInitials("   "), "AD");
});

test("keeps both employee-card sides white and limits branding to slim accents", () => {
  const layout = getEmployeeCardLayout(1500);

  assert.equal(layout.surfaceColor, "#FFFFFF");
  assert.ok(layout.primaryAccentWidth < 1500 * 0.025);
  assert.ok(layout.goldAccentWidth < 1500 * 0.02);
});

test("does not mark content as truncated when it exactly fits the preview line limit", () => {
  assert.deepEqual(
    wrapBrandProductText("one three four", 5, 3, value => value.length),
    { lines: ["one", "three", "four"], truncated: false }
  );
});

test("marks overflow and ellipsizes the last visible line without exceeding its width", () => {
  assert.deepEqual(
    wrapBrandProductText("one two three", 5, 2, value => value.length),
    { lines: ["one", "two…"], truncated: true }
  );
});

test("preserves explicit paragraph breaks in product content", () => {
  assert.deepEqual(
    wrapBrandProductText("one two\nthree four", 10, 2, value => value.length),
    { lines: ["one two", "three four"], truncated: false }
  );
});

test("wraps long unbroken text at character boundaries instead of overflowing the preview", () => {
  assert.deepEqual(
    wrapBrandProductText("abcdefghij", 3, 4, value => value.length),
    { lines: ["abc", "def", "ghi", "j"], truncated: false }
  );
});

test("renders print exports at physical print resolution instead of preview resolution", () => {
  assert.deepEqual(
    getBrandProductCanvasDimensions({ widthMm: 210, heightMm: 297 }),
    { width: 2480, height: 3508 }
  );
  assert.deepEqual(
    getBrandProductCanvasDimensions({ widthMm: 800, heightMm: 300 }),
    { width: 3150, height: 1181 }
  );
});

test("uses explicit digital pixel dimensions without applying print scaling", () => {
  assert.deepEqual(
    getBrandProductCanvasDimensions({ widthMm: 180, heightMm: 60, pixelWidth: 1200, pixelHeight: 400 }),
    { width: 1200, height: 400 }
  );
});

test("caps custom print canvases to a safe pixel budget without changing their proportions", () => {
  const dimensions = getBrandProductCanvasDimensions({
    widthMm: 1587.5,
    heightMm: 1587.5,
    pixelWidth: 6000,
    pixelHeight: 6000
  });

  assert.ok(dimensions.width * dimensions.height <= 12_000_000);
  assert.equal(dimensions.width, dimensions.height);
  assert.ok(dimensions.width < 6000);
});

test("scales banner typography to its short side rather than its long width", () => {
  assert.equal(getBrandProductTypographyScale(1500, 562), 562);
  assert.equal(getBrandProductTypographyScale(562, 1500), 562);
  assert.equal(getBrandProductTypographyScale(900, 900), 900);
});

test("does not render the brand tagline a second time as the default product subtitle", () => {
  assert.equal(shouldRenderBrandProductSubtitle("Slogan thương hiệu", "Slogan thương hiệu"), false);
  assert.equal(shouldRenderBrandProductSubtitle("Dòng phụ riêng", "Slogan thương hiệu"), true);
  assert.equal(shouldRenderBrandProductSubtitle("", "Slogan thương hiệu"), false);
});

test("reserves separate image and content regions for attached document artwork", () => {
  const layout = getBrandProductContentLayout(true, true);
  assert.ok(layout.imageY + layout.imageHeight < layout.bodyY);
  assert.ok(layout.bodyY + (layout.maxLines - 1) * layout.lineHeightScale < layout.contactNameY);
  assert.equal(layout.maxLines, 5);
});

test("reserves separate image and content regions for attached landscape and square artwork", () => {
  const layout = getBrandProductContentLayout(false, true);
  assert.ok(layout.imageY + layout.imageHeight < layout.bodyY);
  assert.ok(layout.bodyY + (layout.maxLines - 1) * layout.lineHeightScale < layout.contactNameY);
  assert.ok(layout.contactNameY < layout.contactLineY);
  assert.equal(layout.maxLines, 2);
});

test("keeps logo bounds inside the decorative frame at wide and compact product ratios", () => {
  for (const [width, height] of [[1500, 562], [1500, 750], [1500, 562.5], [1500, 1312.5], [1500, 1500]]) {
    const layout = getBrandProductLogoAndFrameLayout(width, height);
    const frameRight = width - layout.frameInsetX;
    const frameBottom = height - layout.frameInsetY;

    assert.ok(layout.logoX >= layout.frameInsetX + layout.frameLineWidth, `${width}×${height}: logo clears left frame`);
    assert.ok(layout.logoX + layout.logoWidth <= frameRight - layout.frameLineWidth, `${width}×${height}: logo clears right frame`);
    assert.ok(layout.logoY >= layout.frameInsetY + layout.frameLineWidth, `${width}×${height}: logo clears top frame`);
    assert.ok(layout.logoY + layout.logoHeight <= frameBottom - layout.frameLineWidth, `${width}×${height}: logo clears bottom frame`);
  }
});
