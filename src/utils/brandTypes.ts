export type BrandGoldChoice = "heritage" | "bright";
export type BrandGoldArea = "website" | "application" | "collateral" | "status";
export type BrandGoldAssignments = Record<BrandGoldArea, BrandGoldChoice>;

export interface BrandColor {
  id: string;
  name: string;
  hex: string;
}

export interface BrandAsset {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  categoryId: string;
}

export interface BrandAssetCategory {
  id: string;
  name: string;
  description: string;
}

export type BrandProductSizeUnit = "px" | "mm" | "cm" | "m";
export type BrandProductSizePreset = "template" | "custom" | "A0" | "A1" | "A2" | "A3" | "A4" | "A5";
export type BrandProductSizeOrientation = "portrait" | "landscape";

export interface BrandProductRecord {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  contactName: string;
  contactTitle: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  assetUrl: string;
  assetName: string;
  assetMimeType: string;
  archived: boolean;
  sizePreset?: BrandProductSizePreset;
  sizeOrientation?: BrandProductSizeOrientation;
  customWidth?: number;
  customHeight?: number;
  customUnit?: BrandProductSizeUnit;
  lockAspectRatio?: boolean;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface CmykColor {
  c: number;
  m: number;
  y: number;
  k: number;
}

export interface BrandIdentity {
  logoUrl: string;
  logoAssets: string[];
  archivedLogoAssets: string[];
  brandAssets: BrandAsset[];
  brandProductRecords: BrandProductRecord[];
  colorPalette: BrandColor[];
  goldAssignments: BrandGoldAssignments;
  assetCategories: BrandAssetCategory[];
  companyName: string;
  legalName: string;
  tagline: string;
  logoConcept: string;
  logoClearSpace: string;
  primaryColor: string;
  accentColor: string;
  darkColor: string;
  headingFont: string;
  bodyFont: string;
  usageGuidelines: string;
  printSpecifications: string;
  website: string;
  phone: string;
  email: string;
  address: string;
}

export const BRAND_PRODUCT_SIZE_UNITS: BrandProductSizeUnit[] = ["px", "mm", "cm", "m"];
export const BRAND_PRODUCT_SIZE_PRESETS: BrandProductSizePreset[] = ["A0", "A1", "A2", "A3", "A4", "A5"];

export function isBrandProductSizeUnit(value: unknown): value is BrandProductSizeUnit {
  return typeof value === "string" && BRAND_PRODUCT_SIZE_UNITS.includes(value as BrandProductSizeUnit);
}

export function isBrandProductSizePreset(value: unknown): value is BrandProductSizePreset {
  return typeof value === "string" && (value === "template" || value === "custom" || BRAND_PRODUCT_SIZE_PRESETS.includes(value as BrandProductSizePreset));
}

export function isValidCustomBrandProductSize(width: number, height: number, unit: BrandProductSizeUnit): boolean {
  const limits: Record<BrandProductSizeUnit, number> = { px: 6000, mm: 10000, cm: 1000, m: 10 };
  const validWidth = Number.isFinite(width) && width > 0 && width <= limits[unit];
  const validHeight = Number.isFinite(height) && height > 0 && height <= limits[unit];
  return validWidth && validHeight && (unit !== "px" || width * height <= 12_000_000);
}
