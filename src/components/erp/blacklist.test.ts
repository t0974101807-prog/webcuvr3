import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_BLACKLIST_KEYWORDS,
  findBlacklistKeywordMatches,
  parseBlacklistKeywords
} from "./blacklist";

test("matches keywords regardless of Vietnamese diacritics and letter case", () => {
  assert.deepEqual(
    findBlacklistKeywordMatches("Trễ Hạn xử lý hồ sơ", ["tre han"]),
    ["tre han"]
  );
});

test("deduplicates equivalent keywords and ignores empty or non-string entries", () => {
  assert.deepEqual(
    parseBlacklistKeywords('[" Vi phạm ", "vi pham", "", 42]'),
    ["Vi phạm"]
  );
});

test("uses the standard blacklist when no saved list exists and rejects malformed saved data", () => {
  assert.deepEqual(parseBlacklistKeywords(null), DEFAULT_BLACKLIST_KEYWORDS);
  assert.throws(() => parseBlacklistKeywords("{"));
});
