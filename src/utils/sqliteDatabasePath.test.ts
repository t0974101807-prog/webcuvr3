import assert from "node:assert/strict";
import test from "node:test";
import { resolveSqliteDatabaseDirectory, resolveSqliteDatabasePath } from "./sqliteDatabasePath";

test("SQLite database path honors the configured persistent production directory", () => {
  const environment = { NODE_ENV: "production", SQLITE_DATA_DIR: "/app/data" };

  assert.equal(resolveSqliteDatabaseDirectory(environment, "/app"), "/app/data");
  assert.equal(resolveSqliteDatabasePath(environment, "/app"), "/app/data/lawfirm.db");
});

test("SQLite domain database directory honors the configured production directory", () => {
  assert.equal(
    resolveSqliteDatabaseDirectory(
      { NODE_ENV: "production", SQLITE_DATA_DIR: "/var/lib/legal" },
      "/app",
      "data"
    ),
    "/var/lib/legal"
  );
});

test("SQLite database path preserves existing defaults and explicit path overrides", () => {
  assert.equal(resolveSqliteDatabasePath({ NODE_ENV: "production" }, "/app", "linux"), "/tmp/data/lawfirm.db");
  assert.equal(resolveSqliteDatabasePath({}, "/app"), "/app/lawfirm.db");
  assert.equal(
    resolveSqliteDatabasePath(
      { NODE_ENV: "production", SQLITE_DB_PATH: "custom/main.db" },
      "/app",
      "darwin"
    ),
    "/app/custom/main.db"
  );
});

test("macOS production database defaults to persistent Application Support storage", () => {
  const environment = { NODE_ENV: "production", HOME: "/Users/lawyer" };

  assert.equal(
    resolveSqliteDatabaseDirectory(environment, "/app", "/app", "darwin"),
    "/Users/lawyer/Library/Application Support/vn.anhduonglaw.desktop/data"
  );
  assert.equal(
    resolveSqliteDatabasePath(environment, "/app", "darwin"),
    "/Users/lawyer/Library/Application Support/vn.anhduonglaw.desktop/data/lawfirm.db"
  );
});

test("SQLite data directory resolves relative configuration from the application root", () => {
  assert.equal(
    resolveSqliteDatabaseDirectory({ SQLITE_DATA_DIR: "var/legal" }, "/app"),
    "/app/var/legal"
  );
});
