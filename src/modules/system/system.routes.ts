import { Router } from "express";
import os from "os";
import fs from "fs";
import { systemLogs } from "../../server";
import db from "../../db/database";
import { firestoreDb, collection, getDocs, doc, setDoc, getDoc } from "../../firebaseAdmin";
import { auth, checkResourceAccess, getAccountType, requireRoles } from "../../middleware/auth";
import { mapRoleToDb } from "../../utils/role";
import { MemoryMonitor } from "../../services/MemoryMonitor";
import { SharedDirectoryService } from "../../application/services/sharedDirectory.service";
import { randomUUID } from "node:crypto";

const router = Router();

// Store memory alerts realistically based on actual events if any
let activeAlerts: any[] = [];

let baseWafBlocks = 0;
let baseBandwidth = 0;

function getEffectiveSystemUser(req: any) {
  const sessionUser = req.user || req.session?.user;
  if (!sessionUser) return null;
  try {
    let currentUser: any = null;
    if (sessionUser.id) {
      currentUser = db.prepare("SELECT id, username, name, role, account_type, title FROM users WHERE id = ?").get(sessionUser.id) as any;
    }
    if (!currentUser && sessionUser.username) {
      currentUser = db.prepare("SELECT id, username, name, role, account_type, title FROM users WHERE username = ? LIMIT 1").get(sessionUser.username) as any;
    }
    return currentUser ? { ...sessionUser, ...currentUser } : sessionUser;
  } catch (error) {
    return sessionUser;
  }
}

function canMonitorSystem(user: any) {
  const role = mapRoleToDb(user?.role);
  if (role === "admin" || role === "director") return true;
  const permissions = db.prepare("SELECT manageUsers FROM role_permissions WHERE role = ?").get(role) as any;
  return !!permissions?.manageUsers;
}

function requireSystemMonitor(req: any, res: any, next: any) {
  const user = getEffectiveSystemUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentication required." });
  if (!canMonitorSystem(user)) return res.status(403).json({ success: false, error: "System monitoring permission required." });
  next();
}

router.post("/audit-logs", auth, (req, res) => {
  try {
    const currentUser = (req as any).user || (req as any).session?.user;
    const { action, target } = req.body;
    if (typeof action !== "string" || !action.trim() || action.length > 200 ||
        (target !== undefined && (typeof target !== "string" || target.length > 300))) {
      return res.status(400).json({ success: false, error: "Invalid audit log payload." });
    }
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const logUser = currentUser?.name || currentUser?.username || "Nhân viên";
    const logAction = action.trim();
    
    db.prepare(`INSERT INTO audit_logs VALUES (?,?,?,?)`).run(
      Date.now().toString(),
      logUser,
      `${logAction}${target ? ' - ' + target : ''}`,
      timeStr
    );
    res.json({ success: true, time: timeStr });
  } catch (e: any) {
    res.status(500).json({ success: false, error: String(e) });
  }
});

router.get("/status", auth, requireSystemMonitor, (req, res) => {
  let realAuditLogs: any[] = [];
  try {
     const staffUsers = SharedDirectoryService.listPersonnel({
       includeAdmins: true,
       includePartners: true
     });
     const getRealUser = (idx: number, defaultRole = 'staff') => {
       if (staffUsers && staffUsers.length > 0) {
         const u = staffUsers[idx % staffUsers.length];
         return { name: u.name || u.username, role: u.role || defaultRole };
       }
      return { name: "Không xác định", role: defaultRole };
     };

     const logs = db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50").all() as any[];
     if (logs && logs.length > 0) {
        realAuditLogs = logs.map((l: any, i: number) => {
           let userName = l.user;
           let userRole = l.user?.toLowerCase().includes("admin") || l.user?.toLowerCase().includes("giám đốc") ? "admin" : "staff";
           
           return {
              id: l.id,
              time: l.time || new Date().toLocaleTimeString('vi-VN'),
              user: userName,
              action: l.action || "Thao tác hệ thống",
              target: l.action?.includes("Đăng nhập") || l.action?.includes("Đăng xuất") ? "Hệ thống Web" : "Hồ sơ vụ việc",
              role: userRole,
              status: l.action?.toLowerCase().includes("chặn") || l.action?.toLowerCase().includes("từ chối") ? "Đã chặn" : "Thành công"
           };
        });
     }
  } catch(e) {}
  
  // Read real counts from DB
  let usersCount = 0;
  let docsCount = 0;
  try {
     const u = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
     usersCount = u?.count || 0;
     
     const cases = db.prepare("SELECT COUNT(*) as count FROM cases").get() as { count: number };
     const files = db.prepare("SELECT COUNT(*) as count FROM files").get() as { count: number };
     const legalDocs = db.prepare("SELECT COUNT(*) as count FROM legal_documents").get() as { count: number };
     const erpRecords = db.prepare("SELECT COUNT(*) as count FROM erp_records").get() as { count: number };
     docsCount = (cases?.count || 0) + (files?.count || 0) + (legalDocs?.count || 0) + (erpRecords?.count || 0);
  } catch(e) {}

  // Database actual size for storage
  let storageRealUsed = 0; 
  const dbPath = process.env.NODE_ENV === "production" ? "/tmp/lawfirm.db" : "lawfirm.db";
  try {
     if (fs.existsSync(dbPath)) {
        const stats = fs.statSync(dbPath);
        storageRealUsed = stats.size / (1024 * 1024 * 1024);
        // keep it realistic by not setting it too high
     }
  } catch(e) {}

  const cpuCount = Math.max(1, os.cpus().length);
  const cpuUsage = Math.min(100, ((os.loadavg()[0] || 0) / cpuCount) * 100);
  
  // Use process memory instead of os.totalmem, which often reads the host VM's 4GB limit
  // and looks like fake/placeholder data.
  const memUsage = process.memoryUsage();
  const usedMemMB = memUsage.rss / 1024 / 1024;
  const memoryMetrics = MemoryMonitor.getMetrics();
  const totalMemMB = memoryMetrics.memoryLimit / 1024 / 1024;
  const usedMemPercent = memoryMetrics.memoryPercent;
  
  let totalDisk = 0;
  try {
    if (fs.existsSync(dbPath) && typeof (fs as any).statfsSync === "function") {
      const diskStats = (fs as any).statfsSync(dbPath);
      totalDisk = (Number(diskStats.blocks) * Number(diskStats.bsize)) / (1024 * 1024 * 1024);
    }
  } catch (e) {}
  
  const networkIn = 0;
  const networkOut = 0;

  // Read real data for DB Status
  let dbConnections = 1; // Sqlite uses 1 file connection
  let slowQueries = 0;
  
  // Real active sessions
  let realActiveConnections = 0;
  let realAdminSessions = 0;
  let activeSessionsList: any[] = [];
  try {
     const sessions = db.prepare("SELECT sess FROM sessions WHERE expire > ?").all(new Date().toISOString()) as any[];
     if (sessions && sessions.length > 0) {
        const uniqueUsers = new Map<string, any>();
        sessions.forEach(s => {
           try {
              const sessData = JSON.parse(s.sess);
              if (sessData && sessData.user) {
                 const username = sessData.user.username;
                 if (!uniqueUsers.has(username)) {
                    uniqueUsers.set(username, sessData);
                 }
              }
           } catch(e) {}
        });
        
        realActiveConnections = uniqueUsers.size;
        realAdminSessions = Array.from(uniqueUsers.values()).filter(d => {
          const r = d.user?.role?.toLowerCase();
          return r === 'admin' || r === 'director';
        }).length;
        
        activeSessionsList = Array.from(uniqueUsers.entries()).map(([username, data]) => {
           const u = data.user;
           let loginTime = new Date();
           try {
              if (data.cookie && data.cookie.expires) {
                 loginTime = new Date(new Date(data.cookie.expires).getTime() - 86400000);
              }
           } catch(e) {}
           return {
             ip: "---",
             user: u.username,
             name: u.name || u.username,
             time: loginTime.toISOString()
           };
        });
     }
  } catch(e) {}

  // Real login stats from audit logs today
  let loginsToday = 0;
  let loginsFailedToday = 0;
  let newDevicesToday = 0;
  let chartData = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  try {
     // Populate chart data based on real logs roughly
        const allLogs = db.prepare("SELECT * FROM audit_logs").all() as any[];
        const today = new Date().toISOString().slice(0, 10);
        const todayLogs = allLogs.filter((log) => String(log.performedAt || log.time || log.created_at || "").slice(0, 10) === today);
        loginsToday = todayLogs.filter(l => l.action?.toLowerCase().includes("đăng nhập") && !l.action?.toLowerCase().includes("thất bại") && !l.action?.toLowerCase().includes("sai")).length;
        loginsFailedToday = todayLogs.filter(l => l.action?.toLowerCase().includes("thất bại") || l.action?.toLowerCase().includes("sai")).length;
     
     // basic mapping to chart data just taking overall count
     if (loginsToday > 0) {
        chartData[11] = loginsToday; 
     }
  } catch(e) {}

  const dbStatus = {
    connections: dbConnections,
    slowQueries: slowQueries,
    status: "Hoạt động"
  };

  const loginStats = {
    success: loginsToday,
    failed: loginsFailedToday,
    newDevices: newDevicesToday,
    chartData: chartData
  };
  
  const overallStats = {
    totalUsers: usersCount,
    totalUsersTodayIncrease: 0, 
    totalDocuments: docsCount,
    totalDocumentsTodayIncrease: 0,
    storageUsed: storageRealUsed.toFixed(4),
    storageTotal: totalDisk,
    bandwidthUsed: baseBandwidth.toFixed(2),
    attacksBlocked: systemLogs.length,
    attacksBlockedIncrease: 0, 
    uptimePercent: null
  };

  // derived metrics for UI
  const suspiciousIPs = activeAlerts.filter(a => a.title.includes("IP đáng ngờ")).length;
  const unauthorizedAccess = activeAlerts.filter(a => a.title.includes("Truy cập trái phép")).length;

  res.json({
    success: true,
    data: {
      uptime: process.uptime(),
      cpuUsage: Math.min(cpuUsage * 10, 100), 
      memoryUsage: usedMemPercent,
      totalMem: totalMemMB,
      usedMem: usedMemMB.toFixed(1),
      memUnit: "MB",
      platform: os.platform(),
      osRelease: os.release(),
      nodeVersion: process.version,
      diskUsage: totalDisk > 0 ? Math.min(100, (storageRealUsed / totalDisk) * 100) : 0,
      totalDisk,
      usedDisk: storageRealUsed.toFixed(4),
      networkIn,
      networkOut,
      networkSource: "UNAVAILABLE",
      logs: activeAlerts,
      activeConnections: realActiveConnections,
      adminSessions: realAdminSessions,
      activeSessionsList,
      suspiciousSessions: suspiciousIPs,
      suspiciousIPs: suspiciousIPs,
      unauthorizedAccess: unauthorizedAccess,
      status: activeAlerts.length > 0 ? "warning" : "ok",
      wafBlocks: systemLogs.length,
      dbStatus,
      loginStats,
      auditLogs: realAuditLogs,
      overallStats
    }
  });
});

router.post("/metrics", auth, (req: any, res) => {
  try {
    const user = req.user || req.session?.user;
    const role = mapRoleToDb(user?.role);
    const roleExists = !!db.prepare("SELECT 1 FROM role_permissions WHERE role = ?").get(role);
    if (!user || !roleExists || getAccountType(user.role) !== "INTERNAL") {
      return res.status(403).json({ success: false, error: "Performance metrics may only be submitted by internal staff." });
    }
    const { metric_type, value, details } = req.body;
    const allowedMetricTypes = new Set([
      "page_load_duration",
      "voip_call_latency",
      "audio_jitter",
      "call_decline_latency"
    ]);
    if (!allowedMetricTypes.has(metric_type) || !Number.isFinite(Number(value)) ||
        Number(value) < 0 || Number(value) > 1_000_000 ||
        (details !== undefined && (typeof details !== "string" || details.length > 500))) {
      return res.status(400).json({ success: false, error: "Invalid performance metric payload." });
    }
    db.prepare(`
      INSERT INTO system_performance_metrics (id, metric_type, value, details, timestamp)
      VALUES (?, ?, ?, ?, ?)
    `).run(`metric-${randomUUID()}`, metric_type, Number(value), details || "", new Date().toISOString());
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ success: false, error: String(e) });
  }
});

router.post("/qa-evaluation", requireRoles("admin", "director", "controller", "prosecutor"), (req, res) => {
  try {
    const { id, call_id, staff_name, score, has_violation, violated_keywords, audited_at, details } = req.body;
    db.prepare(`
      INSERT INTO quality_assurance_evaluations (id, call_id, staff_name, score, has_violation, violated_keywords, audited_at, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        call_id = excluded.call_id,
        staff_name = excluded.staff_name,
        score = excluded.score,
        has_violation = excluded.has_violation,
        violated_keywords = excluded.violated_keywords,
        audited_at = excluded.audited_at,
        details = excluded.details
    `).run(
      id, call_id, staff_name, score, has_violation ? 1 : 0,
      typeof violated_keywords === "string" ? violated_keywords : JSON.stringify(violated_keywords || []),
      audited_at, details
    );
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ success: false, error: String(e) });
  }
});

router.get("/qa-evaluations", auth, (req, res) => {
  try {
    const user = (req as any).user || (req as any).session?.user;
    if (!user) return res.status(401).json({ success: false, error: "Authentication required." });
    const canViewAll = canMonitorSystem(getEffectiveSystemUser(req)) ||
      ["controller", "prosecutor"].includes(mapRoleToDb(user.role));
    const ownName = String(user.name || user.username || "");
    const requestedName = typeof req.query.staffName === "string" ? req.query.staffName : "";
    if (!canViewAll && requestedName && requestedName !== ownName) {
      return res.status(403).json({ success: false, error: "You may only view your own evaluations." });
    }
    const staffName = canViewAll ? requestedName : ownName;
    let query = "SELECT * FROM quality_assurance_evaluations";
    const params: any[] = [];
    if (staffName) {
      query += " WHERE staff_name = ?";
      params.push(staffName);
    }
    query += " ORDER BY audited_at DESC LIMIT 50";
    const rows = db.prepare(query).all(...params);
    res.json({ success: true, data: rows });
  } catch (e: any) {
    res.status(500).json({ success: false, error: String(e) });
  }
});

router.get("/metrics", auth, (req: any, res) => {
  try {
    const user = req.user || req.session?.user;
    if (!user) return res.status(401).json({ success: false, error: "Authentication required." });
    const role = mapRoleToDb(user.role);
    const roleExists = !!db.prepare("SELECT 1 FROM role_permissions WHERE role = ?").get(role);
    if (!canMonitorSystem(getEffectiveSystemUser(req)) && (!roleExists || getAccountType(user.role) !== "INTERNAL")) {
      return res.status(403).json({ success: false, error: "Performance metrics are available to internal staff only." });
    }
    const rows = canMonitorSystem(getEffectiveSystemUser(req))
      ? db.prepare("SELECT * FROM system_performance_metrics ORDER BY timestamp DESC LIMIT 100").all()
      : db.prepare(`
          SELECT id, metric_type, value, timestamp
          FROM system_performance_metrics
          WHERE metric_type IN ('voip_call_latency', 'call_decline_latency')
          ORDER BY timestamp DESC
          LIMIT 100
        `).all();
    res.json({ success: true, data: rows });
  } catch (e: any) {
    res.status(500).json({ success: false, error: String(e) });
  }
});

router.get("/sync-audit", auth, requireSystemMonitor, async (req, res) => {
  try {
    const localCases = db.prepare("SELECT * FROM cases").all() as any[];
    const casesColRef = collection(firestoreDb, "cases");
    const casesSnapshot = await getDocs(casesColRef);
    const remoteCasesMap = new Map<string, any>();
    casesSnapshot.forEach(doc => {
      remoteCasesMap.set(doc.id, doc.data());
    });
    
    const localErpRecords = db.prepare("SELECT * FROM erp_records").all() as any[];
    const erpColRef = collection(firestoreDb, "erp_records");
    const erpSnapshot = await getDocs(erpColRef);
    const remoteErpMap = new Map<string, any>();
    erpSnapshot.forEach(doc => {
      remoteErpMap.set(doc.id, doc.data());
    });

    const auditItems: any[] = [];
    const processedCaseIds = new Set<string>();
    
    for (const localCase of localCases) {
      const id = String(localCase.id);
      processedCaseIds.add(id);
      const remoteCase = remoteCasesMap.get(id);

      if (!remoteCase) {
        auditItems.push({
          id,
          tableName: "cases",
          title: localCase.name || "Chưa đặt tên",
          type: "Vụ việc",
          status: "local_only",
          localState: localCase,
          remoteState: null,
          lastSyncTime: null,
        });
      } else {
        const isConflict = 
          localCase.name !== remoteCase.name || 
          localCase.client !== remoteCase.client || 
          Number(localCase.fee) !== Number(remoteCase.fee);
        
        auditItems.push({
          id,
          tableName: "cases",
          title: localCase.name || "Chưa đặt tên",
          type: "Vụ việc",
          status: isConflict ? "conflict" : "synced",
          localState: localCase,
          remoteState: remoteCase,
          lastSyncTime: new Date().toISOString(),
        });
      }
    }

    remoteCasesMap.forEach((remoteCase, id) => {
      if (!processedCaseIds.has(id)) {
        auditItems.push({
          id,
          tableName: "cases",
          title: remoteCase.name || "Chưa đặt tên",
          type: "Vụ việc",
          status: "remote_only",
          localState: null,
          remoteState: remoteCase,
          lastSyncTime: null,
        });
      }
    });

    const processedErpIds = new Set<string>();
    for (const localErp of localErpRecords) {
      const id = String(localErp.id);
      processedErpIds.add(id);
      const remoteErp = remoteErpMap.get(id);
      
      let localDataObj: any = null;
      try {
        localDataObj = JSON.parse(localErp.data);
      } catch (e) {}

      if (!remoteErp) {
        auditItems.push({
          id,
          tableName: "erp_records",
          title: localDataObj?.title || `Hồ sơ ${id}`,
          type: "Chi tiết ERP",
          status: "local_only",
          localState: localDataObj,
          remoteState: null,
          lastSyncTime: null,
        });
      } else {
        let remoteDataObj = remoteErp;
        if (typeof remoteErp.data === "string") {
          try {
            remoteDataObj = JSON.parse(remoteErp.data);
          } catch (e) {}
        }
        
        const isConflict = 
          localDataObj?.title !== remoteDataObj?.title ||
          localDataObj?.client !== remoteDataObj?.client ||
          localDataObj?.status !== remoteDataObj?.status ||
          Number(localDataObj?.revenue) !== Number(remoteDataObj?.revenue);

        auditItems.push({
          id,
          tableName: "erp_records",
          title: localDataObj?.title || `Hồ sơ ${id}`,
          type: "Chi tiết ERP",
          status: isConflict ? "conflict" : "synced",
          localState: localDataObj,
          remoteState: remoteDataObj,
          lastSyncTime: new Date().toISOString(),
        });
      }
    }

    remoteErpMap.forEach((remoteErp, id) => {
      if (!processedErpIds.has(id)) {
        let remoteDataObj = remoteErp;
        if (typeof remoteErp.data === "string") {
          try {
            remoteDataObj = JSON.parse(remoteErp.data);
          } catch (e) {}
        }
        auditItems.push({
          id,
          tableName: "erp_records",
          title: remoteDataObj?.title || `Hồ sơ ${id}`,
          type: "Chi tiết ERP",
          status: "remote_only",
          localState: null,
          remoteState: remoteDataObj,
          lastSyncTime: null,
        });
      }
    });

    res.json({ success: true, data: auditItems });
  } catch (error: any) {
    console.error("Error in sync-audit endpoint:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post("/sync-override", auth, requireSystemMonitor, async (req, res) => {
  try {
    const { id, tableName, direction } = req.body;
    
    if (!id || !tableName || !direction) {
      return res.status(400).json({ success: false, error: "Missing required parameters: id, tableName, direction" });
    }
    if ((typeof id !== "string" && typeof id !== "number") ||
        !String(id).trim() || String(id).length > 500 ||
        !["cases", "erp_records"].includes(tableName) ||
        !["push", "pull"].includes(direction)) {
      return res.status(400).json({ success: false, error: "Invalid record ID, table name, or sync direction." });
    }
    const recordId = String(id);

    if (direction === "push") {
      if (tableName === "cases") {
        const localRow = db.prepare("SELECT * FROM cases WHERE id = ?").get(recordId) as any;
        if (!localRow) {
          return res.status(404).json({ success: false, error: "Local record not found" });
        }
        
        const docRef = doc(firestoreDb, "cases", recordId);
        await setDoc(docRef, {
          id: localRow.id,
          name: localRow.name,
          client: localRow.client,
          fee: Number(localRow.fee)
        });
      } else if (tableName === "erp_records") {
        const localRow = db.prepare("SELECT * FROM erp_records WHERE id = ?").get(recordId) as any;
        if (!localRow) {
          return res.status(404).json({ success: false, error: "Local record not found" });
        }

        let localDataObj: Record<string, unknown>;
        try {
          const parsed = JSON.parse(localRow.data);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("ERP record data must be a JSON object.");
          }
          localDataObj = parsed;
        } catch {
          return res.status(409).json({ success: false, error: "Local ERP record data is invalid and cannot be synchronized." });
        }

        const docRef = doc(firestoreDb, "erp_records", recordId);
        await setDoc(docRef, {
          id: recordId,
          ...localDataObj
        });
      } else {
        return res.status(400).json({ success: false, error: "Unsupported table name for manual override" });
      }

      try {
        db.prepare(`INSERT INTO audit_logs VALUES (?,?,?,?)`).run(
          Date.now().toString(),
          "Quản trị viên (Hệ thống)",
          `Đã giải quyết xung đột dữ liệu: Ghi đè cục bộ lên đám mây (Push) cho ${tableName} ID ${recordId}`,
          new Date().toLocaleTimeString('vi-VN')
        );
      } catch (e) {}

      return res.json({ success: true, message: "Successfully pushed local state to Firestore cloud." });

    } else if (direction === "pull") {
      const docRef = doc(firestoreDb, tableName, recordId);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists) {
        return res.status(404).json({ success: false, error: "Remote document not found on Firestore cloud" });
      }

      const remoteData = docSnap.data();

      if (tableName === "cases") {
        db.prepare("INSERT OR REPLACE INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)")
          .run(recordId, remoteData.name || "", remoteData.client || "", Number(remoteData.fee || 0));
        
        const localErp = db.prepare("SELECT * FROM erp_records WHERE id = ?").get(recordId) as any;
        if (localErp) {
          try {
            const dataObj = JSON.parse(localErp.data);
            dataObj.title = remoteData.name || dataObj.title;
            dataObj.client = remoteData.client || dataObj.client;
            dataObj.revenue = Number(remoteData.fee || 0);
            db.prepare("UPDATE erp_records SET data = ? WHERE id = ?").run(JSON.stringify(dataObj), id);
          } catch (e) {}
        }
      } else if (tableName === "erp_records") {
        const cleanedData = { ...remoteData };
        delete cleanedData.id;
        db.prepare("INSERT OR REPLACE INTO erp_records (id, data) VALUES (?, ?)")
          .run(recordId, JSON.stringify(cleanedData));
      } else {
        return res.status(400).json({ success: false, error: "Unsupported table name for manual override" });
      }

      try {
        db.prepare(`INSERT INTO audit_logs VALUES (?,?,?,?)`).run(
          Date.now().toString(),
          "Quản trị viên (Hệ thống)",
          `Đã giải quyết xung đột dữ liệu: Đồng bộ hóa đám mây xuống cục bộ (Pull) cho ${tableName} ID ${recordId}`,
          new Date().toLocaleTimeString('vi-VN')
        );
      } catch (e) {}

      return res.json({ success: true, message: "Successfully pulled remote cloud state to SQLite local database." });

    } else {
      return res.status(400).json({ success: false, error: "Invalid direction. Must be 'push' or 'pull'" });
    }
  } catch (error: any) {
    console.error("Error in sync-override endpoint:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get("/global-search", auth, async (req, res) => {
  try {
    const currentUser = (req as any).user || (req as any).session?.user || null;
    if (!currentUser) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }

    const queryStr = (req.query.q as string || "").trim();
    if (!queryStr) {
      return res.json({ success: true, results: { clients: [], cases: [], documents: [] } });
    }

    const normalizedQuery = queryStr.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const searchLike = `%${queryStr}%`;
    // 1. Fetch ERP Records (Local SQLite)
    const erpRows = db.prepare("SELECT * FROM erp_records").all() as any[];
    const allErpRecords = erpRows.map(row => {
      try {
        return JSON.parse(row.data);
      } catch (e) {
        return null;
      }
    }).filter(Boolean);

    // Group clients dynamically from all ERP records to support multiple dossiers and counts per client
    const clientMap = new Map<string, {
      name: string;
      idCard: string;
      phone: string;
      taxId: string;
      dossiers: any[];
    }>();

    const scopedErpRecords = allErpRecords.filter((record: any) =>
      checkResourceAccess(currentUser, "record", String(record.id || ""))
    );

    scopedErpRecords.forEach(record => {
      const cccd = (record.clientIdCard || record.contractDetails?.customerIdCard || record.contractDetails?.obligorIdCard || "").trim();
      const clientName = (record.client || "").trim();
      const taxId = (record.taxCode || record.taxId || record.contractDetails?.obligorBusinessId || "").trim();
      
      const clientKey = cccd || taxId || clientName;
      if (!clientKey) return;

      if (!clientMap.has(clientKey)) {
        clientMap.set(clientKey, {
          name: clientName,
          idCard: cccd,
          phone: record.clientPhone || "",
          taxId: taxId,
          dossiers: []
        });
      }

      const clientEntry = clientMap.get(clientKey)!;
      if (!clientEntry.dossiers.some(d => d.id === record.id)) {
        clientEntry.dossiers.push({
          id: record.id,
          title: record.title,
          status: record.status,
          category: record.category || record.type,
          revenue: record.revenue || record.feeAmount,
          date: record.date
        });
      }

      if (!clientEntry.idCard && cccd) clientEntry.idCard = cccd;
      if (!clientEntry.taxId && taxId) clientEntry.taxId = taxId;
      if (!clientEntry.phone && record.clientPhone) clientEntry.phone = record.clientPhone;
    });

    // Filter matched clients based on search query (Name, Phone, CCCD, or Tax Code)
    const matchedClients: any[] = [];
    clientMap.forEach((profile) => {
      const nameNorm = profile.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      
      const matchesCccd = profile.idCard.includes(queryStr);
      const matchesTaxId = profile.taxId.includes(queryStr);
      const matchesName = nameNorm.includes(normalizedQuery);
      const matchesPhone = profile.phone.includes(queryStr);

      if (matchesCccd || matchesTaxId || matchesName || matchesPhone) {
        matchedClients.push({
          ...profile,
          totalDossiers: profile.dossiers.length
        });
      }
    });

    // Match Cases (individual case matches)
    const matchedCases: any[] = [];
    scopedErpRecords.forEach(record => {
      const titleNorm = (record.title || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const idNorm = (record.id || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const clientNorm = (record.client || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

      const matchesTitle = titleNorm.includes(normalizedQuery);
      const matchesId = idNorm.includes(normalizedQuery) || (record.id && record.id.toLowerCase() === queryStr.toLowerCase());
      const matchesClient = clientNorm.includes(normalizedQuery);
      const matchesCccd = (record.clientIdCard || "").includes(queryStr);

      if (matchesTitle || matchesId || matchesClient || matchesCccd) {
        matchedCases.push({
          id: record.id,
          title: record.title,
          client: record.client,
          clientIdCard: record.clientIdCard,
          status: record.status,
          category: record.category || record.type,
          revenue: record.revenue || record.feeAmount,
          date: record.date,
          mainAssignee: record.mainAssignee
        });
      }
    });

    // Also query standard cases table for backward compatibility
    try {
      const standardCases = db.prepare(`
        SELECT * FROM cases 
        WHERE id LIKE ? OR name LIKE ? OR client LIKE ?
      `).all(searchLike, searchLike, searchLike) as any[];

      standardCases.forEach(sc => {
        if (!checkResourceAccess(currentUser, "record", String(sc.id))) return;
        if (!matchedCases.some(mc => mc.id === sc.id)) {
          matchedCases.push({
            id: sc.id,
            title: sc.name,
            client: sc.client,
            clientIdCard: "",
            status: "N/A",
            category: "Tổng hợp",
            revenue: sc.fee,
            date: "N/A",
            mainAssignee: "Chưa phân công"
          });
        }
      });
    } catch (err) {
      console.error("Error querying standard cases table:", err);
    }

    // 2. Match Documents (Legal documents, forms, precedents, judgments)
    const matchedDocs: any[] = [];

    // Search legal_documents
    const mappedRole = mapRoleToDb(currentUser.role);
    const privateDocumentPermission = db.prepare("SELECT manageLegalDocs FROM role_permissions WHERE role = ?").get(mappedRole) as any;
    const canViewPrivateDocuments = !!privateDocumentPermission?.manageLegalDocs || ["admin", "director"].includes(mappedRole);
    if (canViewPrivateDocuments) {
      try {
        const legalDocs = db.prepare(`
          SELECT * FROM legal_documents
          WHERE document_number LIKE ? OR title LIKE ? OR content LIKE ?
          LIMIT 20
        `).all(searchLike, searchLike, searchLike) as any[];

        legalDocs.forEach(ld => {
          matchedDocs.push({
            id: ld.id,
            source: "Văn bản Pháp luật",
            title: ld.title,
            code: ld.document_number,
            description: ld.content ? ld.content.substring(0, 160) + "..." : "",
            type: "Văn bản pháp quy",
            date: ld.issue_date
          });
        });
      } catch (error) {
        console.error("Error querying private legal documents:", error);
      }
    }

    // Search legal_forms
    try {
      const legalForms = db.prepare(`
        SELECT * FROM legal_forms 
        WHERE is_approved = 1 AND (title LIKE ? OR category LIKE ? OR content LIKE ?)
        LIMIT 20
      `).all(searchLike, searchLike, searchLike) as any[];

      legalForms.forEach(lf => {
        matchedDocs.push({
          id: lf.id,
          source: "Biểu mẫu pháp lý",
          title: lf.title,
          code: lf.category,
          description: lf.description || (lf.content ? lf.content.substring(0, 160) + "..." : ""),
          type: "Mẫu hợp đồng / đơn từ",
          date: "N/A"
        });
      });
    } catch (e) {}

    // Search judgments
    try {
      const judgments = db.prepare(`
        SELECT * FROM judgments 
        WHERE is_approved = 1 AND (code LIKE ? OR title LIKE ? OR content LIKE ? OR court LIKE ?)
        LIMIT 20
      `).all(searchLike, searchLike, searchLike, searchLike) as any[];

      judgments.forEach(jg => {
        matchedDocs.push({
          id: jg.id,
          source: "Bản án",
          title: jg.title,
          code: jg.code,
          description: jg.summary || (jg.content ? jg.content.substring(0, 160) + "..." : ""),
          type: "Bản án Tòa án",
          date: jg.date
        });
      });
    } catch (e) {}

    // Search precedents (Án lệ)
    try {
      const precedents = db.prepare(`
        SELECT * FROM precedents 
        WHERE is_approved = 1 AND (code LIKE ? OR title LIKE ? OR summary LIKE ? OR law_issue LIKE ?)
        LIMIT 20
      `).all(searchLike, searchLike, searchLike, searchLike) as any[];

      precedents.forEach(pc => {
        matchedDocs.push({
          id: pc.id,
          source: "Án lệ",
          title: pc.title,
          code: pc.code,
          description: pc.summary || (pc.law_issue ? pc.law_issue.substring(0, 160) + "..." : ""),
          type: "Án lệ Hội đồng Thẩm phán",
          date: pc.approved_date
        });
      });
    } catch (e) {}

    // Search uploaded files table
    try {
      const files = db.prepare(`
        SELECT * FROM files 
        WHERE filename LIKE ?
        LIMIT 20
      `).all(searchLike) as any[];

      files.forEach(f => {
        if (!checkResourceAccess(currentUser, "record", String(f.case_id))) return;
        matchedDocs.push({
          id: f.id,
          source: "Tài liệu đính kèm vụ việc",
          title: f.filename,
          code: `Vụ việc ${f.case_id}`,
          description: `Tệp đính kèm vụ việc ID ${f.case_id}`,
          type: "Tệp đính kèm",
          date: "N/A"
        });
      });
    } catch (e) {}

    res.json({
      success: true,
      results: {
        clients: matchedClients,
        cases: matchedCases,
        documents: matchedDocs
      }
    });

  } catch (error: any) {
    console.error("Error in /api/system/global-search:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/* ========================================================================= */
/* PERSISTENT REAL-TIME GMAIL BATCH ACCOUNTS                                 */
/* ========================================================================= */

// Retrieve all accounts
router.get("/gmail-accounts", auth, requireSystemMonitor, (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM gmail_accounts ORDER BY created_at DESC").all() as any[];
    res.json({
      success: true,
      data: rows.map(r => ({
        email: r.email,
        pass: r.pass,
        recovery: r.recovery,
        proxy: r.proxy,
        phone: r.phone,
        status: r.status,
        createdAt: r.created_at
      }))
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create / Supplement a new account (Thêm mới, bổ sung)
router.post("/gmail-accounts", auth, requireSystemMonitor, async (req, res) => {
  try {
    const { email, pass, recovery, proxy, phone, status, createdAt } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, error: "Email is required" });
    }
    const created = createdAt || new Date().toISOString().slice(0, 16).replace("T", " ");
    db.prepare(`
      INSERT OR REPLACE INTO gmail_accounts (email, pass, recovery, proxy, phone, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(email, pass || "", recovery || "", proxy || "", phone || "", status || "Active", created);

    // Sync to Firestore immediately
    try {
      const { syncRowToFirestore } = await import("../../db/firestore-sync");
      await syncRowToFirestore("gmail_accounts", email);
    } catch (syncErr) {
      console.error("Firestore sync error:", syncErr);
    }

    res.json({
      success: true,
      message: "Account created successfully",
      data: { email, pass, recovery, proxy, phone, status, createdAt: created }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update an account (Chỉnh sửa)
router.put("/gmail-accounts/:email", auth, requireSystemMonitor, async (req, res) => {
  try {
    const { email } = req.params;
    const { pass, recovery, proxy, phone, status } = req.body;
    const existing = db.prepare("SELECT * FROM gmail_accounts WHERE email = ?").get(email);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Account not found" });
    }
    db.prepare(`
      UPDATE gmail_accounts
      SET pass = ?, recovery = ?, proxy = ?, phone = ?, status = ?
      WHERE email = ?
    `).run(pass, recovery, proxy, phone, status, email);

    // Sync to Firestore immediately
    try {
      const { syncRowToFirestore } = await import("../../db/firestore-sync");
      await syncRowToFirestore("gmail_accounts", email);
    } catch (syncErr) {
      console.error("Firestore sync error:", syncErr);
    }

    res.json({
      success: true,
      message: "Account updated successfully"
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete an account (Xóa)
router.delete("/gmail-accounts/:email", auth, requireSystemMonitor, async (req, res) => {
  try {
    const { email } = req.params;
    db.prepare("DELETE FROM gmail_accounts WHERE email = ?").run(email);

    // Sync to Firestore immediately
    try {
      const { deleteFromFirestore } = await import("../../db/firestore-sync");
      await deleteFromFirestore("gmail_accounts", email);
    } catch (syncErr) {
      console.error("Firestore delete sync error:", syncErr);
    }

    res.json({
      success: true,
      message: "Account deleted successfully"
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/system/memory - Authenticated real-time diagnostic memory telemetry
router.get("/memory", auth, (req: any, res: any) => {
  try {
    const user = getEffectiveSystemUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized access: login required" });
    }
    if (!canMonitorSystem(user)) {
      return res.status(403).json({ error: "Access Denied: Admin or system monitoring role required" });
    }

    const current = MemoryMonitor.getMetrics();
    
    // Fetch count of historical memory alerts/OOM events
    let oomCount = 0;
    let crashCount = 0;
    let abnormalShutdownCount = 0;
    
    try {
      const events = db.prepare("SELECT * FROM system_performance_metrics WHERE metric_type = 'system_event'").all() as any[];
      events.forEach(e => {
        try {
          const details = JSON.parse(e.details);
          if (details.eventType === "OOM_KILLED") oomCount++;
          else if (details.eventType === "PROCESS_CRASH") crashCount++;
          else if (details.eventType === "ABNORMAL_SHUTDOWN") abnormalShutdownCount++;
        } catch (err) {}
      });
    } catch (err) {}

    const lastState = MemoryMonitor.getSavedStates();

    res.json({
      success: true,
      status: current.status,
      node: {
        rss: current.rss,
        heapUsed: current.heapUsed,
        heapTotal: current.heapTotal,
        external: current.external,
        arrayBuffers: current.arrayBuffers
      },
      container: {
        memoryCurrent: current.memoryCurrent,
        memoryLimit: current.memoryLimit,
        memoryPercent: current.memoryPercent,
        memorySource: current.memoryPercent > 0 ? "CONTAINER" : "SYSTEM_MEMORY"
      },
      system: {
        total: os.totalmem(),
        free: os.freemem()
      },
      process: {
        pid: current.pid,
        uptime: current.uptime,
        leakSuspected: MemoryMonitor.isLeakSuspected(),
        restartLoopDetected: MemoryMonitor.isRestartLoopDetected()
      },
      workload: {
        activeRequests: current.activeRequests,
        activeConnections: current.activeConnections,
        queueSize: current.queueSize,
        aiJobs: current.aiJobs,
        pdfJobs: current.pdfJobs,
        ocrJobs: current.ocrJobs
      },
      stats: {
        oomCount,
        crashCount,
        abnormalShutdownCount
      },
      lastState: lastState.slice(-100), // Get last 100 ring-buffer entries
      possibleCause: MemoryMonitor.isLeakSuspected() ? "MEMORY_LEAK_SUSPECTED" : "NORMAL"
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/system/memory/events - Cursor Paginated history of event notifications
router.get("/memory/events", auth, (req: any, res: any) => {
  try {
    const user = getEffectiveSystemUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!canMonitorSystem(user)) {
      return res.status(403).json({ error: "Access Denied" });
    }

    const limit = parseInt(req.query.limit as string || "10", 10);
    const cursor = req.query.cursor as string; // Pagination cursor (timestamp)

    let query = "SELECT * FROM system_performance_metrics WHERE metric_type = 'system_event'";
    const params: any[] = [];

    if (cursor) {
      query += " AND timestamp < ?";
      params.push(cursor);
    }

    query += " ORDER BY timestamp DESC LIMIT ?";
    params.push(limit + 1);

    const rows = db.prepare(query).all(params) as any[];
    const hasNextPage = rows.length > limit;
    const items = hasNextPage ? rows.slice(0, limit) : rows;

    const formatted = items.map(r => {
      let parsed = {};
      try {
        parsed = JSON.parse(r.details);
      } catch (e) {}
      return {
        id: r.id,
        metricType: r.metric_type,
        value: r.value,
        timestamp: r.timestamp,
        details: parsed
      };
    });

    const nextCursor = hasNextPage && items.length > 0 ? items[items.length - 1].timestamp : null;

    res.json({
      success: true,
      data: formatted,
      nextCursor
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint to reset and clear all simulated / mock data
router.post("/reset-mock-data", auth, requireRoles("admin", "director"), async (req, res) => {
  try {
    if (process.env.NODE_ENV === "production") {
      return res.status(403).json({ success: false, error: "Mock data reset is disabled in production." });
    }
    if (req.body?.confirmation !== "DELETE_SEEDED_MOCK_DATA") {
      return res.status(400).json({ success: false, error: "Explicit seeded-data reset confirmation is required." });
    }

    const tablesToCheck = [
      'erp_records',
      'cases',
      'clients',
      'tasks',
      'invoices',
      'payments',
      'payment_schedules',
      'payment_transactions',
      'payment_events',
      'court_schedule',
      'voip_calls',
      'call_events',
      'system_performance_metrics',
      'quality_assurance_evaluations',
      'qc_records',
      'recycle_bin',
      'system_events',
      'system_notifications',
      'live_messages',
      'record_messages',
      'finance_transactions',
      'company_assets',
      'company_debts',
      'tax_reports',
      'budget_plans',
      'salary_payment_orders',
      'visitor_stats',
      'messages'
    ];
    
    const { clearSeededFirestoreDocuments } = await import("../../db/firestore-sync");
    const seededCloudRows = await clearSeededFirestoreDocuments();
    const seededLocalRows = db.transaction(() => {
      let deleted = 0;
      for (const table of tablesToCheck) {
        const columns = db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
        if (columns.some((column) => column.name === "is_seed")) {
          deleted += db.prepare(`DELETE FROM "${table}" WHERE is_seed = 1`).run().changes;
        } else if (table === "erp_records" && columns.some((column) => column.name === "data")) {
          deleted += db.prepare(`
            DELETE FROM erp_records
            WHERE CASE WHEN json_valid(data) THEN json_extract(data, '$.is_seed') = 1 ELSE 0 END
          `).run().changes;
        }
      }
      return deleted;
    })();

    
    // Broadcast real-time update if socket is mounted
    try {
      const io = req.app.get("socketio");
      if (io) {
        io.emit("users_updated");
        io.emit("erp_record_updated");
        io.emit("erp_record_deleted");
      }
    } catch(se) {}

    res.json({
      success: true,
      message: "Đã xóa các bản ghi dữ liệu mẫu được đánh dấu.",
      deleted: { local: seededLocalRows, cloud: seededCloudRows }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
