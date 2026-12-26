import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWorkforceAnalytics } from "./workforceAnalytics";

const period = { startDate: "2026-01-01", endDate: "2026-12-31", year: 2026 };

test("workforce analytics count only effective insurance transitions and group active staff", () => {
  const employees = [
    { id: 1, contract_type: "Không xác định", title: "Luật sư", start_date: "2022-02-01" },
    { id: 2, contract_type: "Có thời hạn", title: "Trợ lý", start_date: "2026-08-01" },
  ];
  const events = [
    { id: "a", employee_id: 1, event_type: "insurance_join", effective_date: "2025-01-01", contract_type: "Không xác định", title: "Luật sư" },
    { id: "b", employee_id: 1, event_type: "insurance_increase", effective_date: "2026-02-01", previous_base: 10_000_000, new_base: 12_000_000 },
    { id: "b2", employee_id: 1, event_type: "insurance_increase", effective_date: "2026-02-15", previous_base: 12_000_000, new_base: 13_000_000 },
    { id: "c", employee_id: 2, event_type: "official_contract", effective_date: "2026-04-01" },
    { id: "d", employee_id: 2, event_type: "insurance_join", effective_date: "2026-05-01", previous_base: 0, new_base: 8_000_000 },
    { id: "e", employee_id: 1, event_type: "insurance_stop", effective_date: "2026-09-01", previous_base: 12_000_000, new_base: 0 },
  ];

  const stats = buildWorkforceAnalytics(employees, events, period);

  assert.equal(stats.activeParticipants, 1);
  assert.equal(stats.officialContracts, 1);
  assert.equal(stats.insuranceJoins, 1);
  assert.equal(stats.insuranceIncreases, 1);
  assert.equal(stats.insuranceStops, 1);
  assert.equal(stats.baseIncrease, 11_000_000);
  assert.equal(stats.baseDecrease, 12_000_000);
  assert.deepEqual(stats.breakdowns.title, [{ label: "Trợ lý", count: 1 }]);
  assert.deepEqual(stats.workforceBreakdowns.title, [
    { label: "Luật sư", count: 1 },
    { label: "Trợ lý", count: 1 },
  ]);
  assert.deepEqual(stats.breakdowns.insuranceTenure, [{ label: "Dưới 1 năm", count: 1 }]);
  assert.equal(stats.monthlyTrend[3].officialContracts, 1);
  assert.equal(stats.monthlyTrend[4].insuranceJoins, 1);
});

test("an insurance decrease still counts the employee as participating", () => {
  const stats = buildWorkforceAnalytics([], [
    { id: "a", employee_id: 1, event_type: "insurance_decrease", effective_date: "2026-04-15", previous_base: 12_000_000, new_base: 9_000_000 },
  ], period);

  assert.equal(stats.activeParticipants, 1);
  assert.equal(stats.insuranceDecreases, 1);
  assert.equal(stats.baseDecrease, 3_000_000);
  assert.deepEqual(stats.breakdowns.insuranceTenure, [{ label: "Thiếu mốc báo tăng BHXH", count: 1 }]);
});

test("events outside the selected period do not affect flow counts", () => {
  const stats = buildWorkforceAnalytics([], [
    { id: "a", employee_id: 1, event_type: "insurance_join", effective_date: "2025-12-31" },
    { id: "b", employee_id: 1, event_type: "insurance_increase", effective_date: "2027-01-01" },
  ], period);

  assert.equal(stats.insuranceJoins, 0);
  assert.equal(stats.insuranceIncreases, 0);
  assert.equal(stats.activeParticipants, 1);
});