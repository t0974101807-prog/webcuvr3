import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getBankSettingsView,
  getPaymentScheduleEmptyMessage
} from "./PaymentCenterView";

test("payment center distinguishes missing financial data from fully collected debt", () => {
  assert.equal(
    getPaymentScheduleEmptyMessage(0, ""),
    "Chưa có hồ sơ hoặc dữ liệu thanh toán để hiển thị."
  );
  assert.equal(
    getPaymentScheduleEmptyMessage(1000000, ""),
    "Không có công nợ chưa thu theo dữ liệu đối soát."
  );
});

test("payment center explains when a search has no outstanding-debt match", () => {
  assert.equal(
    getPaymentScheduleEmptyMessage(1000000, "CASE-NOT-FOUND"),
    "Không tìm thấy công nợ chưa thu phù hợp với nội dung tìm kiếm."
  );
});

test("payment center maps bank settings from the server without claiming an unconfigured webhook is ready", () => {
  const settings = getBankSettingsView({
    companyName: "Ánh Dương",
    bankName: "Bank",
    accountNumber: "123456",
    qrTemplate: "compact2",
    webhookUrl: "https://example.test/api/payment/bank-webhook",
    accountConfigured: true,
    webhookConfigured: false,
  });

  assert.equal(settings.companyName, "Ánh Dương");
  assert.equal(settings.bankName, "Bank");
  assert.equal(settings.accountNumber, "123456");
  assert.equal(settings.webhookUrl, "https://example.test/api/payment/bank-webhook");
  assert.equal(settings.statusMessage, "Chưa cấu hình webhook trên máy chủ.");
  assert.equal(settings.isConfigured, false);
});

test("payment center reports missing server banking configuration explicitly", () => {
  const settings = getBankSettingsView(undefined);

  assert.equal(settings.isAvailable, false);
  assert.equal(settings.companyName, "Chưa cấu hình");
  assert.equal(settings.statusMessage, "Chưa nhận được cấu hình ngân hàng từ máy chủ.");
});
