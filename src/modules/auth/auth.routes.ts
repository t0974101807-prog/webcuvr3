import { Router } from "express";
import { randomUUID } from "node:crypto";
import db from "../../db/database";
import { auth, requireAdmin } from "../../middleware/auth";
import rateLimit from "express-rate-limit";
import { AuthService } from "./auth.service";
import { debugLog } from "../../utils/logger";
import { TrashService } from "../../services/trash.service";

const router = Router();
const sessionLifetimeMs = 24 * 60 * 60 * 1000;

function disconnectUserSockets(req: any, userId: number, sessionId?: string) {
  const io = req.app.get("io");
  if (!io?.sockets?.sockets) return;

  for (const socket of io.sockets.sockets.values()) {
    const socketRequest = socket.request as any;
    const socketUserId = Number(socketRequest.session?.user?.id);
    if (socketUserId === userId && (!sessionId || socketRequest.sessionID === sessionId)) {
      socket.disconnect(true);
    }
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // Limit each IP to 30 login requests per 15 minutes
  skipSuccessfulRequests: true,
  message: { success: false, message: "Quá nhiều lần đăng nhập sai. Vui lòng thử lại sau 15 phút để bảo đảm an toàn." },
  standardHeaders: true,
  legacyHeaders: false,
});

function recordFailedLoginAudit(reason: "unknown_account" | "account_locked" | "invalid_credentials") {
  const performedAt = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO audit_logs (id, user, action, entityType, performedBy, performedAt, result, time, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      "anonymous",
      "Đăng nhập thất bại",
      "authentication",
      "anonymous",
      performedAt,
      "FAILURE",
      performedAt,
      JSON.stringify({ reason }),
    );
  } catch (auditError) {
    console.error("[Auth] Failed to record rejected login audit event:", auditError);
  }
}

const handleLogin = (req: any, res: any) => {
  debugLog("Login request transport:", { secure: req.secure, protocol: req.protocol });
  const { username, password, deviceId } = req.body;

  // 1. Find user in database using modular AuthService
  const dbUser = AuthService.findUserByUsernameOrPhone(username);
  if (!dbUser) {
    recordFailedLoginAudit("unknown_account");
    return res.status(401).json({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" });
  }

  const loginLock = AuthService.getLoginLock(dbUser);
  if (loginLock.locked) {
    recordFailedLoginAudit("account_locked");
    return res.status(423).json({ success: false, message: `Tài khoản đang tạm khóa. Vui lòng thử lại sau ${loginLock.retryAfterSeconds} giây.` });
  }

  // 2. Verify password with support for auto password migration
  const isValid = AuthService.verifyAndMigratePassword(password, dbUser);
  if (!isValid) {
    AuthService.recordFailedLogin(dbUser);
    recordFailedLoginAudit("invalid_credentials");
    return res.status(401).json({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" });
  }

  // 3. Fetch full enriched user details
  const user = AuthService.getUserDetails(dbUser.id);
  if (!user) {
    return res.status(500).json({ success: false, message: "Lỗi đồng bộ dữ liệu tài khoản nhân sự" });
  }

  const previousSessionId = Number(req.session?.user?.id) === user.id ? req.sessionID : undefined;
  req.session.regenerate((regenerateError: Error | null) => {
    if (regenerateError) {
      console.error("[Auth] Failed to rotate session on login:", regenerateError);
      return res.status(500).json({ success: false, message: "Không thể tạo phiên đăng nhập an toàn." });
    }

    const sessionId = req.sessionID;
    try {
      const claimed = AuthService.claimLoginSession(
        user.id,
        sessionId,
        Date.now() + sessionLifetimeMs,
        previousSessionId
      );
      if (!claimed) {
        return res.status(409).json({
          success: false,
          code: "ACCOUNT_SESSION_ACTIVE",
          message: "Tài khoản đang đăng nhập trên thiết bị khác. Hãy đăng xuất thiết bị đó hoặc liên hệ IT để thu hồi phiên.",
        });
      }
    } catch (error) {
      console.error("[Auth] Failed to claim account login session:", error);
      return res.status(503).json({ success: false, message: "Không thể xác minh phiên đăng nhập. Vui lòng thử lại." });
    }

    req.session.user = user;
    req.session.save((saveError: Error | null) => {
      if (saveError) {
        console.error("[Auth] Failed to persist authenticated session:", saveError);
        try {
          AuthService.releaseLoginSession(user.id, sessionId);
        } catch (releaseError) {
          console.error("[Auth] Failed to release unpersisted account session:", releaseError);
        }
        return res.status(500).json({ success: false, message: "Không thể lưu phiên đăng nhập." });
      }

      AuthService.clearFailedLogins(dbUser.id);
      const { isNewDevice } = AuthService.handleDeviceVerification(dbUser.id, deviceId, dbUser.known_devices);
      const token = AuthService.generateJwtToken(user, sessionId);
      const performedAt = new Date().toISOString();
      try {
        db.prepare(`
          INSERT INTO audit_logs (id, user, action, entityType, entityId, performedBy, performedAt, result, time, details)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          randomUUID(),
          user.username || String(user.id),
          "Đăng nhập thành công",
          "authentication",
          String(user.id),
          user.username || String(user.id),
          performedAt,
          "SUCCESS",
          performedAt,
          JSON.stringify({ isNewDevice }),
        );
      } catch (auditError) {
        console.error("[Auth] Failed to record successful login audit event:", auditError);
      }
      if (previousSessionId) {
        disconnectUserSockets(req, user.id, previousSessionId);
      }
      return res.json({ success: true, user, token, isNewDevice });
    });
  });
};

router.post("/login", loginLimiter, handleLogin);
router.post("/auth/login", loginLimiter, handleLogin);

const handleLogoutAll = (req: any, res: any) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
    return res.status(401).json({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" });
  }
  const dbUser = AuthService.findUserByUsernameOrPhone(username);
  if (!dbUser) {
    return res.status(401).json({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" });
  }

  const loginLock = AuthService.getLoginLock(dbUser);
  if (loginLock.locked) {
    return res.status(423).json({
      success: false,
      message: `Tài khoản đang tạm khóa. Vui lòng thử lại sau ${loginLock.retryAfterSeconds} giây.`,
    });
  }

  if (!AuthService.verifyAndMigratePassword(password, dbUser)) {
    AuthService.recordFailedLogin(dbUser);
    return res.status(401).json({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" });
  }

  try {
    AuthService.revokeAllLoginSessions(dbUser.id, String(dbUser.username || dbUser.id));
    AuthService.clearFailedLogins(dbUser.id);
    disconnectUserSockets(req, dbUser.id);
    return res.json({ success: true });
  } catch (error) {
    console.error("[Auth] Failed to revoke all account sessions:", error);
    return res.status(503).json({ success: false, message: "Không thể thu hồi phiên đăng nhập. Vui lòng thử lại." });
  }
};

router.post("/logout-all", loginLimiter, handleLogoutAll);
router.post("/auth/logout-all", loginLimiter, handleLogoutAll);

const handleLogout = (req: any, res: any) => {
  const userId = Number(req.user?.id || req.session?.user?.id);
  const sessionId = req.user?.sid || (Number(req.session?.user?.id) === userId ? req.sessionID : undefined);
  try {
    AuthService.releaseLoginSession(userId, sessionId);
  } catch (error) {
    console.error("[Auth] Failed to revoke login session during logout:", error);
    return res.status(500).json({ success: false, message: "Không thể kết thúc phiên đăng nhập an toàn." });
  }

  const destroySession = (error?: Error) => {
    if (error) {
      console.error("[Auth] Failed to destroy browser session during logout:", error);
      return res.status(500).json({ success: false, message: "Phiên đã bị thu hồi nhưng không thể xóa cookie phiên." });
    }
    disconnectUserSockets(req, userId, sessionId);
    return res.json({ success: true });
  };

  if (req.session?.destroy && req.sessionID === sessionId) {
    return req.session.destroy(destroySession);
  }
  return destroySession();
};

router.post("/logout", auth, handleLogout);
router.post("/auth/logout", auth, handleLogout);

router.post("/auth/sessions/:userId/revoke", requireAdmin, (req: any, res: any) => {
  const userId = Number(req.params.userId);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(422).json({ success: false, message: "Mã tài khoản không hợp lệ." });
  }

  try {
    if (!AuthService.revokeLoginSession(userId)) {
      return res.status(404).json({ success: false, message: "Không tìm thấy phiên đăng nhập đang hoạt động." });
    }
    disconnectUserSockets(req, userId);
    TrashService.logAudit({
      action: "REVOKE_LOGIN_SESSION",
      entityType: "account_login_sessions",
      entityId: String(userId),
      performedBy: String(req.user?.username || req.user?.id || "administrator"),
      performedAt: new Date().toISOString(),
      reason: "Administrator revoked the account's active login session.",
      result: "SUCCESS",
    });
    return res.json({ success: true });
  } catch (error) {
    console.error("[Auth] Administrator failed to revoke account session:", error);
    return res.status(500).json({ success: false, message: "Không thể thu hồi phiên đăng nhập." });
  }
});

const handleMe = (req: any, res: any) => {
  if (req.session?.user?.id) {
    // Refresh user info in the session to ensure latest roles and positions are kept
    const user = AuthService.getUserDetails(req.session.user.id);
    if (user) {
      req.session.user = user;
      return res.json({ success: true, user });
    }
  }
  res.json({ success: !!req.session?.user, user: req.session?.user || null });
};

router.get("/me", auth, handleMe);
router.get("/auth/me", auth, handleMe);

router.post("/change-password", auth, (req: any, res: any) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.session?.user?.id;

  if (!userId) {
    return res.status(401).json({ success: false, message: "Vui lòng đăng nhập lại" });
  }

  const result = AuthService.changePassword(userId, currentPassword, newPassword, req.user?.sid || req.sessionID);
  if (!result.success) {
    return res.status(400).json({ success: false, message: result.message });
  }

  res.json({ success: true, message: result.message });
});

export default router;
