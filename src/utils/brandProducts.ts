import type { BrandIdentity, BrandProductRecord } from "./brandIdentity";

export type BrandProductLayout = "document" | "poster" | "landscape" | "square" | "packaging" | "employee-card" | "business-card";
export type BrandProductFileType = "pdf" | "png" | "both";
export type BrandProductSide = "front" | "back";

export const BRAND_PRODUCT_CATEGORY_NAMES: Record<string, string> = {
  core: "Nền tảng nhận diện",
  stationery: "Văn phòng phẩm",
  "business-forms": "Biểu mẫu doanh nghiệp",
  uniforms: "Trang phục nội bộ",
  publications: "Ấn phẩm truyền thông",
  packaging: "Bao bì và quà tặng",
  architecture: "Thiết kế kiến trúc",
  events: "Nhận diện sự kiện",
  transport: "Phương tiện di chuyển",
  digital: "Nền tảng số",
  holiday: "Ấn phẩm lễ và Tết",
  gifts: "Quà tặng thương hiệu",
  "press-events": "Họp báo và triển lãm"
};

export interface BrandProductTemplate {
  id: string;
  categoryId: string;
  name: string;
  layout: BrandProductLayout;
  widthMm: number;
  heightMm: number;
  pixelWidth?: number;
  pixelHeight?: number;
  dimensions: string;
  fileType: BrandProductFileType;
}

function slug(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function products(
  categoryId: string,
  layout: BrandProductLayout,
  widthMm: number,
  heightMm: number,
  dimensions: string,
  fileType: BrandProductFileType,
  names: string[]
): BrandProductTemplate[] {
  const pixelDimensions = /^(\d+)\s*×\s*(\d+)\s*px$/i.exec(dimensions);
  return names.map(name => {
    const [pixelWidth, pixelHeight] = pixelDimensions ? pixelDimensions.slice(1).map(Number) : [];
    return {
      id: `${categoryId}-${slug(name)}`,
      categoryId,
      name,
      layout,
      widthMm,
      heightMm,
      pixelWidth,
      pixelHeight,
      dimensions,
      fileType
    };
  });
}

export const BRAND_PRODUCT_CATALOG: BrandProductTemplate[] = [
  ...products("core", "document", 210, 297, "A4 · 210 × 297 mm", "pdf", [
    "Hồ sơ nhận diện thương hiệu"
  ]),
  ...products("stationery", "document", 210, 297, "A4 · 210 × 297 mm", "pdf", [
    "Giấy tiêu đề / Letterhead", "Company profile", "Phong bì thư", "Giấy mời", "Bìa fax",
    "Template Word / PowerPoint / Excel", "Template proposal", "Báo cáo nội bộ", "Lịch treo tường / để bàn"
  ]),
  ...products("stationery", "landscape", 180, 60, "Chữ ký email · 600 × 200 px", "png", [
    "Chữ ký email"
  ]),
  ...products("stationery", "document", 148, 210, "A5 · 148 × 210 mm", "pdf", [
    "Sổ tay thương hiệu"
  ]),
  ...products("stationery", "business-card", 90, 54, "90 × 54 mm", "both", [
    "Danh thiếp cá nhân"
  ]),
  ...products("business-forms", "document", 210, 297, "A4 · 210 × 297 mm", "pdf", [
    "Hợp đồng", "Công văn", "Biên bản nghiệm thu", "Biên bản thanh lý", "Báo giá",
    "Hóa đơn giá trị gia tăng", "Phiếu thu / chi", "Hóa đơn bán lẻ", "Phiếu xuất / nhập kho",
    "Biểu mẫu nhân sự"
  ]),
  ...products("uniforms", "poster", 210, 297, "A4 · 210 × 297 mm", "both", [
    "Đồng phục nhân viên"
  ]),
  ...products("uniforms", "employee-card", 85.6, 53.98, "CR80 · 85,6 × 53,98 mm", "both", [
    "Thẻ nhân viên"
  ]),
  ...products("publications", "poster", 297, 420, "A3 · 297 × 420 mm", "both", [
    "Ấn phẩm in", "Poster", "Tạp chí nội bộ", "Cẩm nang / booklet"
  ]),
  ...products("publications", "landscape", 600, 300, "600 × 300 mm", "both", [
    "Banner", "Billboard / panel", "Quảng cáo trên phương tiện", "Quảng cáo trong tòa nhà",
    "Tài trợ sự kiện"
  ]),
  ...products("packaging", "packaging", 210, 297, "210 × 297 mm", "both", [
    "Bao bì", "Túi đựng"
  ]),
  ...products("packaging", "landscape", 80, 30, "80 × 30 mm", "both", [
    "Tem niêm phong / seal"
  ]),
  ...products("packaging", "landscape", 86, 54, "86 × 54 mm", "both", [
    "Thẻ thành viên"
  ]),
  ...products("architecture", "landscape", 600, 300, "600 × 300 mm", "both", [
    "Thiết kế ngoại thất", "Thiết kế nội thất", "Biển hiệu công ty", "Biển hiệu phòng ban",
    "Biển hiệu đại lý"
  ]),
  ...products("architecture", "landscape", 150, 100, "150 × 100 mm", "both", [
    "Cờ / biểu tượng công ty"
  ]),
  ...products("events", "landscape", 600, 300, "600 × 300 mm", "both", [
    "Quầy trưng bày", "Buồng triển lãm", "Bộ bàn ghế sự kiện", "Backdrop sự kiện", "Banner sự kiện"
  ]),
  ...products("events", "poster", 297, 420, "A3 · 297 × 420 mm", "both", [
    "Poster sự kiện"
  ]),
  ...products("transport", "landscape", 800, 300, "800 × 300 mm", "both", [
    "Xe giao hàng", "Xe đưa đón nhân viên", "Container vận chuyển"
  ]),
  ...products("digital", "landscape", 180, 60, "1200 × 400 px", "png", [
    "Website chính thức", "Landing page", "Website thương mại điện tử", "Banner quảng cáo"
  ]),
  ...products("digital", "landscape", 160, 90, "1920 × 1080 px", "png", [
    "TVC giới thiệu doanh nghiệp"
  ]),
  ...products("digital", "document", 150, 200, "600 × 800 px", "png", [
    "Email marketing"
  ]),
  ...products("digital", "square", 100, 100, "1080 × 1080 px", "png", [
    "Ảnh đại diện mạng xã hội", "Chăm sóc khách hàng"
  ]),
  ...products("holiday", "document", 148, 210, "A5 · 148 × 210 mm", "both", [
    "Thiệp chúc mừng ngày lễ", "Bao lì xì"
  ]),
  ...products("gifts", "packaging", 210, 297, "210 × 297 mm", "both", [
    "Bình giữ nhiệt", "Cốc đựng nước", "Móc khóa", "Túi vải", "Ô dù", "Bút bi / bút chì",
    "Áo mưa", "Áo phông", "Giỏ quà", "Mẫu thử sản phẩm"
  ]),
  ...products("gifts", "landscape", 180, 70, "180 × 70 mm", "both", [
    "Phiếu bảo hành", "Coupon / voucher"
  ]),
  ...products("press-events", "landscape", 800, 300, "800 × 300 mm", "both", [
    "Backdrop họp báo", "Banner họp báo", "Bàn ghế họp báo"
  ]),
  ...products("press-events", "poster", 297, 420, "A3 · 297 × 420 mm", "both", [
    "Poster họp báo"
  ])
];

export function getBrandProductTemplate(id: string) {
  return BRAND_PRODUCT_CATALOG.find(product => product.id === id);
}

export function getBrandProductSides(product: BrandProductTemplate): BrandProductSide[] {
  return product.layout === "employee-card" || product.layout === "business-card"
    ? ["front", "back"]
    : ["front"];
}

export function getBrandProductsForCategory(categoryId: string) {
  return BRAND_PRODUCT_CATALOG.filter(product => product.categoryId === categoryId);
}

export function getBrandProductRecord(identity: BrandIdentity, template: BrandProductTemplate): BrandProductRecord {
  return identity.brandProductRecords.find(record => record.id === template.id) || {
    id: template.id,
    title: template.name,
    subtitle: identity.tagline,
    content: "",
    contactName: "",
    contactTitle: "",
    phone: identity.phone,
    email: identity.email,
    website: identity.website,
    address: identity.address,
    assetUrl: "",
    assetName: "",
    assetMimeType: "",
    archived: false
  };
}

export function isBrandProductImage(record: BrandProductRecord) {
  return record.assetMimeType.startsWith("image/")
    || /\.(?:png|jpe?g|gif|webp)$/i.test(record.assetUrl);
}
