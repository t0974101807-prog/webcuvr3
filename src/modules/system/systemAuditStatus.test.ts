import assert from "node:assert/strict";
import { test } from "node:test";
import { getSystemAuditStatus } from "./systemAuditStatus";

test("system audit status reflects rejected logins and blocked actions", () => {
  assert.equal(getSystemAuditStatus("Đăng nhập thất bại", "FAILURE"), "Thất bại");
  assert.equal(getSystemAuditStatus("Đăng nhập thành công", "SUCCESS"), "Thành công");
  assert.equal(getSystemAuditStatus("Truy cập bị chặn", "FAILURE"), "Đã chặn");
  assert.equal(getSystemAuditStatus("VIEW_CALL_LOGS", null), "Chưa xác định");
});
