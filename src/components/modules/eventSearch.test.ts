import assert from "node:assert/strict";
import { test } from "node:test";
import { filterEventsBySearch } from "./eventSearch";

test("returns all events when the search query is empty", () => {
  const events = [{ title: "Họp khách hàng" }, { title: "Nộp hồ sơ" }];

  assert.deepEqual(filterEventsBySearch(events, "  "), events);
});

test("matches event text without requiring Vietnamese diacritics", () => {
  const events = [
    { title: "Hòa giải tranh chấp", location: "Phòng họp A" },
    { title: "Nộp hồ sơ", location: "Tòa án" },
  ];

  assert.deepEqual(filterEventsBySearch(events, "hoa giai"), [events[0]]);
});

test("matches event type, notes, and time as well as title", () => {
  const events = [
    { title: "Lịch làm việc", type: "Tòa án", notes: "Phiên xử lúc 14:30" },
    { title: "Họp nội bộ", type: "Họp", notes: "Chuẩn bị báo cáo" },
  ];

  assert.deepEqual(filterEventsBySearch(events, "14:30"), [events[0]]);
  assert.deepEqual(filterEventsBySearch(events, "toa an"), [events[0]]);
});

test("returns no events when no searchable fields match", () => {
  const events = [{ title: "Họp khách hàng" }];

  assert.deepEqual(filterEventsBySearch(events, "hợp đồng"), []);
});
