import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const npmPrefixResult = spawnSync(npmCommand, ["prefix", "-g"], { encoding: "utf8", timeout: 10_000 });
const npmGlobalPrefix = npmPrefixResult.status === 0 ? npmPrefixResult.stdout.trim() : null;
const localBin = path.join(homedir(), ".local", "bin");
const npmGlobalBin = npmGlobalPrefix ? path.join(npmGlobalPrefix, "bin") : null;
process.env.PATH = [localBin, npmGlobalBin, process.env.PATH].filter(Boolean).join(path.delimiter);
const shell = process.platform === "win32";
const mode = process.argv[2] ?? "check";
const jsonOutput = process.argv.includes("--json");

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: "utf8",
    timeout: options.timeout ?? 120_000,
    shell,
  });
}

function commandExists(command) {
  const locator = process.platform === "win32" ? "where" : "command";
  const result = process.platform === "win32"
    ? run(locator, [command])
    : run("sh", ["-lc", `command -v ${command}`]);
  return result.status === 0;
}

function versionOf(command, args = ["--version"]) {
  const result = run(command, args, { timeout: 10_000 });
  if (result.error || result.status !== 0) return null;
  return `${result.stdout || ""}${result.stderr || ""}`.trim().split(/\r?\n/, 1)[0] || null;
}

function printStatus(name, installed, detail) {
  console.log(`[${installed ? "PASS" : "FAIL"}] ${name}${detail ? `: ${detail}` : ""}`);
}

const toolDefinitions = [
  {
    name: "deslop-please",
    command: "deslop-please",
    versionArgs: ["--version"],
  },
  {
    name: "rtk",
    command: "rtk",
    versionArgs: ["--version"],
  },
  {
    name: "graphify",
    command: "graphify",
    versionArgs: ["--version"],
  },
  {
    name: "context-mode",
    command: "context-mode",
    versionArgs: ["--version"],
  },
];

const runModes = new Set([
  "deslop-ts",
  "deslop-ts-json",
  "graphify-update",
  "graphify-report",
  "rtk-gain",
  "rtk-init-copilot",
  "context-doctor",
]);

if (!["check", "install", "update", ...runModes].includes(mode)) {
  console.error("Usage: node scripts/agent-tools.mjs <check|install|update|deslop-ts|deslop-ts-json|graphify-update|graphify-report|rtk-gain|rtk-init-copilot|context-doctor>");
  process.exit(2);
}

if (runModes.has(mode)) {
  if (mode === "graphify-update" || mode === "graphify-report") {
    process.env.GRAPHIFY_QUERY_LOG_DISABLE = "1";
  }
  const commands = {
    "deslop-ts": ["deslop-please", ["--lang", "ts"]],
    "deslop-ts-json": ["deslop-please", ["--lang", "ts", "--json"]],
    "graphify-update": ["graphify", ["update", "."]],
    "graphify-report": ["graphify", ["cluster-only", "."]],
    "rtk-gain": ["rtk", ["gain"]],
    "rtk-init-copilot": ["rtk", ["init", "-g", "--copilot", "--dry-run"]],
    "context-doctor": ["context-mode", ["doctor", "--agents", "vscode"]],
  };
  const [command, args] = commands[mode];
  const result = run(command, args);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
}

if (mode === "check") {
  const reportTools = [];
  let failed = false;
  for (const tool of toolDefinitions) {
    const installed = commandExists(tool.command);
    const version = installed ? versionOf(tool.command, tool.versionArgs) : null;
    reportTools.push({ name: tool.name, status: installed ? "PASS" : "FAIL", version });
    if (!jsonOutput) printStatus(tool.name, installed, version);
    if (!installed) failed = true;
  }

  const superpowersInstalled = commandExists("git") && [
    ".github/skills/using-superpowers/SKILL.md",
    ".github/skills/brainstorming/SKILL.md",
    ".github/skills/writing-plans/SKILL.md",
  ].every((file) => {
    const result = run("test", ["-f", file]);
    return result.status === 0;
  });
  const missingSuperpowersFiles = commandExists("git") ? [
    ".github/skills/using-superpowers/SKILL.md",
    ".github/skills/brainstorming/SKILL.md",
    ".github/skills/writing-plans/SKILL.md",
  ].filter((file) => run("test", ["-f", file]).status !== 0) : ["git unavailable"];
  reportTools.push({
    name: "superpowers",
    status: superpowersInstalled ? "PASS" : "FAIL",
    version: superpowersInstalled ? "project skill bundle" : null,
    missing: superpowersInstalled ? [] : missingSuperpowersFiles,
  });
  if (!jsonOutput) {
    printStatus("Superpowers project skills", superpowersInstalled, "project skill bundle");
  } else {
    console.log(JSON.stringify({ status: failed || !superpowersInstalled ? "FAIL" : "PASS", tools: reportTools }, null, 2));
  }

  process.exit(failed || !superpowersInstalled ? 1 : 0);
}

const installOrUpdate = mode === "update" ? "update" : "install";

if (!commandExists("deslop-please") && mode === "install") {
  if (commandExists("cargo")) {
    console.log("[INSTALL] deslop-please via cargo");
    const result = run("cargo", ["install", "deslop-please"]);
    if (result.status !== 0) process.exit(result.status || 1);
  } else {
    console.error("[FAIL] deslop-please: install Rust/Cargo first");
    process.exit(1);
  }
}

if (mode === "update" && commandExists("cargo") && commandExists("deslop-please")) {
  console.log("[UPDATE] deslop-please via cargo");
  const result = run("cargo", ["install", "deslop-please", "--force"]);
  if (result.status !== 0) process.exit(result.status || 1);
}

if (!commandExists("rtk") && mode === "install") {
  if (process.platform === "darwin" && commandExists("brew")) {
    console.log("[INSTALL] rtk via Homebrew");
    const result = run("brew", ["install", "rtk"]);
    if (result.status !== 0) process.exit(result.status || 1);
  } else {
    console.error("[FAIL] rtk: use the official install script or Homebrew on macOS");
    process.exit(1);
  }
}

if (mode === "update" && commandExists("brew") && commandExists("rtk") && process.platform === "darwin") {
  console.log("[UPDATE] rtk via Homebrew");
  const result = run("brew", ["upgrade", "rtk"]);
  if (result.status !== 0) process.exit(result.status || 1);
}

if (!commandExists("graphify") && mode === "install") {
  if (commandExists("uv")) {
    console.log("[INSTALL] graphify via uv");
    const result = run("uv", ["tool", "install", "graphifyy"]);
    if (result.status !== 0) process.exit(result.status || 1);
  } else {
    console.error("[FAIL] graphify: install uv, then rerun this command");
    process.exit(1);
  }
}

if (mode === "update" && commandExists("uv") && commandExists("graphify")) {
  console.log("[UPDATE] graphify via uv");
  const result = run("uv", ["tool", "upgrade", "graphifyy"]);
  if (result.status !== 0) process.exit(result.status || 1);
}

if (!commandExists("context-mode") || mode === "update") {
  console.log(`[${mode === "update" ? "UPDATE" : "INSTALL"}] context-mode via npm`);
  const args = mode === "update"
    ? ["i", "-g", "context-mode"]
    : ["i", "-g", "context-mode"];
  const result = run(npmCommand, args);
  if (result.status !== 0) process.exit(result.status || 1);

  console.log("[SETUP] context-mode for VS Code");
  const setup = run("context-mode", ["setup", "--agents", "vscode"]);
  if (setup.status !== 0) process.exit(setup.status || 1);
}

if (installOrUpdate && commandExists("graphify")) {
  console.log("[SETUP] Graphify for VS Code Copilot");
  const graphifySetup = run("graphify", ["vscode", "install", "--project"]);
  if (graphifySetup.status !== 0) process.exit(graphifySetup.status || 1);
}

if (installOrUpdate && commandExists("rtk")) {
  console.log("[SETUP] RTK for GitHub Copilot in VS Code");
  const rtkSetup = run("rtk", ["init", "-g", "--copilot"]);
  if (rtkSetup.status !== 0) process.exit(rtkSetup.status || 1);
}

console.log(`[DONE] Agent tooling ${mode} complete`);
