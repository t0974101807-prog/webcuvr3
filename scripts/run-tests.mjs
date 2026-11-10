import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, "..");
const testDataDir = mkdtempSync(resolve(tmpdir(), "legal-os-tests-"));
const testAdminPassword = randomBytes(32).toString("hex");
const sourceDir = resolve(rootDir, "src");

function findTestFiles(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const entryPath = resolve(directory, entry.name);
      if (entry.isDirectory()) return findTestFiles(entryPath);
      return entry.isFile() && /\.test\.tsx?$/.test(entry.name) ? [entryPath] : [];
    })
    .sort();
}

let exitCode = 0;
try {
  const acceptanceResult = spawnSync(process.execPath, ["--import", "tsx", "scripts/test-acceptance.ts"], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "test",
      ADMIN_INITIAL_PASSWORD: testAdminPassword,
      SQLITE_DATA_DIR: testDataDir,
      SQLITE_DB_PATH: resolve(testDataDir, "lawfirm.db"),
    },
  });
  if (acceptanceResult.status !== 0) exitCode = acceptanceResult.status ?? 1;

  const sourceTestEnv = {
    ...process.env,
    NODE_ENV: "test",
    ADMIN_INITIAL_PASSWORD: testAdminPassword,
    SQLITE_DATA_DIR: testDataDir,
    SQLITE_DB_PATH: resolve(testDataDir, "lawfirm.db"),
  };
  const sourceTestResult = spawnSync(process.execPath, ["--import", "tsx", "--test", "--test-concurrency=1", ...findTestFiles(sourceDir)], {
    cwd: rootDir,
    stdio: "inherit",
    env: sourceTestEnv,
  });
  if (sourceTestResult.status !== 0) exitCode = sourceTestResult.status ?? 1;
} finally {
  rmSync(testDataDir, { recursive: true, force: true });
}

process.exit(exitCode);
