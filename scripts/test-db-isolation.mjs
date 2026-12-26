import { mkdirSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.NODE_ENV !== "test" || !process.env.TEST_ISOLATION_ROOT) {
  throw new Error("Source test workers must be started by scripts/run-tests.mjs with an isolated test root.");
}

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isolationRoot = realpathSync(process.env.TEST_ISOLATION_ROOT);
const temporaryRoot = realpathSync(os.tmpdir());
const relativeTemporaryRoot = path.relative(temporaryRoot, isolationRoot);
if (
  relativeTemporaryRoot === ".."
  || relativeTemporaryRoot.startsWith(`..${path.sep}`)
  || path.isAbsolute(relativeTemporaryRoot)
  || !path.basename(isolationRoot).startsWith("legal-os-tests-")
) {
  throw new Error("Refusing to run source tests outside a legal-os-tests-* temporary directory.");
}

const testFile = path.resolve(process.argv[1] || "");
const relativeTestFile = path.relative(rootDirectory, testFile);
if (
  !relativeTestFile
  || relativeTestFile === ".."
  || relativeTestFile.startsWith(`..${path.sep}`)
  || !/\.test\.tsx?$/.test(relativeTestFile)
) {
  throw new Error("Could not identify the source test file for its isolated SQLite directory.");
}

const testDataDirectory = path.join(
  isolationRoot,
  "source-tests",
  relativeTestFile.replace(/\.[^.]+$/, ""),
);
mkdirSync(testDataDirectory, { recursive: true });
process.env.SQLITE_DATA_DIR = testDataDirectory;
process.env.SQLITE_DB_PATH = path.join(testDataDirectory, "lawfirm.db");