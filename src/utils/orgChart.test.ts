import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveOrgChartFromUsers, flattenOrgChart, isInternalOrgChartUser } from "./orgChart";

test("derives internal org hierarchy from manager_id", () => {
  const chart = deriveOrgChartFromUsers([
    { id: 1, name: "Director", role: "director", manager_id: null, title: "Giám đốc", practice_areas: "Ban giám đốc", avatar: "root.png" },
    { id: 2, name: "Litigation Head", role: "head_of_department", manager_id: 1, title: "Trưởng phòng Tố tụng", practice_areas: "Tranh tụng" },
    { id: 3, name: "Lawyer", role: "lawyer", manager_id: 2, title: "Luật sư", practice_areas: "Tranh tụng" },
    { id: 4, name: "Customer", role: "client", account_type: "CUSTOMER", manager_id: 1 },
  ]);

  assert.ok(chart);
  assert.equal(chart.id, "1");
  assert.equal(chart.name, "Director");
  assert.equal(chart.children.length, 1);
  assert.equal(chart.children[0].name, "Litigation Head");
  assert.equal(chart.children[0].children[0].name, "Lawyer");
  assert.equal(flattenOrgChart(chart).length, 3);
});

test("stops manager cycles and excludes external accounts", () => {
  const chart = deriveOrgChartFromUsers([
    { id: 10, name: "A", role: "manager", manager_id: 11 },
    { id: 11, name: "B", role: "manager", manager_id: 10 },
    { id: 12, name: "Partner", role: "partner", account_type: "PARTNER", manager_id: 10 },
  ]);

  assert.ok(chart);
  assert.equal(flattenOrgChart(chart).length, 2);
  assert.equal(isInternalOrgChartUser({ id: 12, role: "partner", account_type: "PARTNER" }), false);
});

test("returns null when no internal employee exists", () => {
  assert.equal(deriveOrgChartFromUsers([
    { id: 1, name: "Client", role: "client", account_type: "CUSTOMER" },
  ]), null);
});
