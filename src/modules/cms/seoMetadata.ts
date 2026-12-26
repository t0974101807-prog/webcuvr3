export type CmsSeoInput = {
  title?: unknown;
  description?: unknown;
  seo_title?: unknown;
  seo_description?: unknown;
  seo_slug?: unknown;
};

export function normalizeSeoSlug(value: unknown, fallbackTitle: unknown = ""): string {
  const source = String(value || fallbackTitle || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLocaleLowerCase("vi-VN")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
  return source.slice(0, 160);
}

export function normalizeSeoMetadata(input: CmsSeoInput) {
  const title = String(input.title || "").trim();
  const description = String(input.description || "").trim();
  const seoTitle = String(input.seo_title || "").trim() || title;
  const seoDescription = String(input.seo_description || "").trim() || description;
  return {
    seo_title: seoTitle.slice(0, 70),
    seo_description: seoDescription.slice(0, 170),
    seo_slug: normalizeSeoSlug(input.seo_slug, title),
  };
}
