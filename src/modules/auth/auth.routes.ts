import { Router } from "express";
import { randomUUID } from "node:crypto";
import db from "../../db/database";
import { auth, requireAdmin } from "../../middleware/auth";
import rateLimit from "express-rate-limit";
import { AuthService } from "./auth.service";
import { debugLog } from "../../utils/logger";
import {
  beginDeviceLoginVerification,
  DeviceLoginVerificationError,
  resendDeviceLoginVerification,
  verifyDeviceLoginCode,
} from "./deviceLoginVerification";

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

const deviceVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Quá nhiều yêu cầu xác minh. Vui lòng thử lại sau 15 phút." },
});

function sendDeviceVerificationError(res: any, error: unknown) {
  if (!(error instanceof DeviceLoginVerificationError)) {
    console.error("[Auth] Device login verification failed unexpectedly:", error);
    return res.status(503).json({
      success: false,
      message: "Không thể hoàn tất xác minh thiết bị. Vui lòng thử lại.",
    });
  }
  const status = error.code === "RATE_LIMITED"
    ? 429
    : error.code === "INVALID_CHALLENGE" || error.code === "INVALID_CODE"
      ? 400
      : 503;
  return res.status(status).json({ success: false, code: error.code, message: error.message });
}

function deviceCodeMessage(emailHint: string, resent = false): string {
  if (emailHint === "terminal chạy ứng dụng local") {
    return resent
      ? "Mã xác minh mới được ghi trong terminal đang chạy ứng dụng local."
      : "Mã xác minh được ghi trong terminal đang chạy ứng dụng local. Nhập mã để hoàn tất đăng nhập.";
  }
  return resent
    ? `Đã gửi mã xác minh mới đến ${emailHint}.`
    : `Đã gửi mã xác minh đến ${emailHint}. Nhập mã để hoàn tất đăng nhập.`;
}

function sendActiveSessionConflict(res: any) {
  return res.status(409).json({
    success: false,
    code: "ACCOUNT_SESSION_ACTIVE",
    message: "Tài khoản chỉ cho phép một phiên đăng nhập tại một thời điểm. Phiên ở trình duyệt cũ có thể còn hiệu lực đến 24 giờ, kể cả khi đã đóng trình duyệt. Nếu đây là phiên của bạn, hãy dùng nút thu hồi phiên cũ bên dưới rồi đăng nhập lại tại đây. Trình duyệt mới có thể cần xác minh mã email.",
  });
}

function completeLogin(req: any, res: any, dbUser: any, user: any, deviceId: string, registerTrustedDevice = true) {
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
        return sendActiveSessionConflict(res);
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

      let isNewDevice: boolean;
      let token: string;
      try {
        AuthService.clearFailedLogins(dbUser.id);
        if (registerTrustedDevice) {
          ({ isNewDevice } = AuthService.handleDeviceVerification(dbUser.id, deviceId));
        } else {
          isNewDevice = false;
        }
        token = AuthService.generateJwtToken(user, sessionId);
      } catch (error) {
        console.error("[Auth] Failed to finalize authenticated login:", error);
        try {
          AuthService.releaseLoginSession(user.id, sessionId);
        } catch (releaseError) {
          console.error("[Auth] Failed to release incomplete account session:", releaseError);
        }
        if (req.session?.destroy && req.sessionID === sessionId) {
          return req.session.destroy((destroyError: Error | null) => {
            if (destroyError) {
              console.error("[Auth] Failed to destroy incomplete browser session:", destroyError);
            }
            return res.status(503).json({ success: false, message: "Không thể hoàn tất đăng nhập. Vui lòng thử lại." });
          });
        }
        return res.status(503).json({ success: false, message: "Không thể hoàn tất đăng nhập. Vui lòng thử lại." });
      }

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
}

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

const handleLogin = async (req: any, res: any) => {
  debugLog("Login request transport:", { secure: req.secure, protocol: req.protocol });
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const { username, password, deviceId } = body;
  if (typeof username !== "string" || !username.trim() || typeof password !== "string" || !password) {
    recordFailedLoginAudit("unknown_account");
    return res.status(401).json({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" });
  }

  // 1. Find user in database using modular AuthService
  let dbUser;
  try {
    dbUser = AuthService.findUserByUsernameOrPhone(username);
  } catch (error) {
    console.error("[Auth] Failed to look up account during login:", error);
    return res.status(503).json({ success: false, message: "Không thể xác minh thông tin đăng nhập. Vui lòng thử lại." });
  }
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

  if (typeof deviceId !== "string" || !deviceId.trim() || deviceId.length > 200) {
    return res.status(400).json({
      success: false,
      message: "Không xác định được thiết bị an toàn. Vui lòng bật lưu trữ trình duyệt và thử lại.",
    });
  }

  const currentSessionId = Number(req.session?.user?.id) === dbUser.id
    ? String(req.sessionID || "") || undefined
    : undefined;
  try {
    if (AuthService.hasOtherActiveLoginSession(dbUser.id, currentSessionId)) {
      return sendActiveSessionConflict(res);
    }
  } catch (error) {
    console.error("[Auth] Failed to check for an active account session:", error);
    return res.status(503).json({ success: false, message: "Không thể kiểm tra phiên đăng nhập hiện tại. Vui lòng thử lại." });
  }

  let isKnownDevice: boolean;
  try {
    isKnownDevice = AuthService.isKnownDevice(dbUser.id, deviceId);
  } catch (error) {
    console.error("[Auth] Failed to check the trusted-device registry:", error);
    return res.status(503).json({ success: false, message: "Không thể xác minh thiết bị. Vui lòng thử lại." });
  }

  if (!isKnownDevice) {
    try {
      const challenge = await beginDeviceLoginVerification(dbUser.id, String(dbUser.email || ""), deviceId);
      return res.status(202).json({
        success: false,
        code: "DEVICE_VERIFICATION_REQUIRED",
        challengeId: challenge.challengeId,
        emailHint: challenge.emailHint,
        message: deviceCodeMessage(challenge.emailHint),
      });
    } catch (error) {
      return sendDeviceVerificationError(res, error);
    }
  }

  // 3. Fetch full enriched user details
  const user = AuthService.getUserDetails(dbUser.id);
  if (!user) {
    return res.status(500).json({ success: false, message: "Lỗi đồng bộ dữ liệu tài khoản nhân sự" });
  }

  return completeLogin(req, res, dbUser, user, deviceId);
};

router.post("/login", loginLimiter, handleLogin);
router.post("/auth/login", loginLimiter, handleLogin);

const handleVerifyDevice = (req: any, res: any) => {
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const { challengeId, deviceId, code, rememberDevice } = body;
  if (
    typeof challengeId !== "string"
    || typeof deviceId !== "string"
    || !deviceId.trim()
    || typeof code !== "string"
    || !/^\d{6}$/.test(code)
  ) {
    return res.status(400).json({ success: false, message: "Thông tin xác minh thiết bị không hợp lệ." });
  }

  let dbUser: any;
  try {
    const userId = verifyDeviceLoginCode(challengeId, deviceId, code);
    dbUser = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  } catch (error) {
    return sendDeviceVerificationError(res, error);
  }
  if (!dbUser) {
    return res.status(401).json({ success: false, message: "Yêu cầu xác minh không hợp lệ hoặc đã hết hạn." });
  }
  const user = AuthService.getUserDetails(dbUser.id);
  if (!user) {
    return res.status(503).json({ success: false, message: "Không thể đồng bộ dữ liệu tài khoản." });
  }
  return completeLogin(req, res, dbUser, user, deviceId, rememberDevice !== false);
};

const handleResendDeviceCode = async (req: any, res: any) => {
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const { challengeId, deviceId } = body;
  if (
    typeof challengeId !== "string"
    || typeof deviceId !== "string"
    || !deviceId.trim()
    || deviceId.length > 200
  ) {
    return res.status(400).json({ success: false, message: "Thông tin xác minh thiết bị không hợp lệ." });
  }
  try {
    const challenge = await resendDeviceLoginVerification(challengeId, deviceId);
    return res.json({
      success: true,
      challengeId: challenge.challengeId,
      emailHint: challenge.emailHint,
      message: deviceCodeMessage(challenge.emailHint, true),
    });
  } catch (error) {
    return sendDeviceVerificationError(res, error);
  }
};

router.post("/verify-device", deviceVerificationLimiter, handleVerifyDevice);
router.post("/auth/verify-device", deviceVerificationLimiter, handleVerifyDevice);
router.post("/resend-device-code", deviceVerificationLimiter, handleResendDeviceCode);
router.post("/auth/resend-device-code", deviceVerificationLimiter, handleResendDeviceCode);

const handleLogoutAll = (req: any, res: any) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
    return res.status(401).json({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" });
  }
  let dbUser;
  try {
    dbUser = AuthService.findUserByUsernameOrPhone(username);
  } catch (error) {
    console.error("[Auth] Failed to look up account during session revocation:", error);
    return res.status(503).json({ success: false, message: "Không thể xác minh thông tin tài khoản. Vui lòng thử lại." });
  }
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
    const auditId = randomUUID();
    const performedAt = new Date().toISOString();
    const performedBy = String(req.user?.username || req.user?.id || "administrator");
    const revoked = db.transaction(() => {
      if (!AuthService.revokeLoginSession(userId)) return false;
      db.prepare(`
        INSERT INTO audit_logs (
          id, user, action, entityType, entityId, performedBy, performedAt,
          reason, result, time, details
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        auditId,
        performedBy,
        "REVOKE_LOGIN_SESSION",
        "account_login_sessions",
        String(userId),
        performedBy,
        performedAt,
        "Administrator revoked the account's active login session.",
        "SUCCESS",
        performedAt,
        "",
      );
      return true;
    }).immediate();

    if (!revoked) {
      return res.status(404).json({ success: false, message: "Không tìm thấy phiên đăng nhập đang hoạt động." });
    }
    disconnectUserSockets(req, userId);
    const io = req.app.get("io");
    if (io) {
      try {
        io.to("audit_viewers").emit("activity_log_created", { id: auditId });
      } catch (error) {
        console.error("[Auth] Failed to notify audit viewers about session revocation:", error);
      }
    }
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

const handleChangePassword = (req: any, res: any) => {
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const { currentPassword, newPassword } = body;
  const userId = Number(req.session?.user?.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(401).json({ success: false, message: "Vui lòng đăng nhập lại" });
  }
  if (typeof currentPassword !== "string" || !currentPassword || typeof newPassword !== "string" || !newPassword) {
    return res.status(400).json({ success: false, message: "Thiếu thông tin mật khẩu" });
  }

  let result;
  try {
    result = AuthService.changePassword(userId, currentPassword, newPassword, req.user?.sid || req.sessionID);
  } catch (error) {
    console.error("[Auth] Failed to change account password:", error);
    return res.status(503).json({ success: false, message: "Không thể cập nhật mật khẩu. Vui lòng thử lại." });
  }
  if (!result.success) {
    return res.status(400).json({ success: false, message: result.message });
  }

  return res.json({ success: true, message: result.message });
};

router.post("/change-password", auth, handleChangePassword);
router.post("/auth/change-password", auth, handleChangePassword);

export default router;
