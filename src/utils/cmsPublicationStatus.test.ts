import assert from "node:assert/strict";
import test from "node:test";
import { getCmsPublicationStatus } from "./cmsPublicationStatus";

test("publication status recognizes explicit labels and approval flags", () => {
  assert.equal(getCmsPublicationStatus({ status: "published" }), "published");
  assert.equal(getCmsPublicationStatus({ publish_status: "Bản nháp" }), "draft");
  assert.equal(getCmsPublicationStatus({ state: "Chờ phê duyệt" }), "pending");
  assert.equal(getCmsPublicationStatus({ is_approved: 1 }), "published");
  assert.equal(getCmsPublicationStatus({ is_approved: 0 }), "pending");
  assert.equal(getCmsPublicationStatus({ is_published: false }), "draft");
});

test("publication status does not treat unknown or absent values as unpublished", () => {
  assert.equal(getCmsPublicationStatus({ status: "archived" }), "unknown");
  assert.equal(getCmsPublicationStatus({}), "unknown");
});

test("public-only content sources may use their visibility as publication status", () => {
  assert.equal(getCmsPublicationStatus({}, true), "published");
  assert.equal(getCmsPublicationStatus({ status: "archived" }, true), "unknown");
});

test("unpublished labels are not mistaken for published labels", () => {
  assert.equal(getCmsPublicationStatus({ status: "unpublished" }), "pending");
  assert.equal(getCmsPublicationStatus({ status: "Chưa xuất bản" }), "pending");
});
