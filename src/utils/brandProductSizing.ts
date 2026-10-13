import type { BrandProductRecord, BrandProductSizePreset, BrandProductSizeUnit } from "./brandIdentity";
import type { BrandProductTemplate } from "./brandProducts";

export const BRAND_PRODUCT_SIZE_UNITS: BrandProductSizeUnit[] = ["px", "mm", "cm", "m"];
export const BRAND_PRODUCT_SIZE_PRESETS: BrandProductSizePreset[] = ["A0", "A1", "A2", "A3", "A4", "A5"];

const A_SERIES_SIZES_MM: Record<Exclude<BrandProductSizePreset, "template" | "custom">, { widthMm: number; heightMm: number }> = {
  A0: { widthMm: 841, heightMm: 1189 },
  A1: { widthMm: 594, heightMm: 841 },
  A2: { widthMm: 420, heightMm: 594 },
  A3: { widthMm: 297, heightMm: 420 },
  A4: { widthMm: 210, heightMm: 297 },
  A5: { widthMm: 148, heightMm: 210 },
};

const MAX_CUSTOM_DIMENSION: Record<BrandProductSizeUnit, number> = {
  px: 6000,
  mm: 10000,
  cm: 1000,
  m: 10,
};

const UNIT_TO_MM: Record<BrandProductSizeUnit, number> = {
  px: 25.4 / 96,
  mm: 1,
  cm: 10,
  m: 1000,
};

export function isBrandProductSizeUnit(value: unknown): value is BrandProductSizeUnit {
  return typeof value === "string" && BRAND_PRODUCT_SIZE_UNITS.includes(value as BrandProductSizeUnit);
}

export function isBrandProductSizePreset(value: unknown): value is BrandProductSizePreset {
  return typeof value === "string" && (value === "template" || value === "custom" || BRAND_PRODUCT_SIZE_PRESETS.includes(value as BrandProductSizePreset));
}

export function isValidBrandProductSizeDimension(value: number, unit: BrandProductSizeUnit) {
  return Number.isFinite(value) && value > 0 && value <= MAX_CUSTOM_DIMENSION[unit];
}

export function isValidCustomBrandProductSize(width: number, height: number, unit: BrandProductSizeUnit) {
  return isValidBrandProductSizeDimension(width, unit)
    && isValidBrandProductSizeDimension(height, unit)
    && (unit !== "px" || width * height <= 12_000_000);
}

export function convertBrandProductDimensions(
  width: number,
  height: number,
  from: BrandProductSizeUnit,
  to: BrandProductSizeUnit
) {
  const conversion = UNIT_TO_MM[from] / UNIT_TO_MM[to];
  return { width: width * conversion, height: height * conversion };
}

export function resizeBrandProductDimensions(
  width: number,
  height: number,
  changedDimension: "width" | "height",
  value: number,
  lockAspectRatio: boolean
) {
  if (!lockAspectRatio || !Number.isFinite(value) || value <= 0 || width <= 0 || height <= 0) {
    return changedDimension === "width" ? { width: value, height } : { width, height: value };
  }
  return changedDimension === "width"
    ? { width: value, height: height * value / width }
    : { width: width * value / height, height: value };
}

function formatDimension(value: number) {
  return Number(value.toFixed(2)).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
}

export function getBrandProductSize(product: BrandProductTemplate, record: Pick<
  BrandProductRecord,
  "id" | "sizePreset" | "sizeOrientation" | "customWidth" | "customHeight" | "customUnit"
>): BrandProductTemplate {
  if (!record.sizePreset || record.sizePreset === "template") return product;

  if (record.sizePreset === "custom") {
    const { customWidth, customHeight, customUnit } = record;
    if (typeof customWidth !== "number" || typeof customHeight !== "number" || !customUnit
      || !isValidCustomBrandProductSize(customWidth, customHeight, customUnit)) return product;

    const widthMm = customWidth * UNIT_TO_MM[customUnit];
    const heightMm = customHeight * UNIT_TO_MM[customUnit];
    const pixelWidth = customUnit === "px" ? Math.round(customWidth) : undefined;
    const pixelHeight = customUnit === "px" ? Math.round(customHeight) : undefined;
    const printDimensions = `${formatDimension(widthMm)} × ${formatDimension(heightMm)} mm`;
    const dimensions = customUnit === "px"
      ? `${Math.round(customWidth)} × ${Math.round(customHeight)} px · ${printDimensions}`
      : `${formatDimension(customWidth)} × ${formatDimension(customHeight)} ${customUnit}`;

    return { ...product, widthMm, heightMm, pixelWidth, pixelHeight, dimensions };
  }

  if (!BRAND_PRODUCT_SIZE_PRESETS.includes(record.sizePreset)) return product;
  const size = A_SERIES_SIZES_MM[record.sizePreset];
  const defaultOrientation = product.widthMm >= product.heightMm ? "landscape" : "portrait";
  const orientation = record.sizeOrientation || defaultOrientation;
  const landscape = orientation === "landscape";
  const widthMm = landscape ? size.heightMm : size.widthMm;
  const heightMm = landscape ? size.widthMm : size.heightMm;

  return {
    ...product,
    widthMm,
    heightMm,
    pixelWidth: undefined,
    pixelHeight: undefined,
    dimensions: `${record.sizePreset} · ${formatDimension(widthMm)} × ${formatDimension(heightMm)} mm`,
  };
}
