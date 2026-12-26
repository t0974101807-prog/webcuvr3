import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import https from "node:https";
import { mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const group = process.argv[2];
const validGroups = ["preflight", "unit", "integration", "simulation", "security", "build", "platform", "all"];
if (!validGroups.includes(group)) {
  console.error(`Usage: node scripts/qa.mjs <${validGroups.join("|")}>`);
  process.exit(2);
}

const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
const runStamp = new Date().toISOString().replace(/[:.]/g, "-");
const reportDirectory = path.join(root, "logs", "qa");
mkdirSync(reportDirectory, { recursive: true });
const results = [];
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const shell = process.platform === "win32";

function safeSlug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function record(status, name, details = {}) {
  const result = { status, name, ...details };
  results.push(result);
  const suffix = details.reason ? `: ${details.reason}` : "";
  console.log(`[${status}] ${name}${suffix}`);
  return result;
}

function runCommand(name, command, args, options = {}) {
  const startedAt = new Date().toISOString();
  const started = Date.now();
  const timeoutMs = options.timeoutMs ?? 300_000;
  const isolatedProcessGroup = process.platform !== "win32";
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    env: { ...process.env, ...(options.env ?? {}) },
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    shell,
    detached: isolatedProcessGroup,
  });
  if (result.error?.code === "ETIMEDOUT" && isolatedProcessGroup && result.pid) {
    try {
      process.kill(-result.pid, "SIGTERM");
    } catch {
      // The process group may already have exited after the timeout.
    }
  }
  const output = [result.stdout, result.stderr].filter(Boolean).join("\n");
  const logFile = path.join(reportDirectory, `${runStamp}-${safeSlug(name)}.log`);
  writeFileSync(logFile, output || "(no command output)\n", { encoding: "utf8" });
  const failed = Boolean(result.error) || result.status !== 0;
  const reason = result.error?.code === "ETIMEDOUT"
    ? `timed out after ${timeoutMs}ms`
    : result.error?.message;
  return record(failed ? "FAIL" : "PASS", name, {
    command: [command, ...args].join(" "),
    startedAt,
    durationMs: Date.now() - started,
    exitCode: result.status,
    ...(reason ? { reason } : {}),
    logFile: path.relative(root, logFile),
  });
}

function skip(name, reason) {
  return record("SKIP", name, { reason });
}

function getToolVersion(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 10_000, shell });
  if (result.error || result.status !== 0) return null;
  return `${result.stdout || ""}${result.stderr || ""}`.trim().split(/\r?\n/, 1)[0] || null;
}

function getGitValue(args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 10_000 });
  return result.status === 0 ? result.stdout.trim() : null;
}

function addCheck(name, passed, details = {}) {
  return record(passed ? "PASS" : "FAIL", name, details);
}

function hasListeningPort(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    socket.setTimeout(1500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(false));
  });
}

function getHttps(url, ca) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { ca, rejectUnauthorized: true, timeout: 5000 }, (response) => {
      const chunks = [];
      response.setEncoding("utf8");
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, body: chunks.join("") }));
    });
    request.on("timeout", () => request.destroy(new Error(`HTTPS request timed out: ${url}`)));
    request.on("error", reject);
  });
}

async function probeRunningLocalApp() {
  if (!await hasListeningPort(3000)) {
    return skip("Local HTTPS app (/erp, health)", "no listener on 127.0.0.1:3000; start the approved local app separately");
  }

  const caPath = path.join(root, ".local-data", "localhost-ca.pem");
  if (!existsSync(caPath)) {
    return skip("Local HTTPS app (/erp, health)", "local CA certificate is unavailable; refusing to bypass TLS verification");
  }

  const ca = readFileSync(caPath);
  try {
    const erp = await getHttps("https://localhost:3000/erp", ca);
    const live = await getHttps("https://localhost:3000/health/live", ca);
    const ready = await getHttps("https://localhost:3000/health/ready", ca);
    const readyBody = JSON.parse(ready.body);
    const passed = erp.status === 200
      && live.status === 200
      && ready.status === 200
      && readyBody.status === "ready"
      && readyBody.database === "connected";
    return addCheck("Local HTTPS app (/erp, health)", passed, {
      details: `erp=${erp.status}, live=${live.status}, ready=${ready.status}, database=${readyBody.database}`,
    });
  } catch (error) {
    return record("FAIL", "Local HTTPS app (/erp, health)", { reason: error.message });
  }
}

async function runGroup(name) {
  console.log(`\n===== QA ${name.toUpperCase()} =====`);
  if (name === "preflight") {
    const nodeMatch = process.versions.node.match(/^(\d+)\.(\d+)\.(\d+)/);
    const nodeVersionOk = nodeMatch
      && (Number(nodeMatch[1]) > 22 || (Number(nodeMatch[1]) === 22 && Number(nodeMatch[2]) >= 13));
    addCheck("Node.js >= 22.13", Boolean(nodeVersionOk), { details: process.version });
    addCheck("package-lock matches package name/version", lock.name === packageJson.name && lock.version === packageJson.version, {
      details: `package=${packageJson.name}@${packageJson.version}, lock=${lock.name}@${lock.version}`,
    });
    addCheck("Git repository root", getGitValue(["rev-parse", "--show-toplevel"]) === root, {
      details: getGitValue(["rev-parse", "--show-toplevel"]) ?? "git metadata unavailable",
    });
    runCommand("Agent development tools", process.execPath, ["scripts/agent-tools.mjs", "check"], { timeoutMs: 30_000 });
    runCommand("Agent tool health test", process.execPath, ["--test", "scripts/agent-tools.test.mjs"], { timeoutMs: 30_000 });
    runCommand("Installed top-level dependencies", npmCommand, ["ls", "--depth=0"], { timeoutMs: 120_000 });
    return;
  }

  if (name === "unit") {
    runCommand("Full unit and acceptance suite", npmCommand, ["test"], { timeoutMs: 900_000 });
    return;
  }

  if (name === "integration") {
    runCommand("Isolated API authorization and data-scope integration tests", process.execPath, [
      "--import", "tsx", "--test",
      "src/modules/authorization/routeAuthorizationMatrix.test.ts",
      "src/modules/contact/client-data-isolation.test.ts",
      "src/modules/cms/cms.routes.approval.test.ts",
      "src/modules/documents/documents.routes.test.ts",
      "src/modules/VideoMeeting/meeting.routes.test.ts",
    ], { timeoutMs: 600_000 });

    const firebaseCli = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "firebase.cmd" : "firebase");
    if (existsSync(firebaseCli) && getToolVersion("java", ["-version"])) {
      runCommand("Firestore emulator rules and sync integration", npmCommand, ["run", "test:firestore-rules"], { timeoutMs: 600_000 });
    } else {
      skip("Firestore emulator rules and sync integration", "Firebase CLI or Java runtime is unavailable");
    }
    await probeRunningLocalApp();
    return;
  }

  if (name === "simulation") {
    runCommand("Simulation isolation and connector guards", process.execPath, [
      "--import", "tsx", "--test",
      "src/config/appMode.test.ts",
      "src/controllers/telephony.simulation.test.ts",
      "src/controllers/telephony.controller.test.ts",
      "src/modules/payment/payment.simulation.test.ts",
      "src/services/cloudflareR2.test.ts",
      "src/services/systemMailTransport.test.ts",
    ], { timeoutMs: 300_000 });
    return;
  }

  if (name === "security") {
    runCommand("npm dependency audit", npmCommand, ["audit"], { timeoutMs: 600_000 });
    runCommand("Authorization and authentication regression tests", process.execPath, [
      "--import", "tsx", "--test",
      "src/modules/authorization/routeAuthorizationMatrix.test.ts",
      "src/modules/auth/auth.service.test.ts",
      "src/modules/users/users.routes.access.test.ts",
      "src/modules/permissions/permissions.routes.authorization.test.ts",
    ], { timeoutMs: 600_000 });
    if (getToolVersion("bash", ["--version"])) {
      runCommand("VPS deploy and backup shell syntax", "bash", ["-n", "scripts/legalos-vps.sh", "scripts/legalos-vps-backup.sh"]);
      runCommand("VPS deploy profile fixture tests", "bash", ["scripts/legalos-vps.test.sh"], { timeoutMs: 120_000 });
      if (getToolVersion("sqlite3", ["--version"])) {
        runCommand("Encrypted backup archive and SQLite fixture tests", "bash", ["scripts/legalos-backup.test.sh"], { timeoutMs: 120_000 });
      } else {
        skip("Encrypted backup archive and SQLite fixture tests", "sqlite3 CLI is unavailable");
      }
    } else {
      skip("VPS deploy/backup shell checks", "bash is unavailable");
    }
    return;
  }

  if (name === "build") {
    runCommand("TypeScript check", npmCommand, ["run", "lint"], { timeoutMs: 300_000 });
    runCommand("Production client and server build in temporary output", process.execPath, ["scripts/validate-build.mjs"], { timeoutMs: 600_000 });
    return;
  }

  if (name === "platform") {
    const androidSdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(homedir(), "Library", "Android", "sdk");
    const javaVersion = getToolVersion("java", ["-version"]);
    if (existsSync(path.join(root, "android", "gradlew")) && existsSync(androidSdk) && javaVersion) {
      runCommand("Android debug compile (no cap sync, no device install)", "./gradlew", ["assembleDebug", "--no-daemon", "--console=plain"], {
        cwd: path.join(root, "android"),
        timeoutMs: 1_200_000,
      });
    } else {
      skip("Android debug compile", "Gradle wrapper, Android SDK, or Java is unavailable");
    }
    skip("Android device/emulator execution", "no device connection or install is attempted by this QA runner");

    const xcodeSelect = process.platform === "darwin" ? getToolVersion("xcode-select", ["-p"]) : null;
    if (process.platform === "darwin" && xcodeSelect?.includes("/Xcode.app/")) {
      const derivedData = mkdtempSync(path.join(tmpdir(), "legalos-qa-ios-"));
      try {
        runCommand("iOS Simulator compile (no cap sync)", "xcodebuild", [
          "-project", "ios/App/App.xcodeproj", "-target", "App", "-configuration", "Release",
          "-sdk", "iphonesimulator", "-derivedDataPath", derivedData, "CODE_SIGNING_ALLOWED=NO", "build",
        ], { timeoutMs: 1_200_000 });
      } finally {
        rmSync(derivedData, { recursive: true, force: true });
      }
    } else {
      skip("iOS Simulator compile", "full Xcode installation is unavailable");
    }

    const cargoLock = path.join(root, "src-tauri", "Cargo.lock");
    if (existsSync(path.join(root, "src-tauri", "Cargo.toml")) && existsSync(cargoLock) && getToolVersion("cargo", ["--version"])) {
      runCommand("Tauri desktop Rust check", "cargo", ["check", "--locked", "--manifest-path", "src-tauri/Cargo.toml"], { timeoutMs: 1_200_000 });
    } else {
      skip("Tauri desktop Rust check", "Cargo, Cargo.lock, or Tauri manifest is unavailable");
    }

    skip("Docker container build/runtime smoke", "not run automatically because the repository build context contains user data that requires review before image creation");
    skip("Linux platform package", `cross-platform packaging cannot be verified on ${process.platform}`);
    skip("Windows platform package", `cross-platform packaging cannot be verified on ${process.platform}`);
    skip("macOS Intel/Apple Silicon app packaging", "this group runs native compile checks only; installable bundle packaging is not included");
    return;
  }
}

const startTime = new Date();
const metadata = {
  repositoryRoot: root,
  branch: getGitValue(["branch", "--show-current"]),
  commit: getGitValue(["rev-parse", "--short", "HEAD"]),
  os: `${process.platform} ${process.arch}`,
  node: process.version,
  npm: getToolVersion(npmCommand, ["--version"]),
  dependencies: Object.fromEntries(["typescript", "vite", "react", "@capacitor/core", "@tauri-apps/cli"]
    .map((name) => [name, lock.packages?.[`node_modules/${name}`]?.version ?? null])),
};

if (group === "all") {
  for (const name of ["preflight", "unit", "integration", "simulation", "security", "build", "platform"]) {
    await runGroup(name);
  }
} else {
  await runGroup(group);
}

const counts = Object.fromEntries(["PASS", "FAIL", "SKIP"].map((status) => [
  status.toLowerCase(), results.filter((result) => result.status === status).length,
]));
const overall = counts.fail > 0 ? "FAIL" : counts.skip > 0 ? "PASS_WITH_SKIPS" : "PASS";
const report = {
  schemaVersion: 1,
  group,
  overall,
  startedAt: startTime.toISOString(),
  finishedAt: new Date().toISOString(),
  durationMs: Date.now() - startTime.getTime(),
  metadata,
  counts,
  results,
};
const jsonPath = path.join(reportDirectory, `${runStamp}-${group}.json`);
const textPath = path.join(reportDirectory, `${runStamp}-${group}.txt`);
writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
const text = [
  `Legal OS QA report: ${overall}`,
  `Group: ${group}`,
  `Started: ${report.startedAt}`,
  `Finished: ${report.finishedAt}`,
  `Repository: ${metadata.repositoryRoot}`,
  `Branch/commit: ${metadata.branch ?? "unknown"} / ${metadata.commit ?? "unknown"}`,
  `Platform: ${metadata.os}; Node ${metadata.node}; npm ${metadata.npm ?? "unavailable"}`,
  `Counts: PASS ${counts.pass}, FAIL ${counts.fail}, SKIP ${counts.skip}`,
  "",
  ...results.map((result) => `${result.status} ${result.name}${result.reason ? ` - ${result.reason}` : ""}${result.details ? ` - ${result.details}` : ""}${result.logFile ? ` (log: ${result.logFile})` : ""}`),
  "",
  `JSON: ${path.relative(root, jsonPath)}`,
].join("\n");
writeFileSync(textPath, `${text}\n`, "utf8");
console.log(`\nQA RESULT: ${overall} (PASS ${counts.pass}, FAIL ${counts.fail}, SKIP ${counts.skip})`);
console.log(`TXT report: ${path.relative(root, textPath)}`);
console.log(`JSON report: ${path.relative(root, jsonPath)}`);
process.exitCode = counts.fail > 0 ? 1 : 0;