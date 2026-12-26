import fs from "fs";
import os from "os";
import path from "path";
import db from "../db/database";
import { getActiveRequestsCount, getActiveRequestsDetails } from "../middleware/RequestTracker";
import { OperationTracker } from "./OperationTracker";
import { pdfLimiter, ocrLimiter, aiLimiter, embeddingLimiter, reportLimiter } from "./ConcurrencyManager";
import { debugLog } from "../utils/logger";

export type MemoryStatus = 'NORMAL' | 'WARNING' | 'CRITICAL' | 'OOM_RISK';
export type MemorySource = 'CGROUP_V2' | 'CGROUP_V1' | 'PROCESS_RSS';

export interface MemoryState {
  timestamp: string;
  pid: number;
  uptime: number;

  rss: number;
  heapTotal: number;
  heapUsed: number;
  external: number;
  arrayBuffers: number;

  memoryCurrent: number;
  memoryLimit: number;
  memoryPercent: number;
  memorySource: MemorySource;

  heapUsedPercent: number;

  activeRequests: number;
  activeConnections: number;

  currentRoute: string;
  currentOperation: string;

  queueSize: number;

  aiJobs: number;
  pdfJobs: number;
  ocrJobs: number;

  status: MemoryStatus;
}

export interface ShutdownState {
  graceful: boolean;
  timestamp: string;
  lastState?: MemoryState | null;
}

export class MemoryMonitor {
  private static intervalId: NodeJS.Timeout | null = null;
  private static logDir = path.resolve(
    process.env.MEMORY_LOG_DIR?.trim() || path.join(process.cwd(), "logs", "runtime"),
  );
  private static stateFilePath = path.join(MemoryMonitor.logDir, "memory-state.json");
  private static shutdownMarkerPath = path.join(MemoryMonitor.logDir, "shutdown-marker.json");

  // Threshold configurations
  private static warningPercent = 70;
  private static criticalPercent = 85;
  private static oomPercent = 95;
  private static intervalMs = 60000;
  private static bufferSize = 500;

  private static refreshConfigValues() {
    const readNumber = (key: string, fallback: number, min: number, max: number) => {
      const value = process.env[key]?.trim() ?? "";
      if (!/^-?\d+$/.test(value)) {
        return fallback;
      }
      const parsed = Number(value);
      if (!Number.isSafeInteger(parsed)) {
        return fallback;
      }
      return Math.min(Math.max(parsed, min), max);
    };

    this.warningPercent = readNumber("MEMORY_WARNING_PERCENT", 70, 0, 100);
    this.criticalPercent = readNumber("MEMORY_CRITICAL_PERCENT", 85, 0, 100);
    this.oomPercent = readNumber("MEMORY_OOM_PERCENT", 95, 0, 100);
    this.intervalMs = readNumber("MEMORY_MONITOR_INTERVAL_MS", 60000, 1000, 3600000);
    this.bufferSize = readNumber("MEMORY_STATE_BUFFER_SIZE", 500, 1, 5000);
  }

  // Leak trend history
  private static rssHistory: number[] = [];
  private static heapHistory: number[] = [];
  private static leakSuspected = false;
  private static restartLoopDetected = false;

  static validateConfig() {
    this.refreshConfigValues();

    if (this.warningPercent >= this.criticalPercent) {
      throw new Error(`Startup Error: MEMORY_WARNING_PERCENT (${this.warningPercent}) must be less than MEMORY_CRITICAL_PERCENT (${this.criticalPercent})`);
    }
    if (this.criticalPercent >= this.oomPercent) {
      throw new Error(`Startup Error: MEMORY_CRITICAL_PERCENT (${this.criticalPercent}) must be less than MEMORY_OOM_PERCENT (${this.oomPercent})`);
    }

    // Ensure log directory exists
    if (!fs.existsSync(this.logDir)) {
      try {
        fs.mkdirSync(this.logDir, { recursive: true });
      } catch (err) {
        console.error("Failed to create log directory", err);
      }
    }
  }

  private static getPercent(numerator: number, denominator: number): number {
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
      return 0;
    }
    const safeNumerator = Math.max(0, numerator);
    const percent = (safeNumerator / denominator) * 100;
    return Number.isFinite(percent) ? percent : 0;
  }

  private static readSafeNonNegativeInt(rawValue: string | null | undefined): number | null {
    if (rawValue == null) return null;
    const value = rawValue.trim();
    if (!value || value === 'max' || value.toLowerCase() === 'infinity') {
      return null;
    }
    if (!/^\d+$/.test(value)) {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || !Number.isSafeInteger(parsed) || parsed < 0) {
      return null;
    }
    return parsed;
  }

  static getMetrics(): MemoryState {
    const nodeMemory = process.memoryUsage();
    let memoryCurrent = Number.isFinite(nodeMemory.rss) ? Math.max(0, nodeMemory.rss) : 0;
    let memoryLimit = Number.isFinite(os.totalmem()) ? Math.max(1, os.totalmem()) : 1;
    let memorySource: MemorySource = 'PROCESS_RSS';

    // cgroup v2
    try {
      if (fs.existsSync('/sys/fs/cgroup/memory.current') && fs.existsSync('/sys/fs/cgroup/memory.max')) {
        const currentRaw = fs.readFileSync('/sys/fs/cgroup/memory.current', 'utf8');
        const maxRaw = fs.readFileSync('/sys/fs/cgroup/memory.max', 'utf8');

        const currentVal = this.readSafeNonNegativeInt(currentRaw);
        if (currentVal !== null) {
          memoryCurrent = currentVal;
          memorySource = 'CGROUP_V2';

          const maxVal = this.readSafeNonNegativeInt(maxRaw);
          if (maxVal !== null && maxVal > 0 && maxVal < Number.MAX_SAFE_INTEGER) {
            memoryLimit = maxVal;
          }
        }
      }
    } catch (err) {
      debugLog("Unable to read cgroup v2 memory metrics; falling back to the next memory source.", err);
    }

    // cgroup v1 fallback is checked independently; absence of v2 files is not an exception.
    if (memorySource === "PROCESS_RSS") {
      try {
        if (fs.existsSync('/sys/fs/cgroup/memory/memory.usage_in_bytes') && fs.existsSync('/sys/fs/cgroup/memory/memory.limit_in_bytes')) {
          const currentRaw = fs.readFileSync('/sys/fs/cgroup/memory/memory.usage_in_bytes', 'utf8');
          const maxRaw = fs.readFileSync('/sys/fs/cgroup/memory/memory.limit_in_bytes', 'utf8');
          const currentVal = this.readSafeNonNegativeInt(currentRaw);
          const maxVal = this.readSafeNonNegativeInt(maxRaw);

          if (currentVal !== null) {
            memoryCurrent = currentVal;
            memorySource = 'CGROUP_V1';
            if (maxVal !== null && maxVal > 0 && maxVal < Number.MAX_SAFE_INTEGER) {
              memoryLimit = maxVal;
            }
          }
        }
      } catch (err) {
        debugLog("Unable to read cgroup v1 memory metrics; falling back to process RSS.", err);
      }
    }

    const hostMemoryLimit = Number.isFinite(os.totalmem()) ? Math.max(1, os.totalmem()) : 1;
    if (memoryLimit > hostMemoryLimit) {
      memoryLimit = hostMemoryLimit;
    }
    if (memoryLimit <= 0) {
      memoryLimit = hostMemoryLimit;
    }
    const memoryPercent = this.getPercent(memoryCurrent, memoryLimit);
    
    // Determine status
    let status: MemoryStatus = 'NORMAL';
    if (memoryPercent >= this.oomPercent) {
      status = 'OOM_RISK';
    } else if (memoryPercent >= this.criticalPercent) {
      status = 'CRITICAL';
    } else if (memoryPercent >= this.warningPercent) {
      status = 'WARNING';
    }

    // Capture request and operation details
    const activeRequests = getActiveRequestsCount();
    const activeReqs = getActiveRequestsDetails();
    const currentRoute = activeReqs.length > 0 ? `${activeReqs[0].method} ${activeReqs[0].route}` : 'NONE';
    const currentOperation = OperationTracker.getCurrentOperationSummary();

    // Sum concurrency queue sizes
    const queueSize = pdfLimiter.getQueueSize() + 
                      ocrLimiter.getQueueSize() + 
                      aiLimiter.getQueueSize() + 
                      embeddingLimiter.getQueueSize() + 
                      reportLimiter.getQueueSize();

    return {
      timestamp: new Date().toISOString(),
      pid: process.pid,
      uptime: process.uptime(),
      rss: nodeMemory.rss,
      heapTotal: nodeMemory.heapTotal,
      heapUsed: nodeMemory.heapUsed,
      external: nodeMemory.external,
      arrayBuffers: nodeMemory.arrayBuffers || 0,
      memoryCurrent,
      memoryLimit,
      memoryPercent,
      memorySource: memorySource,
      heapUsedPercent: this.getPercent(nodeMemory.heapUsed, nodeMemory.heapTotal),
      activeRequests,
      activeConnections: activeRequests, // Simple mapped tracking
      currentRoute,
      currentOperation,
      queueSize,
      aiJobs: aiLimiter.getActiveCount(),
      pdfJobs: pdfLimiter.getActiveCount(),
      ocrJobs: ocrLimiter.getActiveCount(),
      status
    };
  }

  static initialize() {
    if (this.intervalId) {
      return;
    }

    if (process.env.MEMORY_MONITOR_ENABLED === "false") {
      debugLog("Memory Monitor is explicitly disabled via ENV");
      return;
    }

    this.validateConfig();

    // Detect previous startup state
    this.runStartupDiagnostic();

    // Write initial clean marker
    this.clearShutdownMarker();

    debugLog(`Memory Monitor started (interval: ${this.intervalMs}ms, Warning: ${this.warningPercent}%, Critical: ${this.criticalPercent}%, OOM: ${this.oomPercent}%)`);
    
    this.intervalId = setInterval(() => {
      this.tick();
    }, this.intervalMs);
  }

  static stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  static tick() {
    try {
      const state = this.getMetrics();
      
      // Update historical leak checks
      this.trackLeakSuspect(state);

      // Persist to Ring Buffer file
      this.persistState(state);

      // Write to SQL system_performance_metrics table for dashboard visual charts
      this.writeToDbMetrics(state);

      // Proactive alerts
      if (state.status === 'OOM_RISK') {
        console.error(`[OOM RISK ALERT] Memory usage is critically high at ${state.memoryPercent.toFixed(2)}%! Route: ${state.currentRoute}, Job: ${state.currentOperation}`);
      } else if (state.status === 'CRITICAL') {
        console.warn(`[MEMORY CRITICAL WARNING] Memory at ${state.memoryPercent.toFixed(2)}%!`);
      }
    } catch (err) {
      console.error("Error during MemoryMonitor tick:", err);
    }
  }

  private static trackLeakSuspect(state: MemoryState) {
    this.rssHistory.push(state.rss);
    this.heapHistory.push(state.heapUsed);

    // Keep history at 15 items
    if (this.rssHistory.length > 15) {
      this.rssHistory.shift();
      this.heapHistory.shift();
    }

    if (this.rssHistory.length >= 10) {
      // Check if RSS and Heap are monotonically increasing
      let rssIncreases = 0;
      let heapIncreases = 0;
      for (let i = 1; i < this.rssHistory.length; i++) {
        if (this.rssHistory[i] > this.rssHistory[i - 1]) rssIncreases++;
        if (this.heapHistory[i] > this.heapHistory[i - 1]) heapIncreases++;
      }

      const requiredIncreases = Math.ceil((this.rssHistory.length - 1) * 0.8);
      if (rssIncreases >= requiredIncreases && heapIncreases >= requiredIncreases) {
        this.leakSuspected = true;
      } else {
        this.leakSuspected = false;
      }
    }
  }

  private static writeToDbMetrics(state: MemoryState) {
    try {
      const timestamp = new Date().toISOString();
      const insertMetric = db.prepare(`
        INSERT INTO system_performance_metrics (id, metric_type, value, details, timestamp)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      const details = JSON.stringify({
        pid: state.pid,
        rss: state.rss,
        heapUsed: state.heapUsed,
        heapTotal: state.heapTotal,
        external: state.external,
        arrayBuffers: state.arrayBuffers,
        limit: state.memoryLimit,
        route: state.currentRoute,
        op: state.currentOperation,
        status: state.status,
        leakSuspected: this.leakSuspected,
      });

      insertMetric.run(
        Math.random().toString(36).substring(7) + '-' + Date.now(),
        'memory_percent',
        state.memoryPercent,
        details,
        timestamp
      );
    } catch (err) {
      console.error("Failed to write memory metrics to the database:", err);
    }
  }

  static persistState(state: MemoryState) {
    try {
      const list = this.readSavedStates();
      list.push(state);

      // Maintain Ring Buffer size boundary
      if (list.length > this.bufferSize) {
        list.splice(0, list.length - this.bufferSize);
      }

      fs.writeFileSync(this.stateFilePath, JSON.stringify(list, null, 2), 'utf8');
    } catch (err) {
      console.error("Failed to persist memory states ring buffer:", err);
    }
  }

  static runStartupDiagnostic() {
    debugLog("[Diagnostic Engine] Running startup diagnostic sequence...");
    
    let abnormalShutdown = false;
    let possibleOOM = false;
    let lastState: Partial<MemoryState> | null = null;

    // 1. Read last state
    const saved = this.getSavedStates();
    if (saved.length > 0) {
      lastState = saved[saved.length - 1];
    }

    // 2. Read shutdown marker
    let shutdownState: { graceful: boolean } | null = null;
    let shutdownMarkerPresent = false;
    try {
      if (fs.existsSync(this.shutdownMarkerPath)) {
        shutdownMarkerPresent = true;
        const parsed: unknown = JSON.parse(fs.readFileSync(this.shutdownMarkerPath, 'utf8'));
        if (parsed && typeof parsed === "object" && "graceful" in parsed && typeof parsed.graceful === "boolean") {
          shutdownState = { graceful: parsed.graceful };
        }
      }
    } catch (err) {
      console.warn("Failed to read the shutdown marker; treating the previous shutdown as abnormal:", err);
    }

    const hasPreviousRun = shutdownMarkerPresent || lastState !== null;
    if (hasPreviousRun && shutdownState?.graceful !== true) {
      abnormalShutdown = true;
      if (typeof lastState?.memoryPercent === "number" && Number.isFinite(lastState.memoryPercent) && lastState.memoryPercent >= this.oomPercent) {
        possibleOOM = true;
      }
    }

    // 3. Track unstable restart loop protect
    const restartLogPath = path.join(this.logDir, "restarts.json");
    let restartTimes: number[] = [];
    const now = Date.now();
    try {
      if (fs.existsSync(restartLogPath)) {
        const parsed = JSON.parse(fs.readFileSync(restartLogPath, 'utf8'));
        restartTimes = Array.isArray(parsed)
          ? parsed.filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < 300000)
          : [];
      }
    } catch (err) {
      console.warn("Failed to read restart history; starting a new restart window:", err);
    }

    restartTimes.push(now);
    
    // Retain restarts in last 5 minutes (300,000ms)
    restartTimes = restartTimes.filter(t => now - t < 300000);
    
    if (restartTimes.length >= 5) {
      this.restartLoopDetected = true;
      console.error(`[CRITICAL] RESTART LOOP PROTECTION TRIGGERED. Process has restarted ${restartTimes.length} times in under 5 minutes.`);
    }

    try {
      fs.writeFileSync(restartLogPath, JSON.stringify(restartTimes), 'utf8');
    } catch (err) {
      console.error("Failed to persist restart history:", err);
    }

    // 4. Log diagnostic outcome
    if (possibleOOM) {
      console.error(`[Diagnostic Outcome] Last session terminated due to POSSIBLY OOM KILLED. Peak RSS: ${lastState?.rss}, Used Percent: ${lastState?.memoryPercent?.toFixed(2)}%`);
      this.logSystemEvent("OOM_KILLED", lastState);
    } else if (abnormalShutdown) {
      console.warn(`[Diagnostic Outcome] Last session terminated due to ABNORMAL_SHUTDOWN / PROCESS_CRASH.`);
      this.logSystemEvent("PROCESS_CRASH", lastState);
    } else if (hasPreviousRun) {
      debugLog(`[Diagnostic Outcome] Last session terminated gracefully.`);
    } else {
      debugLog(`[Diagnostic Outcome] No previous session state found.`);
    }
  }

  private static logSystemEvent(type: string, lastState: Partial<MemoryState> | null) {
    try {
      const timestamp = new Date().toISOString();
      const insertLog = db.prepare(`
        INSERT INTO system_performance_metrics (id, metric_type, value, details, timestamp)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      const details = JSON.stringify({
        eventType: type,
        lastState: lastState,
        leakSuspected: this.leakSuspected,
        restartLoopDetected: this.restartLoopDetected
      });

      insertLog.run(
        Math.random().toString(36).substring(7) + '-' + Date.now(),
        'system_event',
        0,
        details,
        timestamp
      );
    } catch (err) {
      console.error("Failed to write startup diagnostic event to the database:", err);
    }
  }

  static writeShutdownMarker(graceful: boolean) {
    let lastState: MemoryState | null = null;
    try {
      lastState = this.getMetrics();
    } catch (err) {
      console.error("Failed to collect final memory metrics during shutdown:", err);
    }

    const shutdown: ShutdownState = {
      graceful,
      timestamp: new Date().toISOString(),
      lastState
    };
    try {
      if (!fs.existsSync(this.logDir)) {
        fs.mkdirSync(this.logDir, { recursive: true });
      }
      fs.writeFileSync(this.shutdownMarkerPath, JSON.stringify(shutdown, null, 2), 'utf8');
    } catch (err) {
      console.error("Failed to write shutdown marker:", err);
    }
  }

  private static readSavedStates(): Partial<MemoryState>[] {
    if (!fs.existsSync(this.stateFilePath)) {
      return [];
    }

    const parsed: unknown = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf8'));
    if (!Array.isArray(parsed)) {
      throw new Error("Persistent memory states must contain a JSON array.");
    }

    return parsed.filter((entry): entry is Partial<MemoryState> => {
      if (!entry || typeof entry !== "object") {
        return false;
      }
      const state = entry as Record<string, unknown>;
      return typeof state.rss === "number"
        && Number.isFinite(state.rss)
        && typeof state.memoryPercent === "number"
        && Number.isFinite(state.memoryPercent);
    });
  }

  static getSavedStates(): Partial<MemoryState>[] {
    try {
      return this.readSavedStates();
    } catch (err) {
      console.warn("Failed to read persistent memory states:", err);
      return [];
    }
  }

  static clearShutdownMarker() {
    try {
      if (fs.existsSync(this.shutdownMarkerPath)) {
        fs.unlinkSync(this.shutdownMarkerPath);
      }
    } catch (err) {
      console.error("Failed to clear shutdown marker:", err);
    }
  }

  static isLeakSuspected() {
    return this.leakSuspected;
  }

  static isRestartLoopDetected() {
    return this.restartLoopDetected;
  }
}
export default MemoryMonitor;
