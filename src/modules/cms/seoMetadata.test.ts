import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSeoMetadata, normalizeSeoSlug } from "./seoMetadata";

test("normalizes Vietnamese SEO slugs and metadata fallbacks", () => {
  assert.equal(normalizeSeoSlug("Đổi mới & Hợp tác pháp lý", ""), "doi-moi-hop-tac-phap-ly");
  assert.deepEqual(normalizeSeoMetadata({
    title: "Hướng dẫn pháp lý",
    description: "Tóm tắt chuyên đề.",
  }), {
    seo_title: "Hướng dẫn pháp lý",
    seo_description: "Tóm tắt chuyên đề.",
    seo_slug: "huong-dan-phap-ly",
  });
});

test("bounds SEO metadata lengths", () => {
  const metadata = normalizeSeoMetadata({
    title: "T".repeat(100),
    description: "D".repeat(200),
  });
  assert.equal(metadata.seo_title.length, 70);
  assert.equal(metadata.seo_description.length, 170);
  assert.ok(metadata.seo_slug.length > 0);
});
