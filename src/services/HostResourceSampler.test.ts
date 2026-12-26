import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseDarwinNetworkCounters,
  parseLinuxNetworkCounters,
  parseWindowsNetworkCounters,
  resolveSqliteDatabasePath,
} from "./HostResourceSampler";

test("Linux network parser totals non-loopback interface byte counters", () => {
  const fixture = `Inter-| Receive | Transmit\n face |bytes packets errs drop fifo frame compressed multicast|bytes packets errs drop fifo colls carrier compressed\n lo: 1000 10 0 0 0 0 0 0 1000 10 0 0 0 0 0 0\n eth0: 5000 50 0 0 0 0 0 0 8000 80 0 0 0 0 0 0\n eth0:1: 400 4 0 0 0 0 0 0 500 5 0 0 0 0 0 0\n wlan0: 2000 20 0 0 0 0 0 0 3000 30 0 0 0 0 0 0`;
  assert.deepEqual(parseLinuxNetworkCounters(fixture), { received: 7400, sent: 11500 });
});

test("macOS network parser reads link-layer counters and excludes loopback", () => {
  const fixture = `Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll\nlo0 16384 <Link#1> 00:00:00 800 0 50000 800 0 50000 0\nen0 1500 <Link#4> aa:bb:cc:dd:ee:ff 200 0 123456 100 0 654321 0\nen0 1500 192.168.1 192.168.1.10 200 - 123456 100 - 654321 -`;
  assert.deepEqual(parseDarwinNetworkCounters(fixture), { received: 123456, sent: 654321 });
  assert.equal(parseDarwinNetworkCounters("unsupported netstat output"), null);
});

test("network parsers ignore negative or non-finite byte counters", () => {
  const linuxFixture = `Inter-| Receive | Transmit\n face |bytes packets errs drop fifo frame compressed multicast|bytes packets errs drop fifo colls carrier compressed\n eth0: -10 0 0 0 0 0 0 0 Infinity 0 0 0 0 0 0 0\n wlan0: 25 0 0 0 0 0 0 0 40 0 0 0 0 0 0 0`;
  const darwinFixture = `Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll\nen0 1500 <Link#4> aa:bb:cc 1 0 -10 1 0 Infinity 0\nen1 1500 <Link#5> aa:bb:cc 1 0 25 1 0 40 0`;

  assert.deepEqual(parseLinuxNetworkCounters(linuxFixture), { received: 25, sent: 40 });
  assert.deepEqual(parseDarwinNetworkCounters(darwinFixture), { received: 25, sent: 40 });
});

test("Windows network parser ignores invalid rows and rejects empty output", () => {
  assert.deepEqual(
    parseWindowsNetworkCounters(JSON.stringify([
      { ReceivedBytes: 100, SentBytes: 200 },
      { ReceivedBytes: -1, SentBytes: 50 },
      { ReceivedBytes: "invalid", SentBytes: 50 },
    ])),
    { received: 100, sent: 200 }
  );
  assert.equal(parseWindowsNetworkCounters(JSON.stringify({ ReceivedBytes: "invalid", SentBytes: 50 })), null);
  assert.equal(parseWindowsNetworkCounters(JSON.stringify({ ReceivedBytes: null, SentBytes: 0 })), null);
});

test("database path follows the same environment settings used by SQLite", () => {
  assert.equal(
    resolveSqliteDatabasePath({ NODE_ENV: "production" }, "/app", "linux"),
    "/tmp/data/lawfirm.db"
  );
  assert.equal(
    resolveSqliteDatabasePath({ SQLITE_DATA_DIR: "/var/lib/legal", NODE_ENV: "production" }, "/app"),
    "/var/lib/legal/lawfirm.db"
  );
  assert.equal(
    resolveSqliteDatabasePath({ SQLITE_DB_PATH: "custom/main.db", NODE_ENV: "production" }, "/app"),
    "/app/custom/main.db"
  );
});