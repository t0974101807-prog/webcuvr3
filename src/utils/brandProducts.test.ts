import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_BRAND_IDENTITY } from "./brandIdentity";
import {
  BRAND_PRODUCT_CATALOG,
  BRAND_PRODUCT_CATEGORY_NAMES,
  getBrandProductRecord,
  getBrandProductSides,
  getBrandProductsForCategory,
  isBrandProductImage
} from "./brandProducts";

test("provides individual print and digital products across every brand-guide section", () => {
  const ids = BRAND_PRODUCT_CATALOG.map(product => product.id);
  const categoryIds = new Set(BRAND_PRODUCT_CATALOG.map(product => product.categoryId));

  assert.ok(BRAND_PRODUCT_CATALOG.length >= 45);
  assert.equal(new Set(ids).size, ids.length);
  for (const categoryId of [
    "core", "stationery", "business-forms", "uniforms", "publications", "packaging",
    "architecture", "events", "transport", "digital", "holiday", "gifts", "press-events"
  ]) {
    assert.ok(categoryIds.has(categoryId), `missing product category ${categoryId}`);
    assert.ok(getBrandProductsForCategory(categoryId).length > 0, `missing concrete products for ${categoryId}`);
  }
  assert.ok(BRAND_PRODUCT_CATALOG.every(product => product.widthMm > 0 && product.heightMm > 0));
  assert.ok(BRAND_PRODUCT_CATALOG.every(product => ["document", "poster", "landscape", "square", "packaging", "employee-card", "business-card"].includes(product.layout)));
});

test("opens a concrete product from each linked brand asset category", () => {
  const coreProducts = getBrandProductsForCategory("core");
  const stationeryProducts = getBrandProductsForCategory("stationery");
  const staffProducts = getBrandProductsForCategory("uniforms");

  assert.equal(coreProducts[0]?.name, "Hồ sơ nhận diện thương hiệu");
  assert.equal(BRAND_PRODUCT_CATEGORY_NAMES.core, "Nền tảng nhận diện");
  assert.equal(stationeryProducts[0]?.name, "Giấy tiêu đề / Letterhead");
  assert.ok(staffProducts.some(product => product.name === "Thẻ nhân viên"));
  assert.deepEqual(getBrandProductsForCategory("custom-category"), []);
});

test("defines staff and business cards using their physical card formats, not poster layouts", () => {
  const employeeCard = BRAND_PRODUCT_CATALOG.find(product => product.name === "Thẻ nhân viên");
  const businessCard = BRAND_PRODUCT_CATALOG.find(product => product.name === "Danh thiếp cá nhân");

  assert.ok(employeeCard);
  assert.ok(businessCard);
  assert.equal(employeeCard.layout, "employee-card");
  assert.equal(employeeCard.widthMm, 85.6);
  assert.equal(employeeCard.heightMm, 53.98);
  assert.equal(employeeCard.dimensions, "CR80 · 85,6 × 53,98 mm");
  assert.equal(businessCard.layout, "business-card");
  assert.equal(businessCard.widthMm, 90);
  assert.equal(businessCard.heightMm, 54);
  assert.equal(businessCard.dimensions, "90 × 54 mm");
  assert.deepEqual(getBrandProductSides(employeeCard), ["front", "back"]);
  assert.deepEqual(getBrandProductSides(businessCard), ["front", "back"]);
  assert.deepEqual(getBrandProductSides(BRAND_PRODUCT_CATALOG.find(product => product.name === "Poster")!), ["front"]);
});

test("provides separate brand-derived defaults for each product and recognizes uploaded previews", () => {
  const letterhead = BRAND_PRODUCT_CATALOG.find(product => product.id === "stationery-giay-tieu-de-letterhead");
  const poster = BRAND_PRODUCT_CATALOG.find(product => product.id === "publications-poster");
  const socialAvatar = BRAND_PRODUCT_CATALOG.find(product => product.id === "digital-anh-dai-dien-mang-xa-hoi");
  assert.ok(letterhead);
  assert.ok(poster);
  assert.ok(socialAvatar);

  const letterheadRecord = getBrandProductRecord(DEFAULT_BRAND_IDENTITY, letterhead);
  const posterRecord = getBrandProductRecord(DEFAULT_BRAND_IDENTITY, poster);
  assert.notEqual(letterheadRecord.id, posterRecord.id);
  assert.equal(letterheadRecord.title, letterhead.name);
  assert.equal(letterheadRecord.subtitle, DEFAULT_BRAND_IDENTITY.tagline);
  assert.equal(letterheadRecord.archived, false);
  assert.equal(socialAvatar.pixelWidth, 1080);
  assert.equal(socialAvatar.pixelHeight, 1080);
  assert.equal(isBrandProductImage({ ...letterheadRecord, assetUrl: "/uploads/design.webp", assetMimeType: "image/webp" }), true);
  assert.equal(isBrandProductImage({ ...letterheadRecord, assetUrl: "/uploads/source.pdf", assetMimeType: "application/pdf" }), false);
});
