import {
  isBrandProductSizePreset,
  isBrandProductSizeUnit,
  type BrandAsset,
  type BrandAssetCategory,
  type BrandColor,
  type BrandGoldAssignments,
  type BrandGoldChoice,
  type BrandGoldArea,
  type BrandIdentity,
  type BrandProductRecord,
  type BrandProductSizePreset,
  type BrandProductSizeUnit,
  type CmykColor,
  type RgbColor,
  isValidCustomBrandProductSize,
} from "./brandTypes";

export type {
  BrandAsset,
  BrandAssetCategory,
  BrandColor,
  BrandGoldAssignments,
  BrandGoldChoice,
  BrandIdentity,
  BrandProductRecord,
  BrandGoldArea,
  BrandProductSizeOrientation,
  BrandProductSizePreset,
  BrandProductSizeUnit,
  CmykColor,
  RgbColor,
} from "./brandTypes";


export const BRAND_GOLD_COLORS: Record<BrandGoldChoice, BrandColor> = {
  heritage: { id: "gold-heritage", name: "Vàng hiện tại", hex: "#C5A059" },
  bright: { id: "gold-bright", name: "Vàng sáng", hex: "#D7B247" }
};

export const DEFAULT_BRAND_GOLD_ASSIGNMENTS: BrandGoldAssignments = {
  website: "bright",
  application: "bright",
  collateral: "bright",
  status: "bright"
};

export function normalizeBrandGoldAssignments(value: unknown): BrandGoldAssignments {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries(
    (Object.keys(DEFAULT_BRAND_GOLD_ASSIGNMENTS) as BrandGoldArea[]).map(area => [
      area,
      source[area] === "heritage" || source[area] === "bright"
        ? source[area]
        : DEFAULT_BRAND_GOLD_ASSIGNMENTS[area]
    ])
  ) as BrandGoldAssignments;
}


export const OFFICIAL_BRAND_LOGO_URL = "/brand/anh-duong-mark-official.png";

export const DEFAULT_BRAND_IDENTITY: BrandIdentity = {
  logoUrl: OFFICIAL_BRAND_LOGO_URL,
  logoAssets: [
    OFFICIAL_BRAND_LOGO_URL,
    "/brand/anh-duong-logo-horizontal.svg",
    "/brand/anh-duong-logo.svg",
    "/brand/anh-duong-logo-offwhite.svg",
    "/brand/anh-duong-mark.svg"
  ],
  archivedLogoAssets: [],
  companyName: "ÁNH DƯƠNG LAW",
  tagline: "Trí tuệ dẫn lối, Pháp lý thực thi",
  primaryColor: "#013238",
  accentColor: "#D7B247",
  darkColor: "#2D2926",
  colorPalette: [
    { id: "primary", name: "Deep Midnight Teal · màu chủ đạo", hex: "#013238" },
    { id: "accent", name: "Bright Gold · màu nhấn", hex: "#D7B247" },
    BRAND_GOLD_COLORS.heritage,
    BRAND_GOLD_COLORS.bright,
    { id: "dark", name: "Charcoal Black · màu chữ", hex: "#2D2926" },
    { id: "secondary-teal", name: "Deep Teal · màu bổ trợ", hex: "#0D4C54" }
  ],
  brandAssets: [],
  brandProductRecords: [],
  goldAssignments: DEFAULT_BRAND_GOLD_ASSIGNMENTS,
  assetCategories: [
    { id: "core", name: "Bộ nhận diện cốt lõi", description: "Logo, biểu trưng, màu sắc, kiểu chữ và quy chuẩn sử dụng." },
    { id: "stationery", name: "Văn phòng phẩm", description: "Danh thiếp, company profile, letterhead, phong bì, chữ ký email, sổ/bút, giấy mời, lịch, template Word/PowerPoint/Excel, proposal và báo cáo." },
    { id: "business-forms", name: "Biểu mẫu doanh nghiệp", description: "Hợp đồng, công văn, nghiệm thu, thanh lý, báo giá, hóa đơn VAT, phiếu thu/chi, xuất/nhập kho và biểu mẫu nhân sự." },
    { id: "uniforms", name: "Trang phục nội bộ", description: "Đồng phục, thẻ nhân viên và nhận diện dành cho nhân sự." },
    { id: "publications", name: "Ấn phẩm truyền thông", description: "Poster, banner, booklet, billboard, mạng xã hội và tài trợ sự kiện." },
    { id: "packaging", name: "Bao bì và quà tặng", description: "Túi, tem niêm phong, seal và thẻ thành viên." },
    { id: "architecture", name: "Kiến trúc và bảng hiệu", description: "Ngoại thất, nội thất, biển hiệu, cờ và nhận diện không gian văn phòng." },
    { id: "events", name: "Nhận diện sự kiện", description: "Quầy trưng bày, khu triển lãm, bàn ghế, banner, poster và trang phục sự kiện." },
    { id: "transport", name: "Phương tiện di chuyển", description: "Nhận diện trên xe giao hàng, xe đưa đón nhân viên và phương tiện vận chuyển." },
    { id: "digital", name: "Nền tảng số", description: "Website, landing page, mạng xã hội, chăm sóc khách hàng, email marketing và video giới thiệu." },
    { id: "holiday", name: "Ấn phẩm lễ và Tết", description: "Thiệp chúc mừng, bao lì xì và các ấn phẩm theo mùa." },
    { id: "gifts", name: "Quà tặng thương hiệu", description: "Bình, cốc, móc khóa, túi vải, ô, bút, áo mưa, áo phông và voucher." },
    { id: "press-events", name: "Họp báo và triển lãm", description: "Backdrop, bàn ghế, poster, banner và vật phẩm cho họp báo." }
  ],
  legalName: "CÔNG TY LUẬT TNHH ÁNH DƯƠNG",
  headingFont: "Playfair Display",
  bodyFont: "Be Vietnam Pro",
  logoConcept: "Monogram AD lồng ghép theo hình học tối giản, gợi hình vô cực và con dấu pháp lý hiện đại; thể hiện sự kết nối bền vững, cam kết trọn đời và ánh sáng dẫn lối.",
  logoClearSpace: "Giữ khoảng trống tối thiểu quanh logo bằng chiều cao chữ A trong tên thương hiệu. Monogram dùng khung vuông 1:1; giữ khoảng âm rõ tại các điểm giao khi thu nhỏ.",
  usageGuidelines: "Không kéo méo, tự ý đổi màu hoặc đặt logo trên nền thiếu tương phản. Ưu tiên logo Heritage Gold trên Deep Teal; tên thương hiệu dùng Playfair Display, slogan và thông tin dùng Be Vietnam Pro. Căn slogan giữa bên dưới tên thương hiệu.",
  printSpecifications: "Danh thiếp 90 × 54 mm, hai mặt: mặt trước nền Deep Teal với logo Gold căn giữa; mặt sau nền trắng/xám rất nhạt với tên luật sư và thông tin liên hệ. Có thể dùng Gold Foil hoặc Spot UV; CMYK chỉ là giá trị tham khảo, cần đối chiếu mẫu in và ICC/Pantone với nhà in.",
  website: "",
  phone: "",
  email: "",
  address: ""
};

export function normalizeBrandLogoUrl(value: unknown, fallback = OFFICIAL_BRAND_LOGO_URL): string {
  if (typeof value !== "string") return fallback;
  const candidate = value.trim().slice(0, 500);
  if (
    !candidate
    || candidate === "/logo.svg"
    || candidate === "/brand/anh-duong-logo.svg"
    || candidate === "/brand/anh-duong-logo-official.jpg"
  ) return fallback;
  const isBrandAsset = /^\/brand\/[a-zA-Z0-9._/-]+\.(?:svg|png|jpe?g|webp)$/i.test(candidate) && !candidate.includes("..");
  const isUploadedLogo = /^\/uploads\/[a-zA-Z0-9._-]+$/i.test(candidate);
  const isPrivateUploadedLogo = /^\/api\/secure-files\/private-[a-f\d-]+\.[a-z\d]{1,8}\?token=[\w.-]+$/i.test(candidate);
  const isLocalPrivateUploadedLogo = (() => {
    try {
      const url = new URL(candidate);
      return url.protocol === "http:"
        && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
        && /^\/api\/secure-files\/private-[a-f\d-]+\.[a-z\d]{1,8}\?token=[\w.-]+$/i.test(`${url.pathname}${url.search}`);
    } catch {
      return false;
    }
  })();
  return isBrandAsset || isUploadedLogo || isPrivateUploadedLogo || isLocalPrivateUploadedLogo || /^https:\/\//i.test(candidate) ? candidate : fallback;
}

export function hexToCmyk(hex: string) {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "000000";
  const red = parseInt(normalized.slice(0, 2), 16) / 255;
  const green = parseInt(normalized.slice(2, 4), 16) / 255;
  const blue = parseInt(normalized.slice(4, 6), 16) / 255;
  const black = 1 - Math.max(red, green, blue);
  const divisor = 1 - black || 1;
  return {
    c: Math.round(((1 - red - black) / divisor) * 100),
    m: Math.round(((1 - green - black) / divisor) * 100),
    y: Math.round(((1 - blue - black) / divisor) * 100),
    k: Math.round(black * 100)
  };
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "000000";
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const channel = (value: number) => Math.min(255, Math.max(0, Math.round(Number.isFinite(value) ? value : 0)))
    .toString(16)
    .padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

export function cmykToHex({ c, m, y, k }: CmykColor): string {
  const percentage = (value: number) => Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0)) / 100;
  const black = percentage(k);
  return rgbToHex({
    r: 255 * (1 - percentage(c)) * (1 - black),
    g: 255 * (1 - percentage(m)) * (1 - black),
    b: 255 * (1 - percentage(y)) * (1 - black)
  });
}

export function normalizeBrandIdentity(value: unknown): BrandIdentity {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  type BrandTextKey = Exclude<keyof BrandIdentity, "logoAssets" | "archivedLogoAssets" | "brandAssets" | "brandProductRecords" | "colorPalette" | "goldAssignments" | "assetCategories">;
  const text = (key: BrandTextKey, maxLength: number): string =>
    typeof source[key] === "string" ? (source[key] as string).trim().slice(0, maxLength) : DEFAULT_BRAND_IDENTITY[key];
  const color = (key: "primaryColor" | "accentColor" | "darkColor") => {
    const candidate = text(key, 7);
    const previousDefaults: Record<typeof key, string[]> = {
      primaryColor: ["#0F2F3D"],
      accentColor: ["#C5A059", "#B8954A", "#C89B2F", "#C89F3C"],
      darkColor: ["#263238", "#122030"]
    };
    if (previousDefaults[key].includes(candidate.toUpperCase())) return DEFAULT_BRAND_IDENTITY[key];
    return /^#[0-9a-fA-F]{6}$/.test(candidate) ? candidate.toUpperCase() : DEFAULT_BRAND_IDENTITY[key];
  };
  const logoUrl = typeof source.logoUrl === "string" && !source.logoUrl.trim()
    ? ""
    : normalizeBrandLogoUrl(text("logoUrl", 500));
  const validLogoUrl = (asset: string) => Boolean(asset) && normalizeBrandLogoUrl(asset, "") === asset;
  const savedLogoAssets = Array.isArray(source.logoAssets)
    ? source.logoAssets.filter((asset): asset is string => typeof asset === "string")
      .map(asset => asset.trim().slice(0, 500))
      .filter(validLogoUrl)
    : [];
  const archivedLogoAssets = Array.isArray(source.archivedLogoAssets)
    ? Array.from(new Set(source.archivedLogoAssets
      .filter((asset): asset is string => typeof asset === "string")
      .map(asset => asset.trim().slice(0, 500))
      .filter(validLogoUrl))).slice(0, 24)
    : [];
  const archivedLogos = new Set(archivedLogoAssets);
  const logoAssets = Array.from(new Set([
    ...(Array.isArray(source.logoAssets) ? [] : DEFAULT_BRAND_IDENTITY.logoAssets),
    ...savedLogoAssets,
    ...(logoUrl ? [logoUrl] : [])
  ])).filter(asset => !archivedLogos.has(asset)).slice(0, 24);
  const requestedCompanyName = text("companyName", 120);
  const companyName = ["Công ty Luật Ánh Dương", "ÁNH DƯƠNG LAW FIRM", "Ánh Dương Law Firm"].includes(requestedCompanyName)
    ? DEFAULT_BRAND_IDENTITY.companyName
    : requestedCompanyName;
  const seenColorIds = new Set<string>();
  const normalizedColors = Array.isArray(source.colorPalette)
    ? source.colorPalette.flatMap((entry): BrandColor[] => {
        if (!entry || typeof entry !== "object") return [];
        const candidate = entry as Record<string, unknown>;
        const id = typeof candidate.id === "string" ? candidate.id.trim().slice(0, 64) : "";
        const name = typeof candidate.name === "string" ? candidate.name.trim().slice(0, 80) : "";
        const hex = typeof candidate.hex === "string" ? candidate.hex.trim() : "";
        if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || seenColorIds.has(id) || !name || !/^#[0-9a-fA-F]{6}$/.test(hex)) return [];
        seenColorIds.add(id);
        return [{ id, name, hex: hex.toUpperCase() }];
      }).slice(0, 50)
    : [];
  const colorsById = new Map(normalizedColors.map(brandColor => [brandColor.id, brandColor]));
  const colorPalette = (["primary", "accent", "dark"] as const).map(id => {
    const fallback = DEFAULT_BRAND_IDENTITY.colorPalette.find(entry => entry.id === id)!;
    return colorsById.get(id) || { ...fallback, hex: color(id === "primary" ? "primaryColor" : id === "accent" ? "accentColor" : "darkColor") };
  }).concat(
    Object.values(BRAND_GOLD_COLORS).map(goldColor => ({ ...goldColor })),
    normalizedColors.filter(brandColor => !["primary", "accent", "dark", "gold-heritage", "gold-bright"].includes(brandColor.id))
  ).slice(0, 50);
  const goldAssignments = normalizeBrandGoldAssignments(source.goldAssignments);
  const collateralGold = BRAND_GOLD_COLORS[goldAssignments.collateral].hex;
  colorPalette[1] = { ...colorPalette[1], name: "Vàng thương hiệu · màu nhấn", hex: collateralGold };
  const seenCategoryIds = new Set<string>();
  const assetCategories = Array.isArray(source.assetCategories)
    ? source.assetCategories.flatMap((entry): BrandAssetCategory[] => {
        if (!entry || typeof entry !== "object") return [];
        const candidate = entry as Record<string, unknown>;
        const id = typeof candidate.id === "string" ? candidate.id.trim().slice(0, 64) : "";
        const name = typeof candidate.name === "string" ? candidate.name.trim().slice(0, 100) : "";
        const description = typeof candidate.description === "string" ? candidate.description.trim().slice(0, 500) : "";
        if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || seenCategoryIds.has(id) || !name) return [];
        seenCategoryIds.add(id);
        return [{ id, name, description }];
      }).slice(0, 30)
    : DEFAULT_BRAND_IDENTITY.assetCategories;
  const paletteColor = (id: "primary" | "accent" | "dark", fallback: string) =>
    colorPalette.find(brandColor => brandColor.id === id)?.hex || fallback;
  const safeAssetUrl = (assetUrl: string) =>
    /^\/uploads\/[a-zA-Z0-9._-]+$/i.test(assetUrl)
    || /^\/brand\/[a-zA-Z0-9._/-]+$/i.test(assetUrl) && !assetUrl.includes("..")
    || /^https:\/\//i.test(assetUrl);
  const seenAssetIds = new Set<string>();
  const brandAssets = Array.isArray(source.brandAssets)
    ? source.brandAssets.flatMap((entry): BrandAsset[] => {
        if (!entry || typeof entry !== "object") return [];
        const candidate = entry as Record<string, unknown>;
        const id = typeof candidate.id === "string" ? candidate.id.trim().slice(0, 80) : "";
        const name = typeof candidate.name === "string" ? candidate.name.trim().slice(0, 160) : "";
        const assetUrl = typeof candidate.url === "string" ? candidate.url.trim().slice(0, 500) : "";
        const mimeType = typeof candidate.mimeType === "string" ? candidate.mimeType.trim().slice(0, 100) : "";
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id) || seenAssetIds.has(id) || !name || !safeAssetUrl(assetUrl)) return [];
        seenAssetIds.add(id);
        const requestedCategory = typeof candidate.categoryId === "string" ? candidate.categoryId : "";
        const categoryId = assetCategories.some(category => category.id === requestedCategory)
          ? requestedCategory
          : assetCategories[0]?.id || "other";
        return [{ id, name, url: assetUrl, mimeType, categoryId }];
      }).slice(0, 100)
    : [];
  const seenProductIds = new Set<string>();
  const validProductAssetUrl = (assetUrl: string) =>
    !assetUrl
    || /^\/uploads\/[a-zA-Z0-9._-]+$/i.test(assetUrl)
    || /^\/brand\/[a-zA-Z0-9._/-]+$/i.test(assetUrl) && !assetUrl.includes("..")
    || /^https:\/\//i.test(assetUrl);
  const brandProductRecords = Array.isArray(source.brandProductRecords)
    ? source.brandProductRecords.flatMap((entry): BrandProductRecord[] => {
        if (!entry || typeof entry !== "object") return [];
        const candidate = entry as Record<string, unknown>;
        const id = typeof candidate.id === "string" ? candidate.id.trim().slice(0, 120) : "";
        const assetUrl = typeof candidate.assetUrl === "string" ? candidate.assetUrl.trim().slice(0, 500) : "";
        if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id) || seenProductIds.has(id) || !validProductAssetUrl(assetUrl)) return [];
        seenProductIds.add(id);
        const productText = (key: keyof BrandProductRecord, maxLength: number) =>
          typeof candidate[key] === "string" ? (candidate[key] as string).trim().slice(0, maxLength) : "";
        const sizePreset = isBrandProductSizePreset(candidate.sizePreset) ? candidate.sizePreset : undefined;
        const sizeOrientation = candidate.sizeOrientation === "landscape" || candidate.sizeOrientation === "portrait"
          ? candidate.sizeOrientation
          : undefined;
        const customWidth = typeof candidate.customWidth === "number" ? candidate.customWidth : undefined;
        const customHeight = typeof candidate.customHeight === "number" ? candidate.customHeight : undefined;
        const customUnit = isBrandProductSizeUnit(candidate.customUnit) ? candidate.customUnit : undefined;
        const lockAspectRatio = candidate.lockAspectRatio !== false;
        const validCustomSize = customUnit && customWidth !== undefined && customHeight !== undefined
          && isValidCustomBrandProductSize(customWidth, customHeight, customUnit);
        return [{
          id,
          title: productText("title", 180),
          subtitle: productText("subtitle", 240),
          content: productText("content", 10000),
          contactName: productText("contactName", 160),
          contactTitle: productText("contactTitle", 120),
          phone: productText("phone", 60),
          email: productText("email", 200),
          website: productText("website", 240),
          address: productText("address", 320),
          assetUrl,
          assetName: productText("assetName", 200),
          assetMimeType: productText("assetMimeType", 120),
          archived: candidate.archived === true,
          ...(sizePreset && (sizePreset !== "custom" || validCustomSize) ? { sizePreset } : {}),
          ...(sizePreset && sizePreset !== "custom" && sizePreset !== "template" && sizeOrientation
            ? { sizeOrientation }
            : {}),
          ...(sizePreset === "custom" && validCustomSize
            ? { customWidth, customHeight, customUnit, lockAspectRatio }
            : {})
        }];
      }).slice(0, 100)
    : [];
  const fontFamily = (key: "headingFont" | "bodyFont") => {
    const allowedFonts = ["Arial", "Avenir", "Be Vietnam Pro", "Georgia", "Helvetica", "Inter", "Playfair Display", "Times New Roman", "system-ui"];
    const candidate = text(key, 80);
    return allowedFonts.includes(candidate) ? candidate : DEFAULT_BRAND_IDENTITY[key];
  };

  return {
    logoUrl,
    logoAssets,
    archivedLogoAssets,
    brandAssets,
    brandProductRecords,
    colorPalette,
    goldAssignments,
    assetCategories,
    companyName,
    legalName: text("legalName", 180),
    tagline: text("tagline", 180),
    logoConcept: text("logoConcept", 1000),
    logoClearSpace: text("logoClearSpace", 500),
    primaryColor: paletteColor("primary", color("primaryColor")),
    accentColor: paletteColor("accent", color("accentColor")),
    darkColor: paletteColor("dark", color("darkColor")),
    headingFont: fontFamily("headingFont"),
    bodyFont: fontFamily("bodyFont"),
    usageGuidelines: text("usageGuidelines", 4000),
    printSpecifications: text("printSpecifications", 2000),
    website: text("website", 160),
    phone: text("phone", 40),
    email: text("email", 160),
    address: text("address", 240)
  };
}

export function archiveBrandLogo(identity: BrandIdentity, asset: string): BrandIdentity {
  if (!identity.logoAssets.includes(asset)) return identity;
  if (!identity.archivedLogoAssets.includes(asset) && identity.archivedLogoAssets.length >= 24) {
    throw new Error("Kho lưu trữ logo đã đạt giới hạn 24 tệp. Hãy khôi phục hoặc tải bản sao trước khi gỡ thêm logo.");
  }
  return {
    ...identity,
    logoUrl: identity.logoUrl === asset ? "" : identity.logoUrl,
    logoAssets: identity.logoAssets.filter(logoAsset => logoAsset !== asset),
    archivedLogoAssets: Array.from(new Set([...identity.archivedLogoAssets, asset]))
  };
}

export function restoreBrandLogo(identity: BrandIdentity, asset: string): BrandIdentity {
  if (!identity.archivedLogoAssets.includes(asset)) return identity;
  if (identity.logoAssets.length >= 24) throw new Error("Thư viện logo đã đạt giới hạn 24 tệp.");
  return {
    ...identity,
    logoAssets: Array.from(new Set([...identity.logoAssets, asset])),
    archivedLogoAssets: identity.archivedLogoAssets.filter(logoAsset => logoAsset !== asset)
  };
}