import fs from "fs";
import { testNow } from "../testUtils/testClock";
import path from "path";
import os from "os";
import { mkdtempSync, rmSync } from "fs";

const originalCwd = process.cwd();
const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-memory-monitor-test-"));
process.chdir(isolatedRoot);

const [{ MemoryMonitor }, { OperationTracker }, { pdfLimiter, ocrLimiter, aiLimiter }] = await Promise.all([
  import("./MemoryMonitor"),
  import("./OperationTracker"),
  import("./ConcurrencyManager"),
]);

async function runTests() {
  console.log("=================================================");
  console.log("RUNNING PRODUCTION MEMORY MONITOR UNIT & INTEGRATION TESTS");
  console.log("=================================================");

  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, msg: string) => {
    if (condition) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
      failed++;
    }
  };

  // --- 1. CONFIGURATION VALIDATION TESTS ---
  try {
    console.log("\n--- Testing Configuration Thresholds ---");
    // Validate default settings don't crash
    MemoryMonitor.validateConfig();
    assert(true, "Default memory monitor config thresholds validated successfully.");

    const originalWarning = process.env.MEMORY_WARNING_PERCENT;
    const originalCritical = process.env.MEMORY_CRITICAL_PERCENT;
    const originalOom = process.env.MEMORY_OOM_PERCENT;
    try {
      process.env.MEMORY_WARNING_PERCENT = "85invalid";
      process.env.MEMORY_CRITICAL_PERCENT = "85";
      process.env.MEMORY_OOM_PERCENT = "95";
      MemoryMonitor.validateConfig();
      assert(true, "Malformed numeric configuration falls back instead of partially parsing.");
    } finally {
      if (originalWarning === undefined) delete process.env.MEMORY_WARNING_PERCENT;
      else process.env.MEMORY_WARNING_PERCENT = originalWarning;
      if (originalCritical === undefined) delete process.env.MEMORY_CRITICAL_PERCENT;
      else process.env.MEMORY_CRITICAL_PERCENT = originalCritical;
      if (originalOom === undefined) delete process.env.MEMORY_OOM_PERCENT;
      else process.env.MEMORY_OOM_PERCENT = originalOom;
      MemoryMonitor.validateConfig();
    }
  } catch (err: any) {
    assert(false, `Config validation failed: ${err.message}`);
  }

  // --- 2. METRIC COLLECTION & CGROUP TESTS ---
  try {
    console.log("\n--- Testing Memory Metric Calculations ---");
    const metrics = MemoryMonitor.getMetrics();
    
    assert(metrics.pid > 0, "PID is correctly resolved.");
    assert(metrics.rss > 0, "RSS memory is correctly captured.");
    assert(metrics.heapTotal > 0, "heapTotal is correctly captured.");
    assert(metrics.heapUsed > 0, "heapUsed is correctly captured.");
    assert(metrics.memoryLimit > 0, "Memory limit is parsed (falls back to system total RAM or cgroups).");
    assert(metrics.memoryPercent >= 0, `Memory percentage calculated correctly: ${metrics.memoryPercent.toFixed(2)}%`);
    assert(["CGROUP_V1", "CGROUP_V2", "PROCESS_RSS"].includes(metrics.memorySource), "Memory source is identified.");
    assert(['NORMAL', 'WARNING', 'CRITICAL', 'OOM_RISK'].includes(metrics.status), `Memory status is categorized as ${metrics.status}`);
  } catch (err: any) {
    assert(false, `Metrics calculation crashed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Memory Metrics Boundary Handling ---");
    const originalExistsSync = fs.existsSync;
    const originalReadFileSync = fs.readFileSync;
    const originalTotalmem = os.totalmem;
    const v2CurrentPath = "/sys/fs/cgroup/memory.current";
    const v2LimitPath = "/sys/fs/cgroup/memory.max";
    fs.existsSync = ((filePath: fs.PathLike) => filePath.toString() === v2CurrentPath || filePath.toString() === v2LimitPath) as typeof fs.existsSync;
    Object.defineProperty(fs, "readFileSync", {
      configurable: true,
      value: (filePath: fs.PathOrFileDescriptor) => {
        if (filePath === v2CurrentPath) return "2000";
        if (filePath === v2LimitPath) return "1000";
        throw new Error("Unexpected cgroup file read");
      },
    });
    os.totalmem = () => 10_000;
    try {
      const overLimit = MemoryMonitor.getMetrics();
      assert(overLimit.memoryCurrent === 2000, "Reported memory usage is not clipped to its configured limit.");
      assert(overLimit.memoryPercent === 200, "Memory percentage reports usage above 100 percent.");
      assert(overLimit.status === "OOM_RISK", "Usage above the memory limit is classified as an OOM risk.");
    } finally {
      fs.existsSync = originalExistsSync;
      fs.readFileSync = originalReadFileSync;
      os.totalmem = originalTotalmem;
    }
  } catch (err: any) {
    assert(false, `Memory metric boundary test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Cgroup Metric Parsing ---");
    const originalExistsSync = fs.existsSync;
    const originalReadFileSync = fs.readFileSync;
    fs.existsSync = ((filePath: fs.PathLike) => filePath.toString() === "/sys/fs/cgroup/memory.current" || filePath.toString() === "/sys/fs/cgroup/memory.max") as typeof fs.existsSync;
    Object.defineProperty(fs, "readFileSync", {
      configurable: true,
      value: (filePath: fs.PathOrFileDescriptor) => filePath === "/sys/fs/cgroup/memory.current" ? "123bytes" : "1000",
    });
    try {
      assert(
        MemoryMonitor.getMetrics().memorySource === "PROCESS_RSS",
        "Malformed cgroup values are rejected instead of partially parsed."
      );
    } finally {
      fs.existsSync = originalExistsSync;
      fs.readFileSync = originalReadFileSync;
    }
  } catch (err: any) {
    assert(false, `Cgroup metric parsing test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Zero-Usage Cgroup Metrics ---");
    const originalExistsSync = fs.existsSync;
    const originalReadFileSync = fs.readFileSync;
    fs.existsSync = ((filePath: fs.PathLike) => filePath.toString() === "/sys/fs/cgroup/memory.current" || filePath.toString() === "/sys/fs/cgroup/memory.max") as typeof fs.existsSync;
    Object.defineProperty(fs, "readFileSync", {
      configurable: true,
      value: (filePath: fs.PathOrFileDescriptor) => filePath === "/sys/fs/cgroup/memory.current" ? "0" : "1000",
    });
    try {
      const zeroUsage = MemoryMonitor.getMetrics();
      assert(zeroUsage.memorySource === "CGROUP_V2", "A zero cgroup usage reading is accepted as a valid metric.");
      assert(zeroUsage.memoryCurrent === 0, "A zero cgroup usage reading is preserved.");
    } finally {
      fs.existsSync = originalExistsSync;
      fs.readFileSync = originalReadFileSync;
    }
  } catch (err: any) {
    assert(false, `Zero-usage cgroup test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Cgroup v1 Metrics ---");
    const originalExistsSync = fs.existsSync;
    const originalReadFileSync = fs.readFileSync;
    const usagePath = "/sys/fs/cgroup/memory/memory.usage_in_bytes";
    const limitPath = "/sys/fs/cgroup/memory/memory.limit_in_bytes";
    fs.existsSync = ((filePath: fs.PathLike) => filePath.toString() === usagePath || filePath.toString() === limitPath) as typeof fs.existsSync;
    Object.defineProperty(fs, "readFileSync", {
      configurable: true,
      value: (filePath: fs.PathOrFileDescriptor) => filePath === usagePath ? "500" : "2000",
    });
    try {
      const cgroupV1Metrics = MemoryMonitor.getMetrics();
      assert(cgroupV1Metrics.memorySource === "CGROUP_V1", "Cgroup v1 is used when its metrics are available.");
      assert(cgroupV1Metrics.memoryCurrent === 500 && cgroupV1Metrics.memoryLimit === 2000, "Cgroup v1 usage and limit are reported.");
      assert(cgroupV1Metrics.memoryPercent === 25, "Cgroup v1 memory percentage is calculated from its limit.");
    } finally {
      fs.existsSync = originalExistsSync;
      fs.readFileSync = originalReadFileSync;
    }
  } catch (err: any) {
    assert(false, `Cgroup v1 metric test failed: ${err.message}`);
  }

  // --- 3. CONCURRENCY & WORKLOAD PROTECTION TESTS ---
  try {
    console.log("\n--- Testing Concurrency Limiters ---");
    assert(pdfLimiter.getMaxConcurrency() === 2, "PDF Concurrency is correctly capped at 2.");
    assert(ocrLimiter.getMaxConcurrency() === 2, "OCR Concurrency is correctly capped at 2.");
    assert(aiLimiter.getMaxConcurrency() === 3, "AI Concurrency is correctly capped at 3.");

    // Simulate busy queue
    let runCount = 0;
    const task = async () => {
      runCount++;
      await new Promise<void>((resolve) => setImmediate(resolve));
    };

    // Parallel schedule tasks
    pdfLimiter.run(task);
    pdfLimiter.run(task);
    const p3 = pdfLimiter.run(task); // Queue this task
    
    assert(pdfLimiter.getActiveCount() <= 2, "PDF execution count stays within limit.");
    assert(pdfLimiter.getQueueSize() === 1, "Excess PDF tasks are correctly enqueued.");
    
    await p3; // Wait for resolving
  } catch (err: any) {
    assert(false, `Concurrency managers crashed: ${err.message}`);
  }

  // --- 4. PERSISTENT RING BUFFER TESTS ---
  try {
    console.log("\n--- Testing State Persistent Ring Buffer ---");
    const originalStates = MemoryMonitor.getSavedStates();
    const metrics = MemoryMonitor.getMetrics();
    
    // Simulate writes manually to populate the state file
    MemoryMonitor.persistState(metrics);
    
    const logDir = path.join(process.cwd(), "logs", "runtime");
    const stateFilePath = path.join(logDir, "memory-state.json");
    
    // Check if files or directory got created
    assert(fs.existsSync(logDir), "Memory Monitor logs directory is persistently created.");
    assert(fs.existsSync(stateFilePath), "memory-state.json ring-buffer file got populated.");
    
    const saved = MemoryMonitor.getSavedStates();
    assert(saved.length > 0, "Persistent states can be read successfully from state file.");

    const corruptStateFile = "{invalid-json";
    fs.writeFileSync(stateFilePath, corruptStateFile);
    const originalError = console.error;
    console.error = () => {};
    try {
      MemoryMonitor.persistState(metrics);
    } finally {
      console.error = originalError;
    }
    assert(
      fs.readFileSync(stateFilePath, "utf8") === corruptStateFile,
      "Persistence does not overwrite a corrupt state file with incomplete history."
    );

    const originalBufferSize = process.env.MEMORY_STATE_BUFFER_SIZE;
    try {
      process.env.MEMORY_STATE_BUFFER_SIZE = "2";
      MemoryMonitor.validateConfig();
      fs.writeFileSync(stateFilePath, JSON.stringify([metrics, metrics, metrics, metrics]));
      MemoryMonitor.persistState(metrics);
      assert(
        MemoryMonitor.getSavedStates().length === 2,
        "Persistent state buffer is fully trimmed when its configured size is reduced."
      );
    } finally {
      if (originalBufferSize === undefined) {
        delete process.env.MEMORY_STATE_BUFFER_SIZE;
      } else {
        process.env.MEMORY_STATE_BUFFER_SIZE = originalBufferSize;
      }
      MemoryMonitor.validateConfig();
    }
  } catch (err: any) {
    assert(false, `State Ring Buffer storage test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Monitor Initialization ---");
    const originalEnabled = process.env.MEMORY_MONITOR_ENABLED;
    const originalInterval = process.env.MEMORY_MONITOR_INTERVAL_MS;
    const originalSetInterval = globalThis.setInterval;
    const originalClearInterval = globalThis.clearInterval;
    const scheduledIntervals: ReturnType<typeof setInterval>[] = [];
    const logDir = path.join(process.cwd(), "logs", "runtime");
    const restartLogPath = path.join(logDir, "restarts.json");
    const shutdownMarkerPath = path.join(logDir, "shutdown-marker.json");
    const restartLog = [testNow() - 1000];
    fs.writeFileSync(restartLogPath, JSON.stringify(restartLog));
    fs.writeFileSync(shutdownMarkerPath, JSON.stringify({ graceful: true }));
    process.env.MEMORY_MONITOR_ENABLED = "false";
    const originalWarning = process.env.MEMORY_WARNING_PERCENT;
    const originalCritical = process.env.MEMORY_CRITICAL_PERCENT;
    const originalOom = process.env.MEMORY_OOM_PERCENT;
    process.env.MEMORY_WARNING_PERCENT = "95";
    process.env.MEMORY_CRITICAL_PERCENT = "85";
    process.env.MEMORY_OOM_PERCENT = "95";
    try {
      MemoryMonitor.initialize();
      assert(
        JSON.stringify(JSON.parse(fs.readFileSync(restartLogPath, "utf8"))) === JSON.stringify(restartLog),
        "Disabled monitor initialization does not record a restart."
      );
      assert(fs.existsSync(shutdownMarkerPath), "Disabled monitor initialization preserves the shutdown marker.");
      assert(true, "Disabled monitor initialization ignores unused threshold configuration.");
    } finally {
      if (originalWarning === undefined) delete process.env.MEMORY_WARNING_PERCENT;
      else process.env.MEMORY_WARNING_PERCENT = originalWarning;
      if (originalCritical === undefined) delete process.env.MEMORY_CRITICAL_PERCENT;
      else process.env.MEMORY_CRITICAL_PERCENT = originalCritical;
      if (originalOom === undefined) delete process.env.MEMORY_OOM_PERCENT;
      else process.env.MEMORY_OOM_PERCENT = originalOom;
      MemoryMonitor.clearShutdownMarker();
    }

    process.env.MEMORY_MONITOR_ENABLED = "true";
    process.env.MEMORY_MONITOR_INTERVAL_MS = "3600000";
    globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
      const handle = originalSetInterval(...args);
      scheduledIntervals.push(handle);
      return handle;
    }) as typeof setInterval;
    try {
      MemoryMonitor.initialize();
      MemoryMonitor.initialize();
      assert(
        scheduledIntervals.length === 1,
        "Repeated initialization does not create duplicate monitoring intervals."
      );
    } finally {
      MemoryMonitor.stop();
      scheduledIntervals.forEach(handle => originalClearInterval(handle));
      globalThis.setInterval = originalSetInterval;
      globalThis.clearInterval = originalClearInterval;
      if (originalEnabled === undefined) {
        delete process.env.MEMORY_MONITOR_ENABLED;
      } else {
        process.env.MEMORY_MONITOR_ENABLED = originalEnabled;
      }
      if (originalInterval === undefined) {
        delete process.env.MEMORY_MONITOR_INTERVAL_MS;
      } else {
        process.env.MEMORY_MONITOR_INTERVAL_MS = originalInterval;
      }
    }
  } catch (err: any) {
    assert(false, `Monitor initialization test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing OOM State Persistence ---");
    const metrics = MemoryMonitor.getMetrics();
    const highMemoryState = { ...metrics, memoryPercent: 99, status: "OOM_RISK" as const };
    const statesBeforeTick = MemoryMonitor.getSavedStates().length;
    const originalGetMetrics = MemoryMonitor.getMetrics;
    const originalError = console.error;
    MemoryMonitor.getMetrics = () => highMemoryState;
    console.error = () => {};
    try {
      MemoryMonitor.tick();
    } finally {
      MemoryMonitor.getMetrics = originalGetMetrics;
      console.error = originalError;
    }
    assert(
      MemoryMonitor.getSavedStates().length === statesBeforeTick + 1,
      "OOM state is persisted once per monitoring tick."
    );
  } catch (err: any) {
    assert(false, `OOM state persistence test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Memory Leak Trend Threshold ---");
    const metrics = MemoryMonitor.getMetrics();
    const originalGetMetrics = MemoryMonitor.getMetrics;
    const trend = [1, 1, -1, 1, 1, 1, 1, 1, -1];
    let rss = metrics.rss;
    let heapUsed = metrics.heapUsed;
    let sampleIndex = 0;
    MemoryMonitor.getMetrics = () => {
      const change = trend[sampleIndex++];
      rss += change;
      heapUsed += change;
      return { ...metrics, rss, heapUsed };
    };
    try {
      for (let index = 0; index < trend.length; index++) {
        MemoryMonitor.tick();
      }
    } finally {
      MemoryMonitor.getMetrics = originalGetMetrics;
    }
    assert(
      !MemoryMonitor.isLeakSuspected(),
      "A trend below the 80 percent increase threshold is not flagged as a leak."
    );
  } catch (err: any) {
    assert(false, `Memory leak trend test failed: ${err.message}`);
  }

  // --- 5. GRACEFUL SHUTDOWN & CRASH MARKERS ---
  try {
    console.log("\n--- Testing Graceful Shutdown and Recovery Diagnostic ---");
    MemoryMonitor.writeShutdownMarker(true);
    const markerFile = path.join(process.cwd(), "logs", "runtime", "shutdown-marker.json");
    
    assert(fs.existsSync(markerFile), "Shutdown marker is successfully written to storage.");
    const content = JSON.parse(fs.readFileSync(markerFile, 'utf8'));
    assert(content.graceful === true, "Graceful termination flag is set correctly.");
    
    // Clear marker
    MemoryMonitor.clearShutdownMarker();
    assert(!fs.existsSync(markerFile), "Shutdown marker is correctly cleared during normal startup.");
  } catch (err: any) {
    assert(false, `Shutdown markers check failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Shutdown Marker Resilience ---");
    const originalGetMetrics = MemoryMonitor.getMetrics;
    const originalError = console.error;
    const markerFile = path.join(process.cwd(), "logs", "runtime", "shutdown-marker.json");
    MemoryMonitor.getMetrics = () => {
      throw new Error("Metrics unavailable during shutdown");
    };
    console.error = () => {};
    try {
      MemoryMonitor.writeShutdownMarker(true);
    } finally {
      MemoryMonitor.getMetrics = originalGetMetrics;
      console.error = originalError;
    }

    const marker = JSON.parse(fs.readFileSync(markerFile, "utf8"));
    assert(marker.graceful === true, "Shutdown marker is written even when final metric collection fails.");
    assert(marker.lastState === null, "Shutdown marker records unavailable final metrics as null.");
  } catch (err: any) {
    assert(false, `Shutdown marker resilience test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing First-Run Startup Diagnostic ---");
    const logDir = path.join(process.cwd(), "logs", "runtime");
    const stateFilePath = path.join(logDir, "memory-state.json");
    const restartLogPath = path.join(logDir, "restarts.json");
    const shutdownMarkerPath = path.join(logDir, "shutdown-marker.json");
    for (const filePath of [stateFilePath, restartLogPath, shutdownMarkerPath]) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    const originalWarn = console.warn;
    const originalLog = console.log;
    let diagnosticWarning = "";
    let diagnosticOutput = "";
    console.warn = (...args: unknown[]) => {
      diagnosticWarning += args.join(" ");
    };
    console.log = (...args: unknown[]) => {
      diagnosticOutput += args.join(" ");
    };
    try {
      MemoryMonitor.runStartupDiagnostic();
    } finally {
      console.warn = originalWarn;
      console.log = originalLog;
    }

    assert(
      !diagnosticWarning.includes("ABNORMAL_SHUTDOWN"),
      "A first startup without prior state or a shutdown marker is not reported as an abnormal shutdown."
    );
    assert(
      diagnosticOutput.includes("No previous session state found."),
      "A first startup is not described as a graceful shutdown of a nonexistent previous session."
    );
  } catch (err: any) {
    assert(false, `First-run startup diagnostic test failed: ${err.message}`);
  }

  try {
    console.log("\n--- Testing Startup Diagnostic Recovery from Corrupt State ---");
    const logDir = path.join(process.cwd(), "logs", "runtime");
    const stateFilePath = path.join(logDir, "memory-state.json");
    const restartLogPath = path.join(logDir, "restarts.json");
    const validState = MemoryMonitor.getMetrics();

    fs.writeFileSync(stateFilePath, JSON.stringify([
      { ...validState, memoryPercent: null },
      validState,
    ]));
    const savedStates = MemoryMonitor.getSavedStates();
    assert(
      savedStates.length === 1 && Number.isFinite(savedStates[0].memoryPercent),
      "Malformed persisted memory entries are excluded from diagnostic state."
    );

    const now = testNow();
    fs.writeFileSync(restartLogPath, JSON.stringify([now - 400000, now + 60000, now - 1000]));
    fs.writeFileSync(path.join(logDir, "shutdown-marker.json"), JSON.stringify({ graceful: "yes" }));

    const originalWarn = console.warn;
    let diagnosticWarning = "";
    console.warn = (...args: unknown[]) => {
      diagnosticWarning = args.join(" ");
    };
    try {
      MemoryMonitor.runStartupDiagnostic();
    } finally {
      console.warn = originalWarn;
    }

    const restartTimes = JSON.parse(fs.readFileSync(restartLogPath, "utf8"));
    assert(
      restartTimes.every((timestamp: unknown) => typeof timestamp === "number" && timestamp <= testNow() && testNow() - timestamp < 300000),
      "Restart history excludes expired and future timestamps."
    );
    assert(
      diagnosticWarning.includes("ABNORMAL_SHUTDOWN"),
      "Malformed shutdown markers are treated as abnormal shutdowns."
    );
  } catch (err: any) {
    assert(false, `Startup diagnostic recovery test failed: ${err.message}`);
  }

  // --- SUMMARY ---
  console.log("\n=================================================");
  console.log(`TEST EXECUTION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================");

  if (failed > 0) {
    throw new Error(`${failed} memory monitor test(s) failed.`);
  }
}

runTests().catch(err => {
  console.error("Test runner crashed:", err);
  process.exitCode = 1;
}).finally(() => {
  process.chdir(originalCwd);
  rmSync(isolatedRoot, { recursive: true, force: true });
});
