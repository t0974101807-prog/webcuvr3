import assert from "node:assert/strict";
import { test } from "node:test";
import { compareDocumentText, DOCUMENT_TEXT_MATCH_THRESHOLD } from "./documentRegistryQuality";

test("compares the complete registered text rather than only its title", () => {
  const result = compareDocumentText(
    "Hợp đồng dịch vụ pháp lý. Điều khoản về phạm vi, trách nhiệm, thanh toán, bảo mật, chấm dứt và giải quyết tranh chấp.",
    "Hợp đồng dịch vụ pháp lý",
  );

  assert.equal(result.matches, false);
  assert.ok(result.coverage < DOCUMENT_TEXT_MATCH_THRESHOLD);
});

test("normalizes formatting, case, and Vietnamese diacritics before comparing", () => {
  const result = compareDocumentText(
    "Hợp đồng dịch vụ pháp lý\nĐiều 1: Phạm vi công việc.",
    "HOP DONG   DICH VU PHAP LY. Dieu 1:\nPham vi cong viec!",
  );

  assert.equal(result.matches, true);
  assert.equal(result.coverage, 1);
  assert.deepEqual(result.missingKeywords, []);
});

test("accepts text at exactly the 90 percent similarity threshold", () => {
  const original = Array.from({ length: 20 }, (_, index) => `referenceword${index}`);
  const uploaded = [
    ...original.slice(0, 18),
    "differentword18",
    "differentword19",
  ];

  const result = compareDocumentText(original.join(" "), uploaded.join(" "));

  assert.equal(DOCUMENT_TEXT_MATCH_THRESHOLD, 0.9);
  assert.equal(result.coverage, 0.9);
  assert.equal(result.matches, true);
});

test("flags text below the 90 percent similarity threshold", () => {
  const original = Array.from({ length: 20 }, (_, index) => `referenceword${index}`);
  const uploaded = [
    ...original.slice(0, 17),
    "differentword17",
    "differentword18",
    "differentword19",
  ];

  const result = compareDocumentText(original.join(" "), uploaded.join(" "));

  assert.ok(result.coverage < DOCUMENT_TEXT_MATCH_THRESHOLD);
  assert.equal(result.matches, false);
  assert.ok(result.missingKeywords.length > 0);
});

test("never treats an empty or unextractable source as a match", () => {
  assert.deepEqual(compareDocumentText("", "some uploaded text"), {
    matches: false,
    coverage: 0,
    comparedKeywords: [],
    missingKeywords: [],
  });
  assert.equal(compareDocumentText("registered source", "").matches, false);
});
