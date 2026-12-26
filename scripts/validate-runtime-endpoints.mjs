import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import https from "node:https";

const rootDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const primaryPort = Number(process.env.RUNTIME_VALIDATION_PORT || 3000);
if (!Number.isInteger(primaryPort) || primaryPort < 1 || primaryPort > 65533) {
  throw new Error("RUNTIME_VALIDATION_PORT must be an integer between 1 and 65533.");
}
const ports = [primaryPort, primaryPort + 1, primaryPort + 2];
const child = spawn(process.execPath, [
  "--import",
  "tsx",
  "scripts/runtime-validation-server.mjs",
], {
  cwd: rootDirectory,
  stdio: ["ignore", "pipe", "pipe"],
  env: process.env,
});

let serverOutput = "";
let childError;
child.on("error", (error) => {
  childError = error;
});
child.stdout.setEncoding("utf8").on("data", (chunk) => {
  serverOutput = `${serverOutput}${chunk}`.slice(-20_000);
});
child.stderr.setEncoding("utf8").on("data", (chunk) => {
  serverOutput = `${serverOutput}${chunk}`.slice(-20_000);
});

function request(url, caCertificate) {
  return new Promise((resolveRequest, rejectRequest) => {
    const request = https.get(url, {
      ca: caCertificate,
      rejectUnauthorized: true,
      timeout: 5000,
      agent: false,
      lookup: (_hostname, options, callback) => {
        if (options?.all) {
          callback(null, [{ address: "127.0.0.1", family: 4 }]);
          return;
        }
        callback(null, "127.0.0.1", 4);
      },
    }, (response) => {
      const body = [];
      response.setEncoding("utf8");
      response.on("data", (chunk) => body.push(chunk));
      response.on("end", () => resolveRequest({
        status: response.statusCode,
        location: response.headers.location,
        body: body.join(""),
      }));
    });
    request.on("timeout", () => request.destroy(new Error(`HTTPS request timed out: ${url}`)));
    request.on("error", rejectRequest);
  });
}

async function waitForHealth(caCertificate) {
  const readyPorts = new Set();
  const deadline = Date.now() + 60_000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Runtime server exited with code ${child.exitCode}: ${serverOutput}`);
    }
    for (const port of ports) {
      if (readyPorts.has(port)) continue;
      try {
        const response = await request(`https://localhost:${port}/health/ready`, caCertificate);
        if (response.status === 200) {
          const readiness = JSON.parse(response.body);
          if (["ready", "degraded"].includes(readiness.status) && readiness.database === "connected") {
            readyPorts.add(port);
            continue;
          }
          lastError = new Error(`Port ${port} is not ready: status=${readiness.status}, database=${readiness.database}.`);
        } else {
          lastError = new Error(`Readiness endpoint on port ${port} returned HTTP ${response.status}.`);
        }
      } catch (error) {
        lastError = error;
      }
    }
    if (readyPorts.size === ports.length) return;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
  throw new Error(`Runtime server did not become ready: ${lastError?.message ?? "unknown error"}\n${serverOutput}`);
}

async function stopServer() {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exitPromise = new Promise((resolveExit) => child.once("exit", resolveExit));
  child.kill("SIGTERM");
  let timeout;
  const exited = await Promise.race([
    exitPromise.then(() => true),
    new Promise((resolveTimeout) => {
      timeout = setTimeout(() => resolveTimeout(false), 10_000);
    }),
  ]);
  clearTimeout(timeout);
  if (!exited) {
    child.kill("SIGKILL");
    await exitPromise;
  }
}

try {
  const caPathDeadline = Date.now() + 30_000;
  let caPath;
  while (Date.now() < caPathDeadline) {
    if (childError) throw childError;
    caPath = serverOutput.match(/^RUNTIME_VALIDATION_CA_CERT_PATH=(.+)$/m)?.[1]?.trim();
    if (caPath) break;
    if (child.exitCode !== null) {
      throw new Error(`Runtime server exited before TLS setup with code ${child.exitCode}: ${serverOutput}`);
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
  }
  assert.ok(caPath, `Runtime server did not report its temporary CA certificate path.\n${serverOutput}`);

  const caCertificate = readFileSync(caPath);
  await waitForHealth(caCertificate);
  if (process.env.RUNTIME_VALIDATION_FIXTURES === "1") {
    assert.match(serverOutput, /Seeded isolated runtime fixtures:/);
  }

  const endpointChecks = [
    ["primary HTTPS health", `https://localhost:${ports[0]}/healthz`, 200],
    ["primary app shell", `https://localhost:${ports[0]}/`, 200],
    ["ERP app route", `https://localhost:${ports[0]}/erp`, 200],
    ["secondary HTTPS health", `https://localhost:${ports[1]}/healthz`, 200],
    ["third HTTPS health", `https://localhost:${ports[2]}/healthz`, 200],
  ];
  for (const [name, url, expectedStatus] of endpointChecks) {
    const response = await request(url, caCertificate);
    assert.equal(response.status, expectedStatus, `${name} returned HTTP ${response.status}.`);
  }

  for (const port of ports) {
    const response = await request(`https://127.0.0.1:${port}/healthz`, caCertificate);
    assert.equal(response.status, 308, `IPv4 alias on port ${port} did not return HTTP 308.`);
    const location = new URL(response.location);
    assert.equal(location.origin, `https://localhost:${port}`);
    assert.equal(location.pathname, "/healthz");
    const canonicalResponse = await request(location, caCertificate);
    assert.equal(canonicalResponse.status, 200, `Canonical HTTPS health on port ${port} did not return HTTP 200.`);
  }

  console.log("HTTPS endpoint verification passed: 5 application routes and 3 IPv4 canonical redirects.");
} finally {
  await stopServer();
}
