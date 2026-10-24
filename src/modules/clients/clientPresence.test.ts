import assert from "node:assert/strict";
import { test } from "node:test";
import { ClientPresenceRegistry } from "./clientPresence";

test("counts unique authenticated customers and partners separately", () => {
  const presence = new ClientPresenceRegistry(60_000);
  presence.touch(1, "CUSTOMER", 1000);
  presence.touch(1, "CUSTOMER", 2000);
  presence.touch(2, "PARTNER", 2000);

  assert.deepEqual(presence.getCounts(2000), { customers: 1, partners: 1 });
});

test("expires stale presence and allows a later heartbeat to restore it", () => {
  const presence = new ClientPresenceRegistry(60_000);
  presence.touch(1, "CUSTOMER", 1000);

  assert.deepEqual(presence.getCounts(61_001), { customers: 0, partners: 0 });

  presence.touch(1, "CUSTOMER", 61_002);
  assert.deepEqual(presence.getCounts(61_002), { customers: 1, partners: 0 });
});

test("removes offline accounts and rejects invalid account identities", () => {
  const presence = new ClientPresenceRegistry(60_000);
  assert.equal(presence.touch(0, "CUSTOMER", 1000), false);
  assert.equal(presence.remove(1), false);
  assert.deepEqual(presence.getCounts(1000), { customers: 0, partners: 0 });

  presence.touch(1, "PARTNER", 1000);
  assert.equal(presence.remove(1), true);
  assert.deepEqual(presence.getCounts(1000), { customers: 0, partners: 0 });
});
