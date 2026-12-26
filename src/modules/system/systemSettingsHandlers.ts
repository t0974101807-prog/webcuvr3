import db from "../../db/database";
import { DEFAULT_BRAND_IDENTITY, normalizeBrandIdentity } from "../../utils/brandIdentity";

export function getSystemBrandIdentity(_req: any, res: any) {
  try {
    const stored = db.prepare("SELECT value FROM settings WHERE key = ?").get("brand_identity") as { value?: string } | undefined;
    const parsed = stored?.value ? JSON.parse(stored.value) : DEFAULT_BRAND_IDENTITY;
    res.json({ success: true, data: normalizeBrandIdentity(parsed) });
  } catch (error: any) {
    console.error("GET /system/brand-identity error:", error);
    res.status(500).json({ success: false, error: "Không thể tải bộ nhận diện thương hiệu" });
  }
}

export function getSystemBrandTheme(_req: any, res: any) {
  try {
    const stored = db.prepare("SELECT value FROM settings WHERE key = ?").get("brand_identity") as { value?: string } | undefined;
    const identity = normalizeBrandIdentity(stored?.value ? JSON.parse(stored.value) : DEFAULT_BRAND_IDENTITY);
    res.json({ success: true, data: { goldAssignments: identity.goldAssignments } });
  } catch (error) {
    console.error("GET /system/brand-theme error:", error);
    res.status(500).json({ success: false, error: "Không thể tải cấu hình màu thương hiệu" });
  }
}

export function getSystemThemePreference(req: any, res: any) {
  const userId = Number(req.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(401).json({ success: false, error: "Xác thực không hợp lệ hoặc chưa đăng nhập" });
  }
  try {
    const key = `user_theme_preference:${userId}`;
    const stored = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value?: string } | undefined;
    const themeMode = stored?.value === "dark" ? "dark" : "light";
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, data: { themeMode } });
  } catch (error) {
    console.error("GET /system/preferences/theme error:", error);
    return res.status(500).json({ success: false, error: "Không thể tải tùy chọn giao diện" });
  }
}

export function putSystemThemePreference(req: any, res: any) {
  const userId = Number(req.user?.id);
  const themeMode = req.body?.themeMode;
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(401).json({ success: false, error: "Xác thực không hợp lệ hoặc chưa đăng nhập" });
  }
  if (themeMode !== "light" && themeMode !== "dark") {
    return res.status(400).json({ success: false, error: "Chế độ giao diện không hợp lệ" });
  }
  try {
    db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(`user_theme_preference:${userId}`, themeMode);
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, data: { themeMode } });
  } catch (error) {
    console.error("PUT /system/preferences/theme error:", error);
    return res.status(500).json({ success: false, error: "Không thể lưu tùy chọn giao diện" });
  }
}

export function putSystemBrandIdentity(req: any, res: any) {
  try {
    const brandIdentity = normalizeBrandIdentity(req.body);
    db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run("brand_identity", JSON.stringify(brandIdentity));
    res.json({ success: true, data: brandIdentity });
  } catch (error: any) {
    console.error("PUT /system/brand-identity error:", error);
    res.status(500).json({ success: false, error: "Không thể lưu bộ nhận diện thương hiệu" });
  }
}
