import assert from "node:assert/strict";
import { test } from "node:test";
import { dedupeRecordsById, filterLitigationRecords } from "./erp/recordHelpers";

test("QR list matches litigation module filtering and alias deduplication", () => {
  const records = [
    {
      id: "HS937162356",
      masterId: "HS-2026-002",
      systemId: "HS-2026-002",
      title: "Stale alias"
    },
    {
      id: "HS-2026-002",
      masterId: "HS-2026-002",
      systemId: "HS-2026-002",
      title: "Canonical record"
    },
    {
      id: "HSDS-2026-002",
      masterId: "DS-2026-002",
      systemId: "DS-2026-002",
      practice_area: "tu_van",
      title: "Not a litigation record"
    },
    {
      id: "HS-2026-003",
      masterId: "HS-2026-003",
      systemId: "HS-2026-003",
      practice_area: "tranh_tung",
      title: "Separate record"
    }
  ];

  const result = dedupeRecordsById(filterLitigationRecords(records));

  assert.equal(result.length, 2);
  assert.equal(result[0].id, "HS937162356");
  assert.equal(result[0].title, "Stale alias");
  assert.equal(result[1].id, "HS-2026-003");
});