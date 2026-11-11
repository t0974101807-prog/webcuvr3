import assert from "node:assert/strict";
import { test } from "node:test";
import { formatVndAmount } from "./CourtFeeCalculator";

test("formats court fees with the Vietnamese đồng abbreviation after the amount", () => {
  assert.equal(formatVndAmount(300_000), "300.000 đ");
  assert.equal(formatVndAmount(1_234_567), "1.234.567 đ");
});
