import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import Database from "better-sqlite3";
import { after, beforeEach, test } from "node:test";

const originalEncryptionKey = process.env.AI_SECRETS_ENCRYPTION_KEY;
process.env.AI_SECRETS_ENCRYPTION_KEY = randomBytes(32).toString("hex");

const [{ createLanTopologySettings }, { decryptSecret }] = await Promise.all([
  import("./LanTopologySettings"),
  import("./secretEncryption"),
]);
const database = new Database(":memory:");
database.exec(`
  CREATE TABLE settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE,
    value TEXT
  );
`);
const settings = createLanTopologySettings(database);

beforeEach(() => {
  database.prepare("DELETE FROM settings").run();
});

after(() => {
  database.close();
  if (originalEncryptionKey === undefined) delete process.env.AI_SECRETS_ENCRYPTION_KEY;
  else process.env.AI_SECRETS_ENCRYPTION_KEY = originalEncryptionKey;
});

test("adding a LAN device stores its community encrypted and exposes only safe metadata", () => {
  const community = "router-read-only-test";
  const device = settings.addDevice({
    name: "Core switch",
    host: "192.168.10.2",
    community,
  });

  assert.equal(device.name, "Core switch");
  assert.equal(device.host, "192.168.10.2");
  assert.equal(device.port, 161);
  assert.equal(device.communityConfigured, true);
  assert.equal("community" in device, false);

  const stored = database.prepare("SELECT value FROM settings WHERE key = ?")
    .get("system.lan_topology.devices") as { value: string };
  assert.equal(stored.value.includes(community), false);
  const rawConfig = JSON.parse(stored.value) as { devices: Array<{ community: string }> };
  assert.equal(decryptSecret(rawConfig.devices[0]!.community), community);

  const runtimeConfig = settings.getRuntimeConfig();
  assert.equal(runtimeConfig.enabled, true);
  assert.equal(runtimeConfig.deviceCommunities?.[device.id], community);
});

test("LAN device management rejects non-private and loopback addresses", () => {
  assert.throws(
    () => settings.addDevice({ name: "Public", host: "8.8.8.8", community: "read-only" }),
    /private LAN (?:IP|IPv4) address/,
  );
  assert.throws(
    () => settings.addDevice({ name: "Loopback", host: "127.0.0.1", community: "read-only" }),
    /private LAN (?:IP|IPv4) address/,
  );
});

test("LAN device management rejects missing communities and duplicate device addresses", () => {
  assert.throws(
    () => settings.addDevice({ name: "Router", host: "192.168.10.1", community: " " }),
    /community/,
  );

  settings.addDevice({ name: "Router", host: "192.168.10.1", community: "first-community" });
  assert.throws(
    () => settings.addDevice({ name: "Router duplicate", host: "192.168.10.1", community: "second-community" }),
    /already configured/,
  );
});

test("removing the final managed device disables monitoring without exposing stored credentials", () => {
  const device = settings.addDevice({
    name: "Temporary router",
    host: "192.168.10.3",
    community: "temporary-community",
  });

  settings.removeDevice(device.id);

  assert.deepEqual(settings.listDevices().devices, []);
  assert.equal(settings.getRuntimeConfig().enabled, false);
});
