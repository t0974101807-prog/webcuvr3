import assert from "node:assert/strict";
import { test } from "node:test";
import { buildEmployeeCardUpdatePayload } from "./employeeCardProfile";

test("builds a profile update from editable employee card fields only", () => {
  const employee = {
    id: 12,
    username: "staff.login",
    role: "employee",
    name: "Nguyễn An",
    staff_code: "AD012",
    title: "Luật sư",
    branch: "Hà Nội",
    phone: "0900000000",
    email: "an@example.vn",
    start_date: "2025-01-15",
    practice_areas: "Tư vấn",
    avatar: "data:image/png;base64,abc"
  };
  const payload = buildEmployeeCardUpdatePayload(employee);

  assert.deepEqual(payload, {
    name: "Nguyễn An",
    staff_code: "AD012",
    title: "Luật sư",
    branch: "Hà Nội",
    phone: "0900000000",
    email: "an@example.vn",
    start_date: "2025-01-15",
    practice_areas: "Tư vấn",
    avatar: "data:image/png;base64,abc"
  });
});
