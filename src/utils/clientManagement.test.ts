import assert from "node:assert/strict";
import { test } from "node:test";
import { buildClientRows } from "./clientManagement";

test("client rows include registered accounts only, not case-derived names", () => {
  const rows = buildClientRows(
    [{ id: 685, name: "Khách hàng", phone: "0502995886" }],
    {
      "Khách hàng": { totalCases: 1, activeCases: 1 },
      "Nguyễn Văn An": { totalCases: 2, activeCases: 1 }
    },
    ""
  );

  assert.deepEqual(rows.map(row => row.name), ["Khách hàng"]);
  assert.equal(rows[0].stats.totalCases, 1);
});

test("client rows remain empty until a registered account exists", () => {
  const rows = buildClientRows(
    [],
    { "CÔNG TY CP NAM HÀ": { totalCases: 1, activeCases: 1 } },
    ""
  );

  assert.deepEqual(rows, []);
});
