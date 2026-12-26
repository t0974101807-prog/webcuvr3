import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

if (process.env.NODE_ENV === "test" && process.env.SQLITE_DATA_DIR && !process.env.SQLITE_DB_PATH) {
  process.env.SQLITE_DB_PATH = path.resolve(process.env.SQLITE_DATA_DIR, "lawfirm.db");
}

if (process.env.NODE_ENV !== "test" || !process.env.SQLITE_DATA_DIR || !process.env.SQLITE_DB_PATH) {
  throw new Error("Payment repository tests require isolated SQLite test paths.");
}

const { paymentRepository } = await import("./payment.repository");

test("updates a schedule QR URL when its payment amount changes", () => {
  const schedule = {
    payment_id: "PAY-QR-UPDATE",
    case_id: "CASE-QR-UPDATE",
    case_code: "HS2026001",
    payment_ref: "HS2026001-DP01",
    type: "DP" as const,
    round: 1,
    percentage: 30,
    amount: 300_000,
    due_date: "2026-10-23",
    status: "Waiting Payment",
    notes: "Deposit",
  };

  paymentRepository.createSchedule({
    ...schedule,
    qr_code_url: "https://qr.example/amount/300000",
  });

  const updated = paymentRepository.createSchedule({
    ...schedule,
    amount: 400_000,
    qr_code_url: "https://qr.example/amount/400000",
  });

  assert.equal(updated.amount, 400_000);
  assert.equal(updated.qr_code_url, "https://qr.example/amount/400000");
});
