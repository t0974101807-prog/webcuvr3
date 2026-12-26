import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLookerSyncPayload } from "./lookerStudioSync";

test("buildLookerSyncPayload groups case state and revenue by branch", () => {
  const payload = buildLookerSyncPayload(
    [
      { category: "Hình sự", branch: "Hà Nội", revenue: 3_000_000, status: "Active" },
      { practice_area: "Tư vấn", branch: "Hà Nội", fee: 5_000_000, status: "closed" },
    ],
    ["Chi nhánh Hà Nội", "Trụ sở chính TP. Hồ Chí Minh"],
    "2026-12-26T10:00:00.000Z",
  );

  assert.equal(payload[0]["Chi Nhánh"], "Chi nhánh Hà Nội");
  assert.equal(payload[0]["Tổng Số Hồ Sơ"], 2);
  assert.equal(payload[0]["Doanh Thu (Tr VNĐ)"], 8);
  assert.equal(payload[0]["Vụ Việc Đang Xử Lý"], 1);
  assert.equal(payload[0]["Vụ Việc Đã Đóng"], 1);
  assert.equal(payload[0]["Thời Gian Cập Nhật"], "2026-12-26T10:00:00.000Z");
  assert.equal(payload[1]["Chi Nhánh"], "Trụ sở chính TP. Hồ Chí Minh");
  assert.equal(payload[1]["Tổng Số Hồ Sơ"], 0);
});
