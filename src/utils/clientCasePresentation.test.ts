import assert from "node:assert/strict";
import test from "node:test";
import { getClientCaseSummary, getClientCaseTitle } from "./clientCasePresentation";

test("uses the case title when API records do not include a portal-specific case name", () => {
  assert.equal(
    getClientCaseTitle({ id: "3464357417", systemId: "3464357417", title: "E2E Linked Case" }),
    "E2E Linked Case",
  );
});

test("prefers the portal case name when it is present", () => {
  assert.equal(
    getClientCaseTitle({ caseName: "Portal title", title: "ERP title" }),
    "Portal title",
  );
});

test("falls back to stable identifiers only when no title is available", () => {
  assert.equal(getClientCaseTitle({ title: "  ", systemId: "CASE-1" }), "CASE-1");
  assert.equal(getClientCaseTitle({}), "Hồ sơ Tư vấn");
});

test("uses the case description rather than generic text when the API returns an ERP record", () => {
  assert.equal(
    getClientCaseSummary({ caseDescription: "Case details from the case intake form" }),
    "Case details from the case intake form",
  );
});

test("does not expose the internal general note as a client-facing case description", () => {
  assert.equal(
    getClientCaseSummary({ generalNote: "Internal-only note" }),
    "Đang trong quá trình thu thập tài liệu và nghiên cứu pháp lý. Vui lòng liên hệ nếu có thông tin bổ sung.",
  );
});
