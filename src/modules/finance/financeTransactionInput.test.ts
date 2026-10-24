import test from "node:test";
import assert from "node:assert/strict";
import { parseFinanceTransactionInput } from "./financeTransactionInput";

test("accepts and normalizes a valid income transaction", () => {
  assert.deepEqual(
    parseFinanceTransactionInput({
      type: "thu",
      amount: "1250000",
      category: " Phí dịch vụ ",
      description: "Phí tư vấn hồ sơ",
      date: "2026-10-03",
    }),
    {
      success: true,
      data: {
        type: "thu",
        amount: 1_250_000,
        category: "Phí dịch vụ",
        description: "Phí tư vấn hồ sơ",
        date: "2026-10-03",
      },
    },
  );
});

test("rejects transaction types outside the ledger income and expense types", () => {
  assert.equal(
    parseFinanceTransactionInput({
      type: "refund",
      amount: 100,
      category: "Chi khác",
      description: "Invalid type",
      date: "2026-10-03",
    }).success,
    false,
  );
});

test("rejects non-positive or non-finite transaction amounts", () => {
  for (const amount of [0, -1, "NaN", "Infinity", Number.MAX_VALUE]) {
    assert.equal(
      parseFinanceTransactionInput({
        type: "chi",
        amount,
        category: "Chi khác",
        description: "Invalid amount",
        date: "2026-10-03",
      }).success,
      false,
    );
  }
});

test("rejects missing ledger descriptions and invalid calendar dates", () => {
  const validInput = {
    type: "chi",
    amount: 100,
    category: "Chi khác",
    description: "Chi phí vận hành",
    date: "2026-10-03",
  };

  assert.equal(
    parseFinanceTransactionInput({ ...validInput, description: "   " }).success,
    false,
  );
  assert.equal(
    parseFinanceTransactionInput({ ...validInput, date: "2026-02-30" }).success,
    false,
  );
});
