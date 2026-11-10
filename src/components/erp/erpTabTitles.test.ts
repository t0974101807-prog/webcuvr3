import assert from "node:assert/strict";
import { test } from "node:test";
import { getERPTabTitle } from "./erpTabTitles";

test("recycle bin tab title is localized for Vietnamese and English", () => {
  assert.equal(getERPTabTitle("recycle_bin", "vi"), "Thùng rác hệ thống");
  assert.equal(getERPTabTitle("recycle_bin", "en"), "System recycle bin");
});

test("QR profile tab title matches its user-facing navigation label", () => {
  assert.equal(getERPTabTitle("qr_profiles", "vi"), "Tra cứu Hồ sơ QR");
  assert.equal(getERPTabTitle("qr_profiles", "en"), "QR Profile Search");
});

test("module titles do not expose internal tab identifiers", () => {
  const titles = [
    ["global_search", "Tìm kiếm toàn cục", "Global Search"],
    ["call_center_analytics", "Phân tích Call Center", "Call Center Analytics"],
    ["kenh_chat", "Kênh Chat", "Chat Channel"],
    ["document_scanner", "Quét & Số hóa Paperless", "Document Scanner"],
    ["activity_logs", "Nhật ký Hoạt động (Activity Logs)", "Activity Logs"],
    ["memory_monitor", "Giám sát Bộ nhớ & OOM", "Memory Monitor"],
    ["lan_topology", "Giám sát mạng LAN", "LAN Topology Monitor"],
  ] as const;

  for (const [tab, vietnameseTitle, englishTitle] of titles) {
    assert.equal(getERPTabTitle(tab, "vi"), vietnameseTitle);
    assert.equal(getERPTabTitle(tab, "en"), englishTitle);
  }
});
