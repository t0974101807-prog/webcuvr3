import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cmykToHex,
  archiveBrandLogo,
  DEFAULT_BRAND_IDENTITY,
  BRAND_GOLD_COLORS,
  DEFAULT_BRAND_GOLD_ASSIGNMENTS,
  hexToCmyk,
  hexToRgb,
  normalizeBrandIdentity,
  normalizeBrandGoldAssignments,
  normalizeBrandLogoUrl,
  restoreBrandLogo,
  rgbToHex
} from "./brandIdentity";

test("uses the official logo asset as the default brand mark", () => {
  assert.equal(DEFAULT_BRAND_IDENTITY.logoUrl, "/brand/anh-duong-mark-official.png");
});

test("uses the brand guide's core colors, typography, and business card guidance", () => {
  assert.equal(DEFAULT_BRAND_IDENTITY.primaryColor, "#013238");
  assert.equal(DEFAULT_BRAND_IDENTITY.accentColor, "#D7B247");
  assert.deepEqual(DEFAULT_BRAND_GOLD_ASSIGNMENTS, {
    website: "bright",
    application: "bright",
    collateral: "bright",
    status: "bright"
  });
  assert.deepEqual(
    DEFAULT_BRAND_IDENTITY.colorPalette.filter(color => color.id.startsWith("gold-")).map(color => color.hex),
    ["#C5A059", "#D7B247"]
  );
  assert.equal(DEFAULT_BRAND_IDENTITY.darkColor, "#2D2926");
  assert.equal(DEFAULT_BRAND_IDENTITY.headingFont, "Playfair Display");
  assert.equal(DEFAULT_BRAND_IDENTITY.bodyFont, "Be Vietnam Pro");
  assert.match(DEFAULT_BRAND_IDENTITY.printSpecifications, /90 × 54 mm/);
  assert.deepEqual(
    DEFAULT_BRAND_IDENTITY.assetCategories.map(category => category.id),
    ["core", "stationery", "business-forms", "uniforms", "publications", "packaging", "architecture", "events", "transport", "digital", "holiday", "gifts", "press-events"]
  );
});

test("accepts the official raster logo and migrates the legacy default", () => {
  assert.equal(
    normalizeBrandIdentity({ logoUrl: "/brand/anh-duong-mark-official.png" }).logoUrl,
    "/brand/anh-duong-mark-official.png"
  );
  assert.equal(
    normalizeBrandIdentity({ logoUrl: "/logo.svg" }).logoUrl,
    "/brand/anh-duong-mark-official.png"
  );
  assert.equal(
    normalizeBrandIdentity({ logoUrl: "/brand/anh-duong-logo.svg" }).logoUrl,
    "/brand/anh-duong-mark-official.png"
  );
  assert.equal(
    normalizeBrandIdentity({ logoUrl: "/brand/anh-duong-logo-official.jpg" }).logoUrl,
    "/brand/anh-duong-mark-official.png"
  );
});

test("preserves authenticated private-upload logo URLs after settings reload", () => {
  const uploadedLogo = "/api/secure-files/private-123e4567-e89b-12d3-a456-426614174000.png?token=eyJhbGciOiJIUzI1NiJ9.signature";
  assert.equal(normalizeBrandLogoUrl(uploadedLogo), uploadedLogo);
  assert.equal(
    normalizeBrandLogoUrl(`http://127.0.0.1:17863${uploadedLogo}`),
    `http://127.0.0.1:17863${uploadedLogo}`
  );
  assert.equal(
    normalizeBrandLogoUrl("/api/secure-files/private-123e4567-e89b-12d3-a456-426614174000.png"),
    DEFAULT_BRAND_IDENTITY.logoUrl
  );
  assert.equal(
    normalizeBrandLogoUrl(`http://example.com${uploadedLogo}`),
    DEFAULT_BRAND_IDENTITY.logoUrl
  );
});

test("uses built-in logos when migrating a legacy brand identity without a logo library", () => {
  assert.deepEqual(
    normalizeBrandIdentity({ logoUrl: DEFAULT_BRAND_IDENTITY.logoUrl }).logoAssets,
    DEFAULT_BRAND_IDENTITY.logoAssets
  );
});

test("preserves an explicitly curated logo library instead of restoring removed built-in logos", () => {
  const identity = normalizeBrandIdentity({
    ...DEFAULT_BRAND_IDENTITY,
    logoAssets: [DEFAULT_BRAND_IDENTITY.logoUrl],
  });

  assert.deepEqual(identity.logoAssets, [DEFAULT_BRAND_IDENTITY.logoUrl]);
});

test("keeps an explicitly empty brand logo empty while preserving legacy defaults", () => {
  const noLogo = normalizeBrandIdentity({ ...DEFAULT_BRAND_IDENTITY, logoUrl: "", logoAssets: [] });
  assert.equal(noLogo.logoUrl, "");
  assert.deepEqual(noLogo.logoAssets, []);
  assert.equal(
    normalizeBrandIdentity({ companyName: "ÁNH DƯƠNG LAW" }).logoUrl,
    DEFAULT_BRAND_IDENTITY.logoUrl
  );
});

test("keeps a removed logo and logo asset library empty after repeated normalization", () => {
  const removed = normalizeBrandIdentity({ ...DEFAULT_BRAND_IDENTITY, logoUrl: "", logoAssets: [] });
  const reloaded = normalizeBrandIdentity(JSON.parse(JSON.stringify(removed)));

  assert.equal(normalizeBrandLogoUrl("", ""), "");
  assert.equal(reloaded.logoUrl, "");
  assert.deepEqual(reloaded.logoAssets, []);
});

test("archives logos instead of permanently removing them and restores them without reset resurrection", () => {
  const logo = DEFAULT_BRAND_IDENTITY.logoAssets[1];
  const archived = archiveBrandLogo(DEFAULT_BRAND_IDENTITY, logo);
  const reloaded = normalizeBrandIdentity(JSON.parse(JSON.stringify(archived)));
  const restored = restoreBrandLogo(reloaded, logo);

  assert.ok(!archived.logoAssets.includes(logo));
  assert.ok(archived.archivedLogoAssets.includes(logo));
  assert.ok(!reloaded.logoAssets.includes(logo));
  assert.ok(reloaded.archivedLogoAssets.includes(logo));
  assert.ok(restored.logoAssets.includes(logo));
  assert.ok(!restored.archivedLogoAssets.includes(logo));
});

test("does not remove an active logo when the restore archive is full", () => {
  const identity = {
    ...DEFAULT_BRAND_IDENTITY,
    archivedLogoAssets: Array.from({ length: 24 }, (_, index) => `/uploads/archived-${index}.png`)
  };
  const activeLogo = identity.logoAssets[0];

  assert.throws(() => archiveBrandLogo(identity, activeLogo), /Kho lưu trữ logo đã đạt giới hạn/);
  assert.ok(identity.logoAssets.includes(activeLogo));
});

test("supports editable custom brand colors and RGB/CMYK conversion", () => {
  const identity = normalizeBrandIdentity({
    ...DEFAULT_BRAND_IDENTITY,
    colorPalette: [
      { id: "primary", name: "Màu chủ đạo", hex: "#01434E" },
      { id: "accent", name: "Màu nhấn", hex: "#C89F3C" },
      { id: "dark", name: "Màu chữ", hex: "#1A1A1A" },
      { id: "custom-coral", name: "Màu sự kiện", hex: "#E65A4F" }
    ]
  });

  test("normalizes independently selected gold colors and uses bright gold for legacy settings", () => {
    const identity = normalizeBrandIdentity({
      goldAssignments: {
        website: "heritage",
        application: "bright",
        collateral: "heritage",
        status: "unknown"
      }
    });

    assert.deepEqual(identity.goldAssignments, {
      website: "heritage",
      application: "bright",
      collateral: "heritage",
      status: "bright"
    });
    assert.equal(identity.accentColor, BRAND_GOLD_COLORS.heritage.hex);
    assert.equal(identity.colorPalette.find(color => color.id === "gold-bright")?.hex, "#D7B247");
    assert.equal(identity.colorPalette.find(color => color.id === "gold-heritage")?.hex, "#C5A059");
    assert.deepEqual(normalizeBrandGoldAssignments(undefined), DEFAULT_BRAND_GOLD_ASSIGNMENTS);
  });

  assert.equal(identity.colorPalette.find(color => color.id === "custom-coral")?.hex, "#E65A4F");
  assert.deepEqual(hexToRgb("#01434E"), { r: 1, g: 67, b: 78 });
  assert.equal(rgbToHex({ r: 1, g: 67, b: 78 }), "#01434E");

  const cmyk = hexToCmyk("#C5A059");
  const roundTrip = hexToRgb(cmykToHex(cmyk));
  const original = hexToRgb("#C5A059");
  assert.ok(Math.abs(roundTrip.r - original.r) <= 2);
  assert.ok(Math.abs(roundTrip.g - original.g) <= 2);
  assert.ok(Math.abs(roundTrip.b - original.b) <= 2);
});

test("preserves editable typography, usage guidance, and uploaded brand assets", () => {
  const identity = normalizeBrandIdentity({
    ...DEFAULT_BRAND_IDENTITY,
    headingFont: "Georgia",
    bodyFont: "Arial",
    usageGuidelines: "Giữ khoảng trống quanh logo.",
    legalName: "CÔNG TY LUẬT TNHH ÁNH DƯƠNG",
    logoConcept: "Monogram AD giao thoa theo phong cách hình học tối giản.",
    logoClearSpace: "Vùng an toàn tối thiểu bằng chiều cao chữ A.",
    printSpecifications: "Sử dụng vàng ép kim hoặc Pantone theo yêu cầu nhà in.",
    assetCategories: [
      { id: "stationery", name: "Văn phòng phẩm", description: "Danh thiếp và giấy tiêu đề." },
      { id: "custom-social", name: "Mạng xã hội", description: "Nội dung truyền thông số." }
    ],
    brandAssets: [{
      id: "asset-1",
      name: "Hướng dẫn thương hiệu.pdf",
      url: "/uploads/brand-guide.pdf",
      mimeType: "application/pdf",
      categoryId: "custom-social"
    }]
  });

  assert.equal(identity.headingFont, "Georgia");
  assert.equal(identity.bodyFont, "Arial");
  assert.equal(identity.usageGuidelines, "Giữ khoảng trống quanh logo.");
  assert.equal(identity.legalName, "CÔNG TY LUẬT TNHH ÁNH DƯƠNG");
  assert.equal(identity.logoConcept, "Monogram AD giao thoa theo phong cách hình học tối giản.");
  assert.equal(identity.logoClearSpace, "Vùng an toàn tối thiểu bằng chiều cao chữ A.");
  assert.equal(identity.printSpecifications, "Sử dụng vàng ép kim hoặc Pantone theo yêu cầu nhà in.");
  assert.deepEqual(identity.assetCategories, [
    { id: "stationery", name: "Văn phòng phẩm", description: "Danh thiếp và giấy tiêu đề." },
    { id: "custom-social", name: "Mạng xã hội", description: "Nội dung truyền thông số." }
  ]);
  assert.deepEqual(identity.brandAssets[0], {
    id: "asset-1",
    name: "Hướng dẫn thương hiệu.pdf",
    url: "/uploads/brand-guide.pdf",
    mimeType: "application/pdf",
    categoryId: "custom-social"
  });
});

test("keeps each collateral product's editable fields, attached asset, and archive state", () => {
  const productRecord = {
    id: "stationery-letterhead",
    title: "Thư gửi khách hàng",
    subtitle: "Thông tin pháp lý minh bạch",
    content: "Nội dung thư đã biên tập.",
    contactName: "Nguyễn An",
    contactTitle: "Luật sư",
    phone: "0900000000",
    email: "an@example.vn",
    website: "https://example.vn",
    address: "Hà Nội",
    assetUrl: "/uploads/letterhead-source.pdf",
    assetName: "letterhead-source.pdf",
    assetMimeType: "application/pdf",
    archived: true
  };
  const identity = normalizeBrandIdentity({
    ...DEFAULT_BRAND_IDENTITY,
    brandProductRecords: [productRecord]
  });
  const savedProduct = identity.brandProductRecords.find(product => product.id === productRecord.id);

  assert.deepEqual(savedProduct, productRecord);
  assert.deepEqual(
    normalizeBrandIdentity(JSON.parse(JSON.stringify(identity))).brandProductRecords,
    identity.brandProductRecords
  );
});

test("persists valid custom collateral sizes and discards invalid sizing values", () => {
  const identity = normalizeBrandIdentity({
    ...DEFAULT_BRAND_IDENTITY,
    brandProductRecords: [{
      id: "custom-poster",
      sizePreset: "custom",
      customWidth: 1200,
      customHeight: 800,
      customUnit: "px",
      lockAspectRatio: false
    }, {
      id: "ratio-locked-poster",
      sizePreset: "custom",
      customWidth: 300,
      customHeight: 200,
      customUnit: "mm"
    }, {
      id: "invalid-poster",
      sizePreset: "custom",
      customWidth: 9000,
      customHeight: 800,
      customUnit: "px"
    }]
  });
  assert.equal(identity.brandProductRecords.find(record => record.id === "ratio-locked-poster")?.lockAspectRatio, true);
  assert.deepEqual(identity.brandProductRecords.find(record => record.id === "custom-poster"), {
    id: "custom-poster",
    title: "",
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
    archived: false,
    sizePreset: "custom",
    customWidth: 1200,
    customHeight: 800,
    customUnit: "px",
    lockAspectRatio: false
  });
  assert.equal(identity.brandProductRecords.find(record => record.id === "invalid-poster")?.customWidth, undefined);
  assert.equal(identity.brandProductRecords.find(record => record.id === "invalid-poster")?.sizePreset, undefined);
});
