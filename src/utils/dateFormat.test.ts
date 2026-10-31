import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDateDDMMYYYY, formatLocalDateISO, normalizeDateOnly, parseLocalDate, toLocalDateKey } from "./dateFormat";

test("formats a date-only value using the current local calendar day", () => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "Pacific/Kiritimati";

  try {
    assert.equal(formatLocalDateISO(new Date("2026-10-04T15:00:00.000Z")), "2026-10-05");
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("pads month and day in local date input values", () => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "UTC";

  try {
    assert.equal(formatLocalDateISO(new Date("2026-02-03T12:00:00.000Z")), "2026-02-03");
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("parses date-only form values at local midnight", () => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "Pacific/Honolulu";

  try {
    const parsed = parseLocalDate("2026-10-05");
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 9);
    assert.equal(parsed.getDate(), 5);
    assert.equal(parsed.getHours(), 0);
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("uses the local calendar day for dashboard date comparisons", () => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";

  try {
    assert.equal(toLocalDateKey("2026-10-06"), "2026-10-06");
    assert.equal(toLocalDateKey("2026-10-06T00:30:00+07:00"), "2026-10-05");
    assert.equal(toLocalDateKey("2026-02-30"), null);
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("rejects invalid ISO calendar dates", () => {
  assert.equal(Number.isNaN(parseLocalDate("2026-02-30").getTime()), true);
});

test("normalizes Vietnamese spreadsheet date strings without locale ambiguity", () => {
  assert.equal(normalizeDateOnly("04/10/2026"), "2026-10-04");
});

test("formats date-only values consistently for Vietnamese users", () => {
  assert.equal(formatDateDDMMYYYY("2026-10-04"), "04/10/2026");
  assert.equal(formatDateDDMMYYYY("2026-10-04T00:00:00.000Z"), "04/10/2026");
  assert.equal(formatDateDDMMYYYY("invalid"), "");
});

test("accepts valid Vietnamese date input and rejects invalid calendar dates", () => {
  assert.equal(normalizeDateOnly("4/10/2026"), "2026-10-04");
  assert.equal(normalizeDateOnly("31/02/2026"), null);
});

test("normalizes Excel serial date values instead of treating them as milliseconds", () => {
  assert.equal(normalizeDateOnly(46299), "2026-10-04");
});

test("rejects malformed or unsupported imported dates", () => {
  assert.equal(normalizeDateOnly("31/02/2026"), null);
  assert.equal(normalizeDateOnly("not a date"), null);
  assert.equal(normalizeDateOnly(null), null);
});
