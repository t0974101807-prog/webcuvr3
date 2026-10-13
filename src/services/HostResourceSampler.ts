import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

interface CpuSnapshot {
  total: number;
  idle: number;
}

interface NetworkSnapshot {
  received: number;
  sent: number;
}

export interface HostResourceSnapshot {
  sampledAt: string;
  cpuUsagePercent: number | null;
  cpuCoreCount: number;
  loadAverage: number[];
  memoryTotalBytes: number;
  memoryFreeBytes: number;
  memoryUsedBytes: number;
  memoryUsedPercent: number;
  diskTotalBytes: number | null;
  diskFreeBytes: number | null;
  diskUsedBytes: number | null;
  diskUsedPercent: number | null;
  networkInMbps: number | null;
  networkOutMbps: number | null;
  networkSource: string | null;
  databaseFileBytes: number | null;
}

export function resolveSqliteDatabasePath(environment: NodeJS.ProcessEnv = process.env, cwd = process.cwd()): string {
  const dataDir = environment.SQLITE_DATA_DIR
    || (environment.NODE_ENV === "production" ? "/tmp/data" : cwd);
  return path.resolve(cwd, environment.SQLITE_DB_PATH || path.join(dataDir, "lawfirm.db"));
}

function readCpuSnapshot(): CpuSnapshot {
  const cpus = os.cpus();
  return cpus.reduce((snapshot, cpu) => {
    const times = cpu.times;
    snapshot.total += times.user + times.nice + times.sys + times.idle + times.irq;
    snapshot.idle += times.idle;
    return snapshot;
  }, { total: 0, idle: 0 });
}

export function parseLinuxNetworkCounters(content: string): NetworkSnapshot {
  return content.split(/\r?\n/).slice(2).reduce((totals, line) => {
    const separatorIndex = line.lastIndexOf(":");
    if (separatorIndex < 0) return totals;
    const namePart = line.slice(0, separatorIndex);
    const valuesPart = line.slice(separatorIndex + 1);
    const name = namePart.trim();
    if (!name || name === "lo") return totals;
    const values = valuesPart.trim().split(/\s+/).map(Number);
    if (values.length < 9 || !Number.isFinite(values[0]) || values[0] < 0 || !Number.isFinite(values[8]) || values[8] < 0) return totals;
    totals.received += values[0];
    totals.sent += values[8];
    return totals;
  }, { received: 0, sent: 0 });
}

export function parseDarwinNetworkCounters(content: string): NetworkSnapshot | null {
  const lines = content.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const headerIndex = lines.findIndex(line => /\bIbytes\b/i.test(line) && /\bObytes\b/i.test(line));
  if (headerIndex < 0) return null;
  const headers = lines[headerIndex].split(/\s+/);
  const inIndex = headers.findIndex(name => /^Ibytes$/i.test(name));
  const outIndex = headers.findIndex(name => /^Obytes$/i.test(name));
  const networkIndex = headers.findIndex(name => /^Network$/i.test(name));
  if (inIndex < 0 || outIndex < 0 || networkIndex < 0) return null;

  let received = 0;
  let sent = 0;
  for (const line of lines.slice(headerIndex + 1)) {
    const fields = line.split(/\s+/);
    const interfaceName = fields[0];
    if (!interfaceName || interfaceName === "lo0" || !/^<Link#/i.test(fields[networkIndex] || "")) continue;
    const incoming = Number(fields[inIndex]);
    const outgoing = Number(fields[outIndex]);
    if (Number.isFinite(incoming) && incoming >= 0) received += incoming;
    if (Number.isFinite(outgoing) && outgoing >= 0) sent += outgoing;
  }
  return { received, sent };
}

export function parseWindowsNetworkCounters(content: string): NetworkSnapshot | null {
  const parsed: unknown = JSON.parse(content);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const totals = { received: 0, sent: 0 };
  let hasValidRow = false;

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const stats = row as Record<string, unknown>;
    const received = stats.ReceivedBytes;
    const sent = stats.SentBytes;
    if (typeof received !== "number" || !Number.isFinite(received) || received < 0
      || typeof sent !== "number" || !Number.isFinite(sent) || sent < 0) continue;
    totals.received += received;
    totals.sent += sent;
    hasValidRow = true;
  }

  return hasValidRow ? totals : null;
}

function readNetworkSnapshot(): { counters: NetworkSnapshot; source: string } | null {
  try {
    if (process.platform === "linux" && fs.existsSync("/proc/net/dev")) {
      return { counters: parseLinuxNetworkCounters(fs.readFileSync("/proc/net/dev", "utf8")), source: "/proc/net/dev" };
    }
    if (process.platform === "darwin") {
      const output = execFileSync("netstat", ["-ibn"], { encoding: "utf8", timeout: 1500, stdio: ["ignore", "pipe", "ignore"] });
      const counters = parseDarwinNetworkCounters(output);
      return counters ? { counters, source: "netstat -ibn" } : null;
    }
    if (process.platform === "win32") {
      const command = "Get-NetAdapterStatistics | Select-Object ReceivedBytes,SentBytes | ConvertTo-Json -Compress";
      const output = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], { encoding: "utf8", timeout: 2000, stdio: ["ignore", "pipe", "ignore"] });
      const counters = parseWindowsNetworkCounters(output);
      if (!counters) return null;
      return {
        counters,
        source: "Get-NetAdapterStatistics"
      };
    }
  } catch {
    return null;
  }
  return null;
}

export class HostResourceSampler {
  private previousCpu: CpuSnapshot | null = null;
  private previousNetwork: { counters: NetworkSnapshot; timestamp: number; source: string } | null = null;

  sample(databasePath: string): HostResourceSnapshot {
    const now = Date.now();
    const cpu = readCpuSnapshot();
    let cpuUsagePercent: number | null = null;
    if (this.previousCpu) {
      const totalDelta = cpu.total - this.previousCpu.total;
      const idleDelta = cpu.idle - this.previousCpu.idle;
      if (totalDelta > 0) cpuUsagePercent = Math.min(100, Math.max(0, ((totalDelta - idleDelta) / totalDelta) * 100));
    }
    this.previousCpu = cpu;

    let networkInMbps: number | null = null;
    let networkOutMbps: number | null = null;
    let networkSource: string | null = null;
    const network = readNetworkSnapshot();
    if (network) {
      networkSource = network.source;
      if (this.previousNetwork && this.previousNetwork.source === network.source) {
        const elapsedSeconds = Math.max((now - this.previousNetwork.timestamp) / 1000, 0.001);
        networkInMbps = Math.max(0, (network.counters.received - this.previousNetwork.counters.received) * 8 / elapsedSeconds / 1_000_000);
        networkOutMbps = Math.max(0, (network.counters.sent - this.previousNetwork.counters.sent) * 8 / elapsedSeconds / 1_000_000);
      }
      this.previousNetwork = { counters: network.counters, timestamp: now, source: network.source };
    } else {
      this.previousNetwork = null;
    }

    const memoryTotalBytes = os.totalmem();
    const memoryFreeBytes = os.freemem();
    const memoryUsedBytes = Math.max(0, memoryTotalBytes - memoryFreeBytes);

    let diskTotalBytes: number | null = null;
    let diskFreeBytes: number | null = null;
    let diskUsedBytes: number | null = null;
    let diskUsedPercent: number | null = null;
    try {
      const volumePath = path.dirname(path.resolve(databasePath));
      if (typeof fs.statfsSync === "function") {
        const stats = fs.statfsSync(volumePath);
        diskTotalBytes = Number(stats.blocks) * Number(stats.bsize);
        diskFreeBytes = Number(stats.bavail) * Number(stats.bsize);
        diskUsedBytes = Math.max(0, diskTotalBytes - diskFreeBytes);
        diskUsedPercent = diskTotalBytes > 0 ? diskUsedBytes / diskTotalBytes * 100 : null;
      }
    } catch {
      // Keep unavailable values null instead of reporting fabricated zero usage.
    }

    let databaseFileBytes: number | null = null;
    try {
      databaseFileBytes = fs.statSync(databasePath).size;
    } catch {
      // The DB file may be absent in an uninitialized or in-memory environment.
    }

    return {
      sampledAt: new Date(now).toISOString(),
      cpuUsagePercent,
      cpuCoreCount: os.cpus().length,
      loadAverage: os.loadavg(),
      memoryTotalBytes,
      memoryFreeBytes,
      memoryUsedBytes,
      memoryUsedPercent: memoryTotalBytes > 0 ? memoryUsedBytes / memoryTotalBytes * 100 : 0,
      diskTotalBytes,
      diskFreeBytes,
      diskUsedBytes,
      diskUsedPercent,
      networkInMbps,
      networkOutMbps,
      networkSource,
      databaseFileBytes
    };
  }
}

export const hostResourceSampler = new HostResourceSampler();
