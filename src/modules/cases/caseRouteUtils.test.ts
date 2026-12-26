import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeCursor, decodeCursor, normalizeIdentityLookup, normalizeIdentityDate } from "./caseRouteUtils";

test("case route cursor and identity helpers remain stable", () => {
  const cursor = encodeCursor({ id: 42, page: 3 });
  assert.deepEqual(decodeCursor(cursor), { id: 42, page: 3 });
  assert.equal(decodeCursor("%%%"), null);
  assert.equal(normalizeIdentityLookup("Nguyễn Đình 2026"), "nguyendinh2026");
  assert.equal(normalizeIdentityDate("26/12/2026"), "20261226");
  assert.equal(normalizeIdentityDate("2026-12-26"), "20261226");
});
