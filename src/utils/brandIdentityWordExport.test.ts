import assert from "node:assert/strict";
import JSZip from "jszip";
import { test } from "node:test";
import { Packer } from "docx";
import { DEFAULT_BRAND_IDENTITY } from "./brandIdentity";
import { createBrandIdentityWordDocument } from "./brandIdentityWordExport";

test("exports the brand identity guide as a Word document with brand and product details", async () => {
  const document = createBrandIdentityWordDocument(DEFAULT_BRAND_IDENTITY);
  const archive = await JSZip.loadAsync(await Packer.toBuffer(document));
  const documentXml = await archive.file("word/document.xml")?.async("string");

  assert.ok(documentXml);
  for (const expected of [
    "ÁNH DƯƠNG LAW",
    "Trí tuệ dẫn lối, Pháp lý thực thi",
    "#013238",
    "Playfair Display",
    "90 × 54 mm",
    "Hồ sơ nhận diện thương hiệu",
    "CMYK"
  ]) {
    assert.ok(documentXml.includes(expected), `Word document should include ${expected}`);
  }
});

test("exports custom brand assets and archived product state without a logo image", async () => {
  const brand = {
    ...DEFAULT_BRAND_IDENTITY,
    logoUrl: "",
    brandAssets: [{
      id: "asset-manual",
      name: "Quy chuẩn ứng xử",
      url: "/uploads/brand-guide.pdf",
      mimeType: "application/pdf",
      categoryId: "core"
    }],
    brandProductRecords: [{
      id: "publications-poster",
      title: "Poster sự kiện riêng",
      subtitle: "",
      content: "",
      contactName: "",
      contactTitle: "",
      phone: "",
      email: "",
      website: "",
      address: "",
      assetUrl: "",
      assetName: "",
      assetMimeType: "",
      archived: true
    }]
  };
  const document = createBrandIdentityWordDocument(brand);
  const archive = await JSZip.loadAsync(await Packer.toBuffer(document));
  const documentXml = await archive.file("word/document.xml")?.async("string");

  assert.ok(documentXml);
  assert.ok(documentXml.includes("Quy chuẩn ứng xử"));
  assert.ok(documentXml.includes("Poster sự kiện riêng"));
  assert.ok(documentXml.includes("Đã lưu trữ"));
});
