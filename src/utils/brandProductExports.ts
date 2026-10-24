import { jsPDF } from "jspdf";
import type { BrandIdentity, BrandProductRecord } from "./brandIdentity";
import type { BrandProductFileType, BrandProductTemplate } from "./brandProducts";
import {
  BRAND_PRODUCT_CATALOG,
  BRAND_PRODUCT_CATEGORY_NAMES,
  getBrandProductRecord,
  getBrandProductSides
} from "./brandProducts";
import { renderBrandProductCanvas } from "./brandProductRenderer";
import { canvasToCmykPrintPdf } from "./printReadyCardPdf";
import { getBrandProductSize } from "./brandProductSizing";

export const BRAND_CATALOGUE_PRINT_NOTICE =
  "Bản xem trước RGB; CMYK tổng quát, cần hiệu chỉnh ICC/Pantone theo nhà in.";

export function getCataloguePreviewPlacement(widthMm: number, heightMm: number) {
  const bounds = { xMm: 15, yMm: 43, widthMm: 180, heightMm: 237 };
  const scale = Math.min(bounds.widthMm / widthMm, bounds.heightMm / heightMm);
  const width = widthMm * scale;
  const height = heightMm * scale;
  return {
    xMm: bounds.xMm + (bounds.widthMm - width) / 2,
    yMm: bounds.yMm + (bounds.heightMm - height) / 2,
    widthMm: width,
    heightMm: height
  };
}

function safeFilename(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "an-pham";
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadBrandProduct(
  fileType: Exclude<BrandProductFileType, "both">,
  product: BrandProductTemplate,
  record: BrandProductRecord,
  brand: BrandIdentity
) {
  product = getBrandProductSize(product, record);
  const sides = getBrandProductSides(product);
  const canvases = await Promise.all(sides.map(side => renderBrandProductCanvas(product, record, brand, side, { purpose: "print" })));
  const filename = safeFilename(product.name);
  if (fileType === "png") {
    canvases.forEach((canvas, index) => {
      const sideSuffix = canvases.length > 1 ? `-${sides[index] === "front" ? "mat-truoc" : "mat-sau"}` : "";
      downloadDataUrl(canvas.toDataURL("image/png"), `${filename}${sideSuffix}-RGB.png`);
    });
    return;
  }

  const pdf = new jsPDF({
    orientation: product.widthMm >= product.heightMm ? "landscape" : "portrait",
    unit: "mm",
    format: [product.widthMm, product.heightMm],
    compress: true
  });
  canvases.forEach((canvas, index) => {
    if (index > 0) {
      pdf.addPage(
        [product.widthMm, product.heightMm],
        product.widthMm >= product.heightMm ? "landscape" : "portrait"
      );
    }
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, product.widthMm, product.heightMm);
  });
  pdf.setProperties({ title: product.name, subject: "Ấn phẩm nhận diện thương hiệu Ánh Dương Law" });
  pdf.save(`${filename}-RGB.pdf`);
}

export async function downloadBrandProductCmyk(
  product: BrandProductTemplate,
  record: BrandProductRecord,
  brand: BrandIdentity
) {
  product = getBrandProductSize(product, record);
  const sides = getBrandProductSides(product);
  const canvases = await Promise.all(sides.map(side => renderBrandProductCanvas(product, record, brand, side, { purpose: "print" })));
  const pdf = canvasToCmykPrintPdf(canvases, product.widthMm, product.heightMm);
  downloadBlob(pdf, `${safeFilename(product.name)}-${sides.length > 1 ? "hai-mat-" : ""}CMYK.pdf`);
}

export async function downloadBrandProductSource(record: BrandProductRecord) {
  const response = await fetch(record.assetUrl);
  if (!response.ok) throw new Error(`Không thể tải tệp "${record.assetName}".`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = record.assetName || "tep-an-pham";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function drawCatalogueCover(pdf: jsPDF, brand: BrandIdentity, productCount: number) {
  const pageWidth = 210;
  const pageHeight = 297;
  pdf.setFillColor(brand.primaryColor);
  pdf.rect(0, 0, pageWidth, pageHeight, "F");
  pdf.setDrawColor(brand.accentColor);
  pdf.setLineWidth(1.2);
  pdf.rect(12, 12, pageWidth - 24, pageHeight - 24);
  addCatalogueText(pdf, brand.companyName, 20, 91, 170, 28, brand.accentColor, { align: "center", fontFamily: brand.headingFont, bold: true });
  addCatalogueText(pdf, "BỘ ẤN PHẨM NHẬN DIỆN", 20, 127, 170, 23, "#FFFFFF", { align: "center", fontFamily: brand.headingFont, bold: true });
  addCatalogueText(pdf, "THƯƠNG HIỆU", 20, 139, 170, 23, "#FFFFFF", { align: "center", fontFamily: brand.headingFont, bold: true });
  addCatalogueText(pdf, brand.tagline, 20, 155, 170, 12, "#FFFFFF", { align: "center", fontFamily: brand.bodyFont });
  addCatalogueText(pdf, `${productCount} mẫu ấn phẩm · Bản xem trước RGB`, 20, 178, 170, 10, "#FFFFFF", { align: "center" });
  addCatalogueText(pdf, BRAND_CATALOGUE_PRINT_NOTICE, 18, 191, 174, 8, "#FFFFFF", { align: "center" });

  const swatchWidth = 42;
  const startX = (pageWidth - swatchWidth * Math.min(brand.colorPalette.length, 4) - 8 * (Math.min(brand.colorPalette.length, 4) - 1)) / 2;
  brand.colorPalette.slice(0, 4).forEach((color, index) => {
    const x = startX + index * (swatchWidth + 8);
    pdf.setFillColor(color.hex);
    pdf.rect(x, 211, swatchWidth, 22, "F");
    addCatalogueText(pdf, color.name.slice(0, 28), x, 239, swatchWidth, 7, "#FFFFFF", { align: "center" });
    addCatalogueText(pdf, color.hex, x, 244, swatchWidth, 7, "#FFFFFF", { align: "center" });
  });
  addCatalogueText(pdf, brand.legalName, 20, 268, 170, 9, "#FFFFFF", { align: "center" });
}

function addCatalogueText(
  pdf: jsPDF,
  text: string,
  xMm: number,
  baselineMm: number,
  widthMm: number,
  fontSizePt: number,
  color: string,
  options: { align?: CanvasTextAlign; fontFamily?: string; bold?: boolean } = {}
) {
  const pixelsPerMm = 12;
  const fontSizePx = fontSizePt * pixelsPerMm * 25.4 / 72;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(widthMm * pixelsPerMm);
  canvas.height = Math.ceil(fontSizePx * 1.25);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Trình duyệt không thể tạo chữ Unicode cho catalog.");

  context.font = `${options.bold ? "bold " : ""}${fontSizePx}px "${options.fontFamily || "Arial"}", sans-serif`;
  context.fillStyle = color;
  context.textAlign = options.align || "left";
  context.textBaseline = "alphabetic";
  const textX = options.align === "center" ? canvas.width / 2 : options.align === "right" ? canvas.width : 0;
  context.fillText(text, textX, canvas.height * 0.8, canvas.width);
  const heightMm = canvas.height / pixelsPerMm;
  pdf.addImage(canvas.toDataURL("image/png"), "PNG", xMm, baselineMm - heightMm * 0.8, widthMm, heightMm);
}

function drawCatalogueProductPage(
  pdf: jsPDF,
  brand: BrandIdentity,
  product: BrandProductTemplate,
  side: "front" | "back",
  imageData: string
) {
  const placement = getCataloguePreviewPlacement(product.widthMm, product.heightMm);
  const sideLabel = side === "front" ? "Mặt trước" : "Mặt sau";
  const category = BRAND_PRODUCT_CATEGORY_NAMES[product.categoryId] || product.categoryId;

  pdf.addPage("a4", "portrait");
  addCatalogueText(pdf, product.name, 15, 19, 180, 18, brand.primaryColor, { fontFamily: brand.headingFont, bold: true });
  addCatalogueText(pdf, `${category} · ${product.dimensions} · ${sideLabel}`, 15, 28, 180, 9, brand.darkColor);
  pdf.setDrawColor(brand.accentColor);
  pdf.setLineWidth(0.5);
  pdf.line(15, 34, 195, 34);
  pdf.addImage(imageData, "PNG", placement.xMm, placement.yMm, placement.widthMm, placement.heightMm);
  addCatalogueText(pdf, brand.legalName, 15, 289, 180, 8, brand.darkColor);
}

export async function downloadCompleteBrandCatalogue(brand: BrandIdentity) {
  const activeProducts = BRAND_PRODUCT_CATALOG
    .map(product => ({ product, record: getBrandProductRecord(brand, product) }))
    .filter(({ record }) => !record.archived);
  if (!activeProducts.length) throw new Error("Không có ấn phẩm đang hoạt động để đưa vào catalog.");

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  pdf.setProperties({
    title: `Bộ ấn phẩm nhận diện thương hiệu ${brand.companyName}`,
    subject: "Catalog ấn phẩm truyền thông và nhận diện thương hiệu Ánh Dương Law",
    author: brand.legalName
  });
  drawCatalogueCover(pdf, brand, activeProducts.length);

  for (const { product, record } of activeProducts) {
    const sides = getBrandProductSides(product);
    const sizedProduct = getBrandProductSize(product, record);
    for (const side of sides) {
      const canvas = await renderBrandProductCanvas(product, record, brand, side);
      drawCatalogueProductPage(pdf, brand, sizedProduct, side, canvas.toDataURL("image/png"));
    }
  }

  pdf.save(`${safeFilename(brand.companyName)}-catalog-an-pham-nhan-dien-RGB.pdf`);
}
