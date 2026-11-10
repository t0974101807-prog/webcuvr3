import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTextCorrections, suggestTextCorrections } from "./textCorrection";

test("suggests conservative Vietnamese spelling fixes without changing text automatically", () => {
  const source = "Luât sư xử lý vụ viêc; trich yếu hô sơ.";
  const suggestions = suggestTextCorrections(source);

  assert.equal(suggestions.length, 4);
  assert.equal(source, "Luât sư xử lý vụ viêc; trich yếu hô sơ.");
  assert.equal(applyTextCorrections(source, suggestions), "Luật sư xử lý vụ việc; trích yếu hồ sơ.");
});

test("rejects applying stale spelling suggestions after the text changes", () => {
  const suggestions = suggestTextCorrections("vụ viêc");
  assert.throws(() => applyTextCorrections("vụ việc", suggestions), /đã cũ/);
});
