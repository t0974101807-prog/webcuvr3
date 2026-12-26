import assert from "node:assert/strict";
import { test } from "node:test";
import { getHeroImageOverlayStyle, normalizeContactLogoSettings, normalizeHeroImageOpacity } from "./useContactSettings";
import { OFFICIAL_BRAND_LOGO_URL } from "../utils/brandIdentity";

test("allows a fully transparent hero overlay and clamps opacity to the supported range", () => {
  assert.equal(normalizeHeroImageOpacity(0), 0);
  assert.equal(normalizeHeroImageOpacity(100), 100);
  assert.equal(normalizeHeroImageOpacity(-1), 0);
  assert.equal(normalizeHeroImageOpacity(120), 100);
  assert.equal(normalizeHeroImageOpacity("invalid"), 100);
});

test("removes all overlay opacity when the hero setting is zero", () => {
  const style = getHeroImageOverlayStyle(0);

  assert.equal(style.opacity, 0);
  assert.ok(style.backgroundImage.includes("radial-gradient"));
});

test("keeps explicitly removed CMS logos empty after settings reload", () => {
  assert.deepEqual(normalizeContactLogoSettings({
    logo_url: "",
    logo_cms_url: "",
    logo_portal_url: ""
  }), {
    logo_url: "",
    logo_cms_url: "",
    logo_portal_url: ""
  });
});

test("uses legacy logo values only when a separate logo setting is absent", () => {
  assert.deepEqual(normalizeContactLogoSettings({
    logo_url: "/uploads/company-logo.png",
    logo_cms_url: ""
  }), {
    logo_url: "/uploads/company-logo.png",
    logo_cms_url: "",
    logo_portal_url: "/uploads/company-logo.png"
  });
});

test("keeps a saved secure-upload logo instead of reverting to the legacy logo", () => {
  const uploadedLogo = "/api/secure-files/private-123e4567-e89b-12d3-a456-426614174000.png?token=eyJhbGciOiJIUzI1NiJ9.signature";
  assert.deepEqual(normalizeContactLogoSettings({
    logo_url: OFFICIAL_BRAND_LOGO_URL,
    logo_portal_url: uploadedLogo
  }), {
    logo_url: OFFICIAL_BRAND_LOGO_URL,
    logo_cms_url: OFFICIAL_BRAND_LOGO_URL,
    logo_portal_url: uploadedLogo
  });
});

test("uses official defaults when the server has no stored logo settings", () => {
  assert.deepEqual(normalizeContactLogoSettings({}), {
    logo_url: OFFICIAL_BRAND_LOGO_URL,
    logo_cms_url: OFFICIAL_BRAND_LOGO_URL,
    logo_portal_url: OFFICIAL_BRAND_LOGO_URL
  });
});
