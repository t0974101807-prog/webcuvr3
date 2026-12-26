import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import session from "express-session";
import sqliteStoreFactory from "better-sqlite3-session-store";
import path from "path";
import fs from "fs";
import helmet from "helmet";
import hpp from "hpp";
import xss from "xss-clean";
import compression from "compression";
import { createServer as createHttpServer, type Server as HttpServer } from "node:http";
import { createServer as createHttpsServer, type Server as HttpsServer } from "node:https";
import { config } from "./config/env";
import { Server } from "socket.io";
import db from "./db/database";
import { getFirestoreSyncStatus, retryFirestoreSync, startRealTimeSync, stopRealTimeSync, syncFromFirestore } from "./db/firestore-sync";
import { getAiRuntimeStatus } from "./modules/ai/ai.gateway";
import { getHealthInfoStatus } from "./modules/system/healthInfoStatus";
import { mqttTransport } from "./modules/iot/mqttTransport";
import { runMigration } from "./db/migration";
import { RequestTracker } from "./middleware/RequestTracker";
import { activityLogMiddleware } from "./middleware/activityLog.middleware";
import MemoryMonitor from "./services/MemoryMonitor";
import { DatabaseManager } from "./db/DatabaseManager";
import { checkResourceAccess } from "./middleware/auth";
import { isInternalAccount } from "./utils/accountType";
import { canAccountAccessLiveChat, canJoinLiveChatRoom, canViewLiveChatOverview } from "./modules/contact/liveChatCapability";
import { canAccessChatChannel, canJoinChatIdentity } from "./modules/contact/chatSocketAccess";
import { canViewAuditLogs } from "./modules/cases/auditLogAccess";

// Routes
import authRoutes from "./modules/auth/auth.routes";
import { AuthService } from "./modules/auth/auth.service";
import usersRoutes from "./modules/users/users.routes";
import clientsRoutes from "./modules/clients/clients.routes";
import crmRoutes from "./modules/crm/crm.routes";
import casesRoutes from "./modules/cases/cases.routes";
import caseFeedbackRoutes from "./modules/cases/caseFeedback.routes";
import caseAssignmentRoutes from "./modules/cases/caseAssignment.routes";
import documentsRoutes from "./modules/documents/documents.routes";
import cmsRoutes from "./modules/cms/cms.routes";
import payrollRoutes from "./modules/payroll/payroll.routes";
import contactRoutes from "./modules/contact/contact.routes";
import aiRoutes from "./modules/ai/ai.routes";
import hermesRoutes from "./modules/ai/hermes.routes";
import frameworkAgentsRoutes from "./modules/ai/framework-agents.routes";
import { startHermesReportScheduler } from "./modules/ai/hermes.scheduler";
import permissionsRoutes from "./modules/permissions/permissions.routes";
import legalDocumentsRoutes from "./modules/legal_documents/legal_documents.routes";
import systemRoutes from "./modules/system/system.routes";
import financeRoutes from "./modules/finance/finance.routes";
import callsRoutes from "./modules/calls/calls.routes";
import paymentRoutes from "./modules/payment/payment.routes";
import hrmRoutes from "./modules/hrm/hrm.routes";
import iotRoutes from "./modules/iot/iot.routes";
import trashRoutes from "./modules/trash/trash.routes";
import { cleanupExpiredPersonTracks } from "./modules/iot/personTracking.routes";
import gatewayRoutes from "./modules/api_gateway/gateway.routes";
import telephonyRoutes from "./controllers/telephony.controller";
import meetingRoutes from "./modules/VideoMeeting/meeting.routes";
import { startMeetingAppointmentScheduler } from "./modules/VideoMeeting/meetingAppointmentScheduler";
import documentRegistryRoutes from "./modules/document_registry/documentRegistry.routes";
import reportsRoutes from "./modules/reports/report.routes";
import licensingRoutes from "./modules/licensing/licensing.routes";
import { hasActiveLicenseToken, requireDesktopLicense } from "./modules/licensing/licensing.service";
import { setPaymentSocketServer } from "./modules/payment/payment.socket";
import { TrashService } from "./services/trash.service";
import { domainRecordEvents } from "./domain/events/domainRecordEvents";
import { verifyDatabaseReadiness } from "./utils/databaseReadiness";
import { startEventReminderScheduler } from "./services/EventReminderScheduler";
import { isPublicUploadPath, NAS_STORAGE_PATH } from "./utils/file";
import { isAllowedCorsOrigin } from "./config/cors";
import { getLocalOriginRedirect } from "./config/localOrigin";
import { getServerPorts } from "./config/serverPorts";
import { attachSharedServerListener } from "./server/sharedHttpListener";

const app = express();
let initializationState: "initializing" | "ready" | "degraded" | "failed" = "initializing";
let firestoreSyncIssue: string | null = null;
let migrationIssue: string | null = null;
let initializationFailure: string | null = null;
app.set('trust proxy', 1);
const allowLocalhostCorsAliases = config.NODE_ENV !== "production";
const credentialedCors = {
  origin(origin: string | undefined, callback: (error: Error | null, allowed?: boolean) => void) {
    callback(null, isAllowedCorsOrigin(origin, config.CORS_ORIGINS, allowLocalhostCorsAliases));
  },
  credentials: true
};
const httpsKeyPath = process.env.HTTPS_KEY_PATH?.trim();
const httpsCertPath = process.env.HTTPS_CERT_PATH?.trim();
if (Boolean(httpsKeyPath) !== Boolean(httpsCertPath)) {
  throw new Error("HTTPS_KEY_PATH and HTTPS_CERT_PATH must be configured together.");
}
const httpsOptions = httpsKeyPath && httpsCertPath
  ? { key: fs.readFileSync(httpsKeyPath), cert: fs.readFileSync(httpsCertPath) }
  : undefined;
const createApplicationServer = () => httpsOptions
  ? createHttpsServer(httpsOptions, app)
  : createHttpServer(app);
const httpServer = createApplicationServer();
const io = new Server(httpServer, {
  cors: credentialedCors,
  maxHttpBufferSize: 1e6
});
const listenPorts = getServerPorts(config.PORT, process.env.DEV_PORTS, config.NODE_ENV !== "production");
const httpServers = new Map<number, HttpServer | HttpsServer>([[config.PORT, httpServer]]);
const socketEngines = new Set([io.engine]);
io.use((socket, next) => {
  const origin = socket.handshake.headers.origin;
  if (!isAllowedCorsOrigin(origin, config.CORS_ORIGINS, allowLocalhostCorsAliases)) {
    return next(new Error("Socket origin is not allowed"));
  }

  if (
    socket.handshake.auth?.appPlatform === "tauri"
    && !hasActiveLicenseToken(
      socket.handshake.auth?.licenseToken,
      Date.now(),
      socket.handshake.auth?.installationId,
    )
  ) {
    return next(new Error("APP_LICENSE_REQUIRED"));
  }

  const socketRequest = socket.request as any;
  const userId = Number(socketRequest.session?.user?.id);
  if (
    socketRequest.session?.user
    && (!socketRequest.sessionID || !AuthService.isLoginSessionActive(userId, socketRequest.sessionID))
  ) {
    return next(new Error("Socket login session is no longer active"));
  }
  socket.data.authenticated = Boolean(socketRequest.session?.user);
  return next();
});
app.set("io", io);
setPaymentSocketServer(io);
TrashService.setSocketServer(io);
startEventReminderScheduler(io);
startHermesReportScheduler();
startMeetingAppointmentScheduler(io);

const firestoreCmsTables = new Set([
  "services",
  "legal_services",
  "team",
  "recruitment",
  "recruitment_benefits",
  "recruitment_process",
  "news",
  "legal_forms",
  "judgments",
  "precedents",
  "testimonials",
  "offices",
  "legal_documents"
]);
const firestoreFinanceTables = new Set([
  "finance_transactions",
  "company_assets",
  "company_debts",
  "tax_reports",
  "budget_plans",
  "salary_payment_orders",
  "payments",
  "payment_schedules",
  "payment_transactions",
  "payment_events",
  "receipts",
  "payrolls",
  "monthly_payrolls",
  "hr_payrolls"
]);

const notifyFirestoreChange = (tableName: string, action: "upsert" | "delete") => {
  io.emit("firestore_data_updated", {
    table: tableName,
    action,
    timestamp: new Date().toISOString()
  });
  if (firestoreCmsTables.has(tableName)) {
    io.emit("cms_updated", { type: tableName, method: "SYNC" });
    if (tableName === "offices") io.emit("offices_updated");
  }
  if (tableName === "users" || tableName === "clients") {
    io.emit("users_updated");
    if (tableName === "clients") io.emit("clients_updated");
  }
  if (tableName === "contact_settings" || tableName === "settings") {
    io.emit("settings_updated");
  }
  if (tableName === "legal_documents") io.emit("legal_docs_updated");
  if (tableName === "system_events" || tableName === "court_schedule") {
    io.emit("events_updated", { action: "sync" });
  }
  if (tableName === "system_notifications") {
    io.emit("notifications_updated", { action: "sync" });
  }
  if (tableName === "recycle_bin") {
    io.emit("recycle_bin_updated", { action: "sync" });
  }
  if (firestoreFinanceTables.has(tableName)) {
    io.emit("finance_updated");
    if (tableName === "payrolls" || tableName === "monthly_payrolls" || tableName === "hr_payrolls") {
      io.emit("payroll_updated");
    }
  }
  if (tableName === "voip_calls") io.emit("call_log_updated");
  if (tableName.startsWith("hr_")) {
    io.emit("hrm_updated", { path: tableName, timestamp: new Date().toISOString() });
  }
};

domainRecordEvents.on("changed", (change) => {
  if (change.action === "upsert") {
    io.to("authenticated_users").emit("erp_record_updated");
  } else {
    io.to("authenticated_users").emit("erp_record_deleted");
  }
});

const PORT = config.PORT;
const localCanonicalOrigin = process.env.LOCAL_CANONICAL_ORIGIN;
if (config.NODE_ENV !== "production" && localCanonicalOrigin === `${httpsOptions ? "https" : "http"}://localhost:${PORT}`) {
  app.use((req, res, next) => {
    const redirect = getLocalOriginRedirect(req.get("host"), req.originalUrl, listenPorts, httpsOptions ? "https" : "http");
    if (redirect) return res.redirect(308, redirect);
    return next();
  });
}

/* SYSTEM & SECURITY LOGS */
export const systemLogs: { timestamp: string; ip: string; url: string; reason: string; action: string; resolution: string }[] = [];
const addSecurityLog = (ip: string, url: string, reason: string, resolution: string) => {
  systemLogs.unshift({
    timestamp: new Date().toISOString(),
    ip,
    url,
    reason,
    action: "Blocked",
    resolution
  });
  if (systemLogs.length > 50) systemLogs.pop();
};

/* SECURITY */
/* APPLICATION FIREWALL (WAF) */
const firewallMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  // Chỉ áp dụng tường lửa cho các API endpoint để tránh chặn các asset của Vite/Frontend hoặc HMR
  if (!req.originalUrl.startsWith("/api/")) {
    return next();
  }

  const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const url = req.originalUrl.toLowerCase();
  
  // 1. Chặn các mẫu tấn công phổ biến (Path Traversal, LFI, SQLi, NOSQLi, XSS)
  const suspiciousPatterns = [
    '<script>', '%3cscript%3e', 'javascript:', 'vbscript:',
    '../', '..%2f', 'etc/passwd', 'cmd.exe', '/bin/sh', '/bin/bash',
    'union select', 'drop table', 'information_schema', 'waitfor delay',
    '-- ', '1=1', 'or 1=1'
  ];
  
  for (const pattern of suspiciousPatterns) {
    if (url.includes(pattern) && !url.includes('/api/ai/')) {
      console.warn(`[FIREWALL] Blocked malicious request pattern from ${clientIp}: ${req.originalUrl}`);
      addSecurityLog(clientIp as string, req.originalUrl, `Phát hiện payload độc hại: ${pattern} (SQLi/XSS/LFI)`, "Hệ thống WAF đã tự động chặn request. Cần theo dõi IP này nếu tiếp tục tần suất cao thì block IP trên firewall server.");
      return res.status(403).json({ success: false, error: "Access Denied by WAF: Malicious payload detected" });
    }
  }

  // 2. Chặn các User-Agent độc hại (Scanners, Botnets)
  const userAgent = req.headers['user-agent']?.toLowerCase() || '';
  const badBots = ['sqlmap', 'nikto', 'dirbuster', 'masscan', 'zmap', 'acunetix', 'nmap'];
  for (const bot of badBots) {
    if (userAgent.includes(bot)) {
      console.warn(`[FIREWALL] Blocked scanner bot from ${clientIp}: ${userAgent}`);
      addSecurityLog(clientIp as string, req.originalUrl, `Phát hiện bot rà quét: ${bot}`, "Hệ thống WAF đã chặn truy cập từ User-Agent độc hại. Đảm bảo server không mở port thừa nào ngoài port 3000.");
      return res.status(403).json({ success: false, error: "Access Denied by WAF: Scanner detected" });
    }
  }

  next();
};
app.use(firewallMiddleware);
app.use(RequestTracker);
app.use(compression());


app.use(helmet({ 
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: false,
  frameguard: false 
}));
app.use((req, res, next) => {
  if (req.query) {
    const q = req.query;
    Object.defineProperty(req, 'query', {
      value: q,
      writable: true,
      configurable: true,
      enumerable: true
    });
  }
  next();
});
app.use(hpp());
app.use(xss());
app.use(cors(credentialedCors));
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (!isAllowedCorsOrigin(origin, config.CORS_ORIGINS, allowLocalhostCorsAliases)) {
    return res.status(403).json({ success: false, error: "Origin is not allowed" });
  }
  next();
});
app.use("/api/meetings/cases", express.json({ limit: "1100kb" }));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// General API Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number.parseInt(process.env.API_RATE_LIMIT_MAX || "5000", 10),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: any, res: any) => {
    res.status(429).json({ error: "Quá nhiều yêu cầu gửi tới hệ thống. Vui lòng thử lại sau 15 phút." });
  }
});

// Dedicated Strict Rate Limiter for Payment & Webhook endpoints
const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Maximum 100 payment requests per IP in 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: any, res: any) => {
    res.status(429).json({ error: "Quá nhiều thao tác thanh toán. Vui lòng thử lại sau 15 phút." });
  }
});

const aiRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number.parseInt(process.env.AI_RATE_LIMIT_MAX || "60", 10),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: any, res: any) => {
    res.status(429).json({ error: "Quá nhiều yêu cầu AI. Vui lòng thử lại sau." });
  }
});

app.use("/api/payment", paymentLimiter);
app.use("/api", apiLimiter);
app.use("/api/ai/ask", aiRequestLimiter);
app.use("/api/ai/hermes/ask", aiRequestLimiter);
app.use("/api/ai/framework-agents/ask", aiRequestLimiter);
app.use("/public-ai/ask", aiRequestLimiter);
app.use("/api/cms/query-land-document", aiRequestLimiter);

/* SESSION */
const SqliteStore = sqliteStoreFactory(session);
const isProduction = config.NODE_ENV === "production";
const sessionMiddleware = session({
  store: new SqliteStore({
    client: db, 
    expired: {
      clear: true,
      intervalMs: 900000 
    }
  }),
  secret: config.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { 
    httpOnly: true, 
    maxAge: 86400000,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction || Boolean(httpsOptions)
  }
});
app.use("/api", sessionMiddleware);
io.engine.use(sessionMiddleware);

/* HEALTH ENDPOINTS & PROBES (Production Tiered Health) */
app.get("/healthz", (req, res) => res.status(200).send("OK"));
app.get("/health", (req, res) => {
  res.status(200).json({ 
    status: "ok",
    version: process.env.APP_VERSION || "unknown",
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});
app.get("/health/live", (req, res) => {
  // Liveness probe: checks process execution
  res.status(200).json({ status: "alive", uptime: process.uptime() });
});
app.get("/health/ready", (req, res) => {
  // Readiness probe: checks core database availability
  try {
    verifyDatabaseReadiness(db);
    return res.status(200).json({
      status: initializationState,
      database: "connected",
      firestore: getFirestoreSyncStatus(),
      mqtt: mqttTransport.getStatus(),
      memory: process.memoryUsage().heapUsed
    });
  } catch (error) {
    console.error("[Health] Readiness check failed:", error);
    return res.status(503).json({ status: "degraded", error: "Database not ready" });
  }
});
app.get("/health/info", (req, res) => {
  const aiRuntime = getAiRuntimeStatus();
  res.status(200).json({
    version: process.env.APP_VERSION || "unknown",
    gitSha: process.env.GIT_SHA || "unknown",
    nodeVersion: process.version,
    environment: config.NODE_ENV,
    ...getHealthInfoStatus(() => db.prepare("SELECT 1 AS ready").get(), aiRuntime.state)
  });
});

app.use("/api", (req, res, next) => {
  if (initializationState !== "ready" && initializationState !== "degraded") {
    res.setHeader("Retry-After", "3");
    return res.status(503).json({
      success: false,
      error: initializationFailure || "Service is completing initial data synchronization."
    });
  }
  next();
});

app.use("/api", requireDesktopLicense);
app.use("/api", activityLogMiddleware);

app.get("/api/test", (req, res) => res.json({ test: "ok" }));

app.post("/api/logs", (req, res) => {
  const { type, message } = req.body || {};
  if (["unhandled_error", "unhandled_rejection", "react_lifecycle_error"].includes(type) && typeof message === "string") {
    console.error(`[Client Error - ${type}]:`, message.slice(0, 2000));
  }
  res.status(200).json({ status: "ok" });
});

/* ROUTES */
app.use("/api/licensing", licensingRoutes);
app.use("/api/ai/hermes", hermesRoutes);
app.use("/api/ai/framework-agents", frameworkAgentsRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/auth", authRoutes);
app.use("/api", authRoutes);
app.use("/api", usersRoutes);
app.use("/api", clientsRoutes);
app.use("/api", crmRoutes);
app.use("/api", caseFeedbackRoutes);
app.use("/api", casesRoutes);
app.use("/api/case-assignments", caseAssignmentRoutes);
app.use("/api", documentsRoutes);
app.use("/api", cmsRoutes);
app.use("/api/cms", cmsRoutes);
app.use("/api", payrollRoutes);
app.use("/api/payroll", payrollRoutes);
app.use("/api", contactRoutes);
app.use("/public-ai", aiRoutes);
app.use("/api", permissionsRoutes);
app.use("/api/legal_documents", legalDocumentsRoutes);
app.use("/api/system", systemRoutes);
app.use("/api/trash", trashRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api/calls", callsRoutes);
app.use("/api/payment", paymentRoutes);
app.use("/api/financial", paymentRoutes);
app.use("/api/hr", hrmRoutes);
app.use("/api/iot", iotRoutes);
app.use("/api/telephony", telephonyRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/document-registry", documentRegistryRoutes);
app.use("/api/reports", reportsRoutes);

// Legal OS API Gateway Routes
app.use(gatewayRoutes);

// Catch-all for missing API routes
app.use("/api", (req: any, res: any) => {
  res.status(404).json({ error: "API route not found" });
});

// Global Error Handler to always return JSON (no HTML stack traces)
app.use((err: any, req: any, res: any, next: any) => {
  console.error("Server Error:", err);
  res.status(err.status || 500).json({ 
    success: false, 
    error: err.message || "Internal Server Error"
  });
});

/* STATIC UPLOADS - Must be served before Vite catch-all */
const uploadPath = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadPath)) {
  try { fs.mkdirSync(uploadPath, { recursive: true }); } catch (e) {}
}
app.use("/uploads/private", (_req, res) => res.status(404).end());
app.use("/uploads", (req, res, next) => {
  try {
    if (!isPublicUploadPath(uploadPath, NAS_STORAGE_PATH, req.path)) {
      return res.status(404).end();
    }
    return next();
  } catch (error) {
    console.error("[Uploads] Failed to verify public file path:", error);
    return res.status(500).end();
  }
});
app.use("/uploads", express.static(uploadPath, {
  setHeaders: (res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'unsafe-inline'");
  }
}));

/* WEBSOCKET LOGIC */
io.on("connection", (socket) => {
  const getSocketUser = () => (socket.request as any).session?.user || null;
  const connectedUser = getSocketUser();
  const connectedSessionId = (socket.request as any).sessionID;
  if (socket.data.authenticated) socket.join("authenticated_users");
  if (socket.data.authenticated && connectedUser?.id) {
    try {
      const currentUser = db.prepare("SELECT role, account_type FROM users WHERE id = ?").get(Number(connectedUser.id)) as
        | { role?: string; account_type?: string }
        | undefined;
      if (canViewAuditLogs(currentUser)) socket.join("audit_viewers");
    } catch (error) {
      console.error("[Socket] Failed to authorize audit log room:", error);
    }
  }
  const sessionGuard = connectedUser?.id
    ? setInterval(() => {
        if (!AuthService.isLoginSessionActive(Number(connectedUser.id), connectedSessionId)) {
          socket.disconnect(true);
        }
      }, 5000)
    : undefined;
  if (connectedUser?.id) socket.join(`chat_user_${connectedUser.id}`);
  const canJoinVisitorRoom = (visitorId: string) =>
    canJoinLiveChatRoom(getSocketUser(), visitorId, socket.handshake.auth?.liveChatToken);
  const requireSocketUser = () => {
    const user = getSocketUser();
    if (!user) {
      socket.emit("socket_authorization_error", { message: "Yêu cầu đăng nhập để thực hiện thao tác này." });
      return null;
    }
    return user;
  };
  const requireInternalSocketUser = () => {
    const user = requireSocketUser();
    if (user && !isInternalAccount(user)) {
      socket.emit("socket_authorization_error", { message: "Thao tác này chỉ dành cho nhân sự nội bộ." });
      return null;
    }
    return user;
  };
  const getAccessibleChatChannel = (user: any, channelId: unknown) => {
    const id = Number(channelId);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    const channel = db.prepare("SELECT id, is_private, created_by, is_deleted, case_id FROM chat_channels WHERE id = ?").get(id) as any;
    if (!channel) return null;
    const membership = db.prepare("SELECT 1 AS member FROM chat_channel_members WHERE channel_id = ? AND user_id = ?")
      .get(id, user.id);
    return canAccessChatChannel(user, channel, Boolean(membership), (account, caseId) =>
      checkResourceAccess(account, "record", caseId)) ? channel : null;
  };

  // Visitor rooms require an account-owner check or a signed anonymous-chat capability.
  socket.on("join_visitor", (visitorId: string) => {
    const normalizedVisitorId = typeof visitorId === "string" ? visitorId.trim() : "";
    if (normalizedVisitorId.length < 3 || normalizedVisitorId.length > 160 || !canJoinVisitorRoom(normalizedVisitorId)) {
      socket.emit("socket_authorization_error", { message: "Không có quyền tham gia cuộc trò chuyện này." });
      return;
    }
    socket.join(`visitor_${normalizedVisitorId}`);
  });

  // Admin joins the admin room to listen for all incoming chats
  socket.on("join_admin", () => {
    const user = requireInternalSocketUser();
    if (!user) return;
    if (!canViewLiveChatOverview(user)) {
      socket.emit("socket_authorization_error", { message: "Bạn không có quyền xem danh sách cuộc trò chuyện." });
      return;
    }
    socket.join("admins");
  });

  // Handle messages
  let messageWindowStart = Date.now();
  let messageCount = 0;
  socket.on("send_message", (data: { 
    visitorId: string; 
    senderType: 'visitor' | 'admin'; 
    content: string; 
    fileUrl?: string; 
    fileName?: string 
  }) => {
    const now = Date.now();
    if (now - messageWindowStart >= 60_000) {
      messageWindowStart = now;
      messageCount = 0;
    }
    if (++messageCount > 30) {
      socket.emit("socket_rate_limit", { message: "Bạn gửi tin quá nhanh. Vui lòng thử lại sau một phút." });
      return;
    }

    const visitorId = typeof data?.visitorId === "string" ? data.visitorId.trim() : "";
    const content = typeof data?.content === "string" ? data.content.trim() : "";
    if (visitorId.length < 3 || visitorId.length > 160 || content.length > 10000) return;
    if (data.senderType !== "visitor" && data.senderType !== "admin") return;
      if (data.fileUrl && !String(data.fileUrl).startsWith("/api/secure-files/private-")) return;
    if (data.senderType === "visitor" && !canJoinVisitorRoom(visitorId)) {
      socket.emit("socket_authorization_error", { message: "Không có quyền gửi tin trong cuộc trò chuyện này." });
      return;
    }
    if (data.senderType === "admin") {
      const user = requireInternalSocketUser();
      if (!user) return;
      if (!canAccountAccessLiveChat(user, visitorId)) {
        socket.emit("socket_authorization_error", { message: "Bạn không có quyền gửi tin trong cuộc trò chuyện này." });
        return;
      }
    }

    // 1. Save to DB
    const created_at = new Date().toISOString();
    try {
      db.prepare('INSERT INTO live_messages (visitor_id, sender_type, content, file_url, file_name, created_at, is_read) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(visitorId, data.senderType, content, data.fileUrl || null, String(data.fileName || "").slice(0, 255) || null, created_at, data.senderType === 'admin' ? 1 : 0);
      
      const newMsg = { ...data, visitorId, content, created_at };

      // 2. Broadcast
      if (data.senderType === 'visitor') {
        io.to("admins").emit("receive_message", newMsg);
        io.to(`visitor_${visitorId}`).emit("receive_message", newMsg);
      } else if (data.senderType === 'admin') {
        io.to(`visitor_${visitorId}`).emit("receive_message", newMsg);
        io.to("admins").emit("receive_message", newMsg);
      }
    } catch (e) {
      console.error("Socket insert err", e);
    }
  });

  socket.on("mark_read", (visitorId: string) => {
    const user = requireInternalSocketUser();
    if (!user) return;
    if (!canAccountAccessLiveChat(user, visitorId)) {
      socket.emit("socket_authorization_error", { message: "Bạn không có quyền cập nhật cuộc trò chuyện này." });
      return;
    }
    try {
      db.prepare("UPDATE live_messages SET is_read = 1 WHERE visitor_id = ? AND sender_type = 'visitor'").run(visitorId);
      io.to("admins").emit("messages_read", { visitorId });
    } catch(e) {}
  });

  socket.on("join_erp", () => {
    if (!requireInternalSocketUser()) return;
    socket.join("erp_users");
  });

  socket.on("join_record", (recordId: string) => {
    const user = requireInternalSocketUser();
    if (!user || !checkResourceAccess(user, "record", String(recordId))) return;
    socket.join(`record_${recordId}`);
  });

  socket.on("send_internal_message", (data: {
    recordId: string;
    senderName: string;
    senderRole: string;
    content: string;
    fileUrl?: string;
    fileName?: string;
  }) => {
    const user = requireInternalSocketUser();
    if (!user || !checkResourceAccess(user, "record", String(data.recordId))) return;

    const senderName = user.name || user.username || "Unknown";
    const senderRole = user.role || "staff";
    const created_at = new Date().toISOString();
    try {
      const info = db.prepare('INSERT INTO record_messages (record_id, sender_name, sender_role, content, file_url, file_name, created_at, is_read) VALUES (?, ?, ?, ?, ?, ?, ?, 0)')
        .run(data.recordId, senderName, senderRole, data.content, data.fileUrl || null, data.fileName || null, created_at);
      
      const newMsg = {
        id: info.lastInsertRowid,
        record_id: data.recordId,
        sender_name: senderName,
        sender_role: senderRole,
        content: data.content,
        file_url: data.fileUrl,
        file_name: data.fileName,
        created_at,
        is_read: 0
      };

      io.to(`record_${data.recordId}`).emit("receive_internal_message", newMsg);
      io.to("erp_users").emit("internal_message_notification");
    } catch(e) {
      console.error(e);
    }
  });

  socket.on("mark_internal_messages_read", (data: { recordId: string }) => {
    const user = requireInternalSocketUser();
    if (!user || !checkResourceAccess(user, "record", String(data.recordId))) return;
    try {
      db.prepare("UPDATE record_messages SET is_read = 1 WHERE record_id = ?").run(data.recordId);
      io.to("erp_users").emit("internal_messages_read", { recordId: data.recordId });
    } catch (e) {
      console.error(e);
    }
  });

  // --- KÊNH CHAT COLLABORATIVE SOCKETS ---
  socket.on("join_chat_channel", (channelId: unknown) => {
    const user = requireSocketUser();
    if (!user) return;
    const channel = getAccessibleChatChannel(user, channelId);
    if (!channel) {
      socket.emit("socket_authorization_error", { message: "Bạn không có quyền tham gia kênh trò chuyện này." });
      return;
    }
    socket.join(`chat_channel_${channel.id}`);
  });

  socket.on("join_chat_user", (requestedUserId?: unknown) => {
    const user = requireSocketUser();
    if (!user) return;
    if (!canJoinChatIdentity(user, requestedUserId)) {
      socket.emit("socket_authorization_error", { message: "Không có quyền tham gia hộp thư người dùng này." });
      return;
    }
    socket.join(`chat_user_${user.id}`);
  });

  socket.on("send_chat_message", (data: {
    channelId?: any;
    receiverId?: any;
    content: string;
    fileUrl?: string | null;
    fileName?: string | null;
    replyToId?: any;
  }) => {
    const user = requireSocketUser();
    if (!user) return;
    const content = typeof data?.content === "string" ? data.content.trim() : "";
    const channelId = data?.channelId ? Number(data.channelId) : null;
    const receiverId = data?.receiverId ? Number(data.receiverId) : null;
    if (!content || content.length > 10000 || (channelId !== null) === (receiverId !== null)) return;

    if (channelId !== null && !getAccessibleChatChannel(user, channelId)) {
      socket.emit("socket_authorization_error", { message: "Bạn không có quyền gửi tin trong kênh này." });
      return;
    }
    if (receiverId !== null && (!Number.isSafeInteger(receiverId) || receiverId <= 0 || receiverId === Number(user.id) ||
      !db.prepare("SELECT 1 FROM users WHERE id = ?").get(receiverId))) return;

    const replyToId = data?.replyToId ? Number(data.replyToId) : null;
    let replyMsg: any = null;
    if (replyToId !== null) {
      if (!Number.isSafeInteger(replyToId) || replyToId <= 0) return;
      replyMsg = channelId !== null
        ? db.prepare("SELECT cm.content, u.name AS sender_name FROM chat_messages cm JOIN users u ON cm.sender_id = u.id WHERE cm.id = ? AND cm.channel_id = ?").get(replyToId, channelId)
        : db.prepare("SELECT cm.content, u.name AS sender_name FROM chat_messages cm JOIN users u ON cm.sender_id = u.id WHERE cm.id = ? AND cm.channel_id IS NULL AND ((cm.sender_id = ? AND cm.receiver_id = ?) OR (cm.sender_id = ? AND cm.receiver_id = ?))")
          .get(replyToId, user.id, receiverId, receiverId, user.id);
      if (!replyMsg) return;
    }

    const created_at = new Date().toISOString();
    try {
      const info = db.prepare(`
        INSERT INTO chat_messages (channel_id, sender_id, receiver_id, content, file_url, file_name, created_at, is_read, reply_to_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).run(
        channelId,
        user.id,
        receiverId,
        content,
        data.fileUrl || null,
        data.fileName || null,
        created_at,
        replyToId
      );

      const msgId = info.lastInsertRowid;
      const sender = db.prepare('SELECT name, role, avatar, username FROM users WHERE id = ?').get(user.id) as any;

      const newMsg = {
        id: msgId,
        channel_id: channelId,
        sender_id: user.id,
        receiver_id: receiverId,
        content,
        file_url: data.fileUrl || null,
        file_name: data.fileName || null,
        reply_to_id: replyToId,
        reply_content: replyMsg?.content || null,
        reply_sender_name: replyMsg?.sender_name || null,
        created_at,
        is_read: 0,
        reactions: [],
        is_pinned: 0,
        sender_name: sender?.name || sender?.username || "Unknown",
        sender_role: sender?.role || "staff",
        sender_avatar: sender?.avatar || null
      };

      if (channelId !== null) {
        io.to(`chat_channel_${channelId}`).emit("receive_chat_message", newMsg);
      } else if (receiverId !== null) {
        io.to(`chat_user_${receiverId}`).emit("receive_chat_message", newMsg);
        io.to(`chat_user_${user.id}`).emit("receive_chat_message", newMsg);
      }
    } catch (e) {
      console.error("Error sending collaborative chat message:", e);
    }
  });

  socket.on("disconnect", () => {
    if (sessionGuard) clearInterval(sessionGuard);
  });
});

/* CATCH MISSING API ROUTES */
app.all("/api/*all", (req, res) => {
  res.status(404).json({ error: "API route not found" });
});

/* VITE MIDDLEWARE */
async function startServer() {
  if (config.NODE_ENV !== "production") {
    try {
      const { createServer: createViteServer } = await import("vite");
      const previousIntegratedViteMode = process.env.LEGALOS_VITE_MIDDLEWARE;
      process.env.LEGALOS_VITE_MIDDLEWARE = "true";
      const vite = await (async () => {
        try {
          return await createViteServer({
            server: {
              middlewareMode: true,
              // Reuse the application's HTTP server for HMR and direct alias-port clients to it.
              hmr: { server: httpServer, clientPort: PORT }
            },
            appType: "spa",
          });
        } finally {
          if (previousIntegratedViteMode === undefined) {
            delete process.env.LEGALOS_VITE_MIDDLEWARE;
          } else {
            process.env.LEGALOS_VITE_MIDDLEWARE = previousIntegratedViteMode;
          }
        }
      })();
      app.use(vite.middlewares);

      const fs = await import("fs");
      app.get("*all", async (req, res, next) => {
        if (req.originalUrl.startsWith("/api") || req.originalUrl.startsWith("/public-ai") || req.originalUrl.startsWith("/uploads") || req.originalUrl.startsWith("/__aistudio_internal_control_plane")) {
          return next();
        }
        try {
          const url = req.originalUrl;
          let template = fs.readFileSync(
            path.resolve(process.cwd(), "index.html"),
            "utf-8"
          );
          template = await vite.transformIndexHtml(url, template);
          res.status(200).set({ "Content-Type": "text/html" }).end(template);
        } catch (e) {
          vite.ssrFixStacktrace(e as Error);
          next(e);
        }
      });
    } catch (e) {
      console.warn("Vite not found or failed to load. Falling back to static serving.");
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.get('*all', (req: any, res: any) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req: any, res: any) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  for (const port of listenPorts) {
    if (port === PORT) continue;
    const { server, engine } = attachSharedServerListener(app, io, sessionMiddleware, httpsOptions);
    httpServers.set(port, server);
    socketEngines.add(engine);
  }

  for (const [port, server] of httpServers) {
    server.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        console.error(`Port ${port} is already in use; unable to start all configured application ports.`);
      } else {
        console.error(`HTTP listener failed on port ${port}:`, error);
      }
      process.exit(1);
    });
  }

  const backgroundIntervals: NodeJS.Timeout[] = [];
  let shutdownStarted = false;

  // Handle Graceful Shutdown signals
  const gracefulShutdown = (signal: string) => {
    if (shutdownStarted) return;
    shutdownStarted = true;
    console.log(`[Shutdown Service] Received ${signal}. Starting graceful termination...`);
    
    // 1. Write the graceful shutdown marker
    try {
      MemoryMonitor.writeShutdownMarker(true);
    } catch (err) {
      console.error("Failed to write shutdown marker:", err);
    }

    // 2. Stop monitoring tick
    MemoryMonitor.stop();
    backgroundIntervals.forEach(clearInterval);
    stopRealTimeSync();
    const mqttShutdown = mqttTransport.stop().catch((error) => {
      console.error("[Shutdown Service] Failed to stop MQTT transport:", error);
    });

    // 3. Stop accepting requests and close sockets before the database handles.
    const forceExitTimer = setTimeout(() => {
      console.warn("[Shutdown Service] Force exiting after timeout.");
      process.exit(1);
    }, 5000);

    io.close((socketCloseError) => {
      if (socketCloseError) {
        console.error("[Shutdown Service] Failed to close the active Socket.IO listener:", socketCloseError);
      }
      const activeEngine = io.engine;
      const activeHttpServer = io.httpServer;
      const closeOtherListeners = async () => {
        for (const engine of socketEngines) {
          if (engine !== activeEngine) engine.close();
        }
        await Promise.all([...httpServers.values()]
          .filter((server) => server !== activeHttpServer && server.listening)
          .map((server) => new Promise<void>((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
          })));
      };

      void Promise.all([mqttShutdown, closeOtherListeners()]).then(() => {
        clearTimeout(forceExitTimer);
        try {
          db.close();
        } catch (err) {
          console.error("Failed to close primary database:", err);
        }
        DatabaseManager.closeAll();
        console.log("[Shutdown Service] HTTP server, sockets, MQTT transport, and databases closed successfully. Exiting process.");
        process.exit(0);
      }).catch((error) => {
        clearTimeout(forceExitTimer);
        console.error("[Shutdown Service] Failed to close all application listeners:", error);
        process.exit(1);
      });
    });
  };

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));

  for (const [port, server] of httpServers) {
    server.listen(port, config.HOST, () => {
    const browserHost = config.NODE_ENV !== "production" && ["0.0.0.0", "::"].includes(config.HOST)
      ? "localhost"
      : config.HOST;
    console.log(`LAW FIRM ERP AI RUNNING ON ${httpsOptions ? "HTTPS" : "HTTP"}://${browserHost}:${port}`);
    if (port !== PORT) return;

    if (mqttTransport.getStatus().configured) {
      mqttTransport.start()
        .then((status) => console.log(`[IoT MQTT] Broker transport state: ${status.state}`))
        .catch((error) => console.error("[IoT MQTT] Broker connection failed; device commands remain unavailable:", error));
    }

    const cleanupPersonTracks = () => {
      try {
        cleanupExpiredPersonTracks();
      } catch (error) {
        console.error("[IoT] Failed to clean up expired person track events:", error);
      }
    };
    cleanupPersonTracks();
    backgroundIntervals.push(setInterval(cleanupPersonTracks, 60 * 60 * 1000));

    const startBackgroundMaintenance = () => {
      TrashService.cleanupExpired(30).catch((err) => console.error("Initial trash cleanup failed:", err));
      backgroundIntervals.push(setInterval(() => {
        TrashService.cleanupExpired(30).catch((err) => console.error("Scheduled trash cleanup failed:", err));
      }, 60 * 60 * 1000));
      backgroundIntervals.push(setInterval(() => {
        retryFirestoreSync(notifyFirestoreChange).catch((err) => console.error("Scheduled Firestore retry failed:", err));
      }, 5 * 60 * 1000));
      try {
        startRealTimeSync(notifyFirestoreChange);
      } catch (errSync) {
        console.error("Failed to start server-side real-time sync listeners:", errSync);
      }
    };

    const completeStartup = () => {
      let migrationResult: ReturnType<typeof runMigration>;
      try {
        migrationResult = runMigration();
      } catch (migrationError) {
        initializationFailure = "Legacy data migration failed.";
        initializationState = "failed";
        console.error("CRITICAL: Legacy data migration failed; API startup remains blocked.", migrationError);
        return;
      }
      if (migrationResult?.status === "degraded") {
        migrationIssue = migrationResult.reason;
      }
      initializationState = firestoreSyncIssue || migrationIssue ? "degraded" : "ready";
      startBackgroundMaintenance();
    };

    // Start background work only after the server has successfully bound its port.
    syncFromFirestore()
      .then((result) => {
        if (result.status === "local-fallback" && getFirestoreSyncStatus().startupImportEnabled) {
          firestoreSyncIssue = result.reason;
        }
        completeStartup();
      })
      .catch((err) => {
        console.error("Failed to sync from Firestore on startup:", err);
        firestoreSyncIssue = "Firestore startup synchronization failed.";
        completeStartup();
      });

    try {
      MemoryMonitor.initialize();
    } catch (err: any) {
      console.error("CRITICAL ERROR: Failed to initialize MemoryMonitor:", err.message);
      process.exit(1);
    };
    });
  }
}

if (process.env.WORKER_MODE === "true") {
  console.error("WORKER_MODE is not implemented. Start the dedicated worker entrypoint instead of the HTTP server.");
  process.exitCode = 1;
} else {
  startServer();
}
