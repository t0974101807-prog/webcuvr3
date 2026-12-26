import test from "node:test";
import assert from "node:assert/strict";
import { domainRecordEvents, emitDomainRecordChange, type DomainRecordChange } from "./domainRecordEvents";

test("emits a canonical upsert change for federated records", () => {
  let received: DomainRecordChange | undefined;
  const listener = (change: DomainRecordChange) => {
    received = change;
  };

  domainRecordEvents.once("changed", listener);
  emitDomainRecordChange({
    action: "upsert",
    domain: "litigation",
    id: "case-1",
    data: { id: "case-1" },
  });

  assert.ok(received);
  assert.equal(received.action, "upsert");
  assert.equal(received.domain, "litigation");
  assert.equal(received.id, "case-1");
  assert.equal(typeof received.timestamp, "string");
});

test("emits a canonical delete change for federated records", () => {
  let received: DomainRecordChange | undefined;
  domainRecordEvents.once("changed", (change: DomainRecordChange) => {
    received = change;
  });

  emitDomainRecordChange({
    action: "delete",
    domain: "federated",
    id: "case-2",
  });

  assert.ok(received);
  assert.deepEqual(
    { action: received.action, domain: received.domain, id: received.id },
    { action: "delete", domain: "federated", id: "case-2" }
  );
});

test("normalizes ids and domains before emitting the change", () => {
  let received: DomainRecordChange | undefined;
  domainRecordEvents.once("changed", (change: DomainRecordChange) => {
    received = change;
  });

  emitDomainRecordChange({
    action: "upsert",
    domain: " Litigation ",
    id: 42,
    data: { id: 42 },
  });

  assert.deepEqual(
    { action: received?.action, domain: received?.domain, id: received?.id, data: received?.data },
    { action: "upsert", domain: "litigation", id: "42", data: { id: 42 } }
  );
  assert.equal(typeof received?.timestamp, "string");
});

test("normalizes action casing and whitespace", () => {
  let received: DomainRecordChange | undefined;
  domainRecordEvents.once("changed", (change: DomainRecordChange) => {
    received = change;
  });

  emitDomainRecordChange({
    action: " DELETE ",
    domain: " Arbitration ",
    id: "case-9",
  });

  assert.deepEqual(
    { action: received?.action, domain: received?.domain, id: received?.id },
    { action: "delete", domain: "arbitration", id: "case-9" }
  );
});

test("rejects invalid changes instead of emitting a misleading update", () => {
  let emitted = false;
  domainRecordEvents.once("changed", () => {
    emitted = true;
  });

  assert.throws(() => emitDomainRecordChange({
    action: "remove",
    domain: "litigation",
    id: "case-10",
  }), /Unsupported domain record action/);
  assert.throws(() => emitDomainRecordChange({
    action: "delete",
    domain: " ",
    id: "case-10",
  }), /non-empty domain and id/);
  assert.throws(() => emitDomainRecordChange({
    action: "delete",
    domain: "litigation",
    id: " ",
  }), /non-empty domain and id/);
  assert.equal(emitted, false);
});
