import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config/env";
import db from "../db/database";

import { mapRoleToDb } from "../utils/role";
import { SystemDataAccess } from "../system/data-access/SystemDataAccess";
import { matchesClientRecord, matchesLinkedCaseId, normalizeClientMatchValue } from "../utils/clientRecordLink";
import { AuthService } from "../modules/auth/auth.service";
import { isCaseFeedbackPortalOpen } from "../modules/cases/caseFeedbackSchema";
import { getAccountType } from "../utils/accountType";
export { getAccountType } from "../utils/accountType";

const allowedPasswordResetRoutes = new Set([
  "GET /api/me",
  "GET /api/auth/me",
  "GET /api/auth/auth/me",
  "GET /api/system/preferences/theme",
  "POST /api/logout",
  "POST /api/auth/logout",
  "POST /api/auth/auth/logout",
  "POST /api/change-password",
  "POST /api/auth/change-password",
  "POST /api/auth/auth/change-password",
]);

function enforcePasswordReset(req: any, res: any, next: NextFunction): void {
  const userId = Number(req.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    res.status(401).json({ error: "Xác thực không hợp lệ hoặc chưa đăng nhập", success: false });
    return;
  }
  const requestPath = String(req.originalUrl || "").split("?")[0];
  if (allowedPasswordResetRoutes.has(`${req.method} ${requestPath}`)) {
    next();
    return;
  }
  try {
    const account = db.prepare("SELECT password_reset_required FROM users WHERE id = ?").get(userId) as { password_reset_required?: number } | undefined;
    if (account?.password_reset_required) {
      res.set("Cache-Control", "no-store");
      res.status(403).json({
        success: false,
        code: "PASSWORD_CHANGE_REQUIRED",
        error: "Đổi mật khẩu tạm thời trước khi tiếp tục.",
      });
      return;
    }
  } catch (error) {
    console.error("[Authorization] Failed to check required password reset:", error);
    res.status(503).json({ success: false, error: "Không thể xác minh trạng thái bảo mật tài khoản." });
    return;
  }
  next();
}

function refreshAuthenticatedUser(req: any, res: Response, next: NextFunction, user: any): void {
  const userId = Number(user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    res.status(401).json({ error: "Xác thực không hợp lệ hoặc chưa đăng nhập", success: false });
    return;
  }

  let currentUser: { role?: string; account_type?: string } | undefined;
  try {
    currentUser = db.prepare("SELECT role, account_type FROM users WHERE id = ?").get(userId) as
      { role?: string; account_type?: string } | undefined;
  } catch (error) {
    console.error("[Authorization] Failed to refresh current account permissions:", error);
    res.status(503).json({ error: "Không thể xác minh quyền tài khoản." });
    return;
  }
  if (!currentUser) {
    res.status(401).json({ error: "Tài khoản không còn tồn tại", success: false });
    return;
  }

  const refreshedUser = {
    ...user,
    role: currentUser.role,
    account_type: currentUser.account_type,
  };
  req.session = req.session || {};
  req.session.user = refreshedUser;
  req.user = refreshedUser;
  enforcePasswordReset(req, res, next);
}

export function auth(req: any, res: any, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const sessionSecret = config.SESSION_SECRET || "";
  const isWeakSessionSecret = [
    "",
    "development-local-secret-change-me",
    "test-secret",
    "default-secret",
    "changeme"
  ].includes(sessionSecret);
  if (authHeader && authHeader.startsWith('Bearer ') && authHeader !== 'Bearer null' && authHeader !== 'Bearer undefined' && authHeader.substring(7).trim() !== '') {
    const token = authHeader.substring(7);
    let tokenUser: jwt.JwtPayload | undefined;
    try {
      const decoded = jwt.verify(token, config.SESSION_SECRET);
      if (typeof decoded === "object" && decoded !== null) tokenUser = decoded;
    } catch (err) {
      // Invalid token
    }
    if (tokenUser) {
      if (typeof tokenUser.id !== "number" || typeof tokenUser.sid !== "string") {
        return res.status(401).json({ error: "Phiên đăng nhập đã hết hạn hoặc bị thu hồi", success: false });
      }
      let isActive = false;
      try {
        isActive = AuthService.isLoginSessionActive(tokenUser.id, tokenUser.sid);
      } catch (error) {
        console.error("[Authorization] Failed to verify active login session:", error);
        return res.status(503).json({ error: "Không thể xác minh phiên đăng nhập." });
      }
      if (!isActive) {
        return res.status(401).json({ error: "Phiên đăng nhập đã hết hạn hoặc bị thu hồi", success: false });
      }
      return refreshAuthenticatedUser(req, res, next, tokenUser);
    }
  }

  // Fallback to session
  if (req.session && req.session.user) {
    const userId = Number(req.session.user.id);
    let isActive = false;
    try {
      isActive = Boolean(req.sessionID && AuthService.isLoginSessionActive(userId, req.sessionID));
    } catch (error) {
      console.error("[Authorization] Failed to verify active browser session:", error);
      return res.status(503).json({ error: "Không thể xác minh phiên đăng nhập." });
    }
    if (!isActive) {
      return res.status(401).json({ error: "Phiên đăng nhập đã hết hạn hoặc bị thu hồi", success: false });
    }
    return refreshAuthenticatedUser(req, res, next, req.session.user);
  }

  // Reject unauthenticated requests. No fake admin, no dev bypass, no curl bypass.
  return res.status(401).json({ error: "Xác thực không hợp lệ hoặc chưa đăng nhập", success: false });
}

export function requireAdmin(req: any, res: any, next: NextFunction) {
  auth(req, res, () => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ error: "login required" });
    }

    const userId = Number(req.user?.id || req.session.user.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({ error: "login required" });
    }

    let currentUser: { role?: string; account_type?: string } | undefined;
    try {
      currentUser = db.prepare("SELECT role, account_type FROM users WHERE id = ?").get(userId) as
        { role?: string; account_type?: string } | undefined;
    } catch (error) {
      console.error("[Authorization] Failed to verify current administrator role:", error);
      return res.status(503).json({ error: "Unable to verify administrator access" });
    }
    if (!currentUser) {
      return res.status(401).json({ error: "login required" });
    }
    if (getAccountType(currentUser) !== "INTERNAL") {
      return res.status(403).json({ error: "admin access required" });
    }
    
    const role = currentUser.role;
    if (!role) {
      return res.status(403).json({ error: "admin access required" });
    }
    
    const mappedRole = mapRoleToDb(role);
    if (mappedRole === 'admin' || mappedRole === 'director' || mappedRole === 'deputyDirector') {
       return next();
    }

    return res.status(403).json({ error: "admin access required" });
  });
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: any, res: any, next: NextFunction) => {
    auth(req, res, () => {
      if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
        return res.status(403).json({ error: "permission denied" });
      }
      const mappedRole = mapRoleToDb(req.user?.role || req.session?.user?.role);
      const normalizedAllowed = allowedRoles.map((role) => mapRoleToDb(role));
      if (normalizedAllowed.includes(mappedRole) || mappedRole === "admin") return next();
      return res.status(403).json({ error: "permission denied" });
    });
  };
}

export function requirePermission(permissionKey: string) {
  return (req: any, res: any, next: NextFunction) => {
    auth(req, res, () => {
      if (!req.session || !req.session.user) {
          return res.status(401).json({ error: "login required" });
      }
      if (getAccountType(req.user || req.session.user) !== "INTERNAL") {
        return res.status(403).json({ error: "permission denied" });
      }
      
      const role = req.user?.role || req.session.user.role;
      const mappedRole = mapRoleToDb(role);
      if (mappedRole === 'admin') {
        return next();
      }
      try {
        // Lookup role permissions
        const p = db.prepare(`SELECT * FROM role_permissions WHERE role=?`).get(mappedRole) as any;
        if (p && p[permissionKey]) {
          return next();
        }
      } catch(e) {
        console.error(e);
      }

      return res.status(403).json({ error: "permission denied for " + permissionKey });
    });
  };
}

export function getDataScope(user: any): 'ALL' | 'ASSIGNED' | 'OWN' {
  if (!user) return 'OWN';
  const role = mapRoleToDb(user.role);
  const accountType = getAccountType(user);
  if (accountType === 'CUSTOMER') {
    return 'OWN';
  }
  if (accountType === 'PARTNER') {
    return 'ASSIGNED';
  }

  if (role === 'admin') return 'ALL';

  try {
    const permissions = db.prepare('SELECT viewAllRecords, viewPersonalRecords FROM role_permissions WHERE role = ?').get(role) as {
      viewAllRecords?: number;
      viewPersonalRecords?: number;
    } | undefined;
    if (permissions?.viewAllRecords) return 'ALL';
    if (permissions?.viewPersonalRecords) return 'ASSIGNED';
  } catch (err) {
    console.error('[Authorization] Failed to load record visibility permissions:', err);
  }

  return 'OWN';
}

export function hasUniqueCustomerName(user: any): boolean {
  const normalizedName = normalizeClientMatchValue(user?.name || user?.username);
  if (!normalizedName || getAccountType(user) !== 'CUSTOMER') return false;

  try {
    const customerAccounts = db.prepare(
      'SELECT id, name, username, role, account_type FROM users',
    ).all() as any[];
    const matchingAccounts = customerAccounts.filter((account) =>
      getAccountType(account) === 'CUSTOMER'
      && normalizeClientMatchValue(account.name || account.username) === normalizedName
    );
    return matchingAccounts.length === 1 && Number(matchingAccounts[0].id) === Number(user.id);
  } catch (error) {
    console.error('[Authorization] Failed to determine whether a customer name is unique:', error);
    return false;
  }
}

export function hasUniquePartnerName(user: any): boolean {
  const normalizedNames = [
    normalizeClientMatchValue(user?.name),
    normalizeClientMatchValue(user?.username),
  ].filter(Boolean);
  if (!normalizedNames.length || getAccountType(user) !== "PARTNER") return false;

  try {
    const partnerAccounts = db.prepare(
      "SELECT id, name, username, role, account_type FROM users",
    ).all() as any[];
    const matchingAccounts = partnerAccounts.filter((account) =>
      getAccountType(account) === "PARTNER"
      && [account.name, account.username]
        .map(normalizeClientMatchValue)
        .some((name) => normalizedNames.includes(name))
    );
    return matchingAccounts.length === 1 && Number(matchingAccounts[0].id) === Number(user.id);
  } catch (error) {
    console.error("[Authorization] Failed to determine whether a partner name is unique:", error);
    return false;
  }
}

export function checkResourceAccess(
  user: any,
  resourceType: string,
  resourceId: string,
  options: { allowNameFallback?: boolean; allowPartnerNameFallback?: boolean } = {},
): boolean {
  if (!user || !resourceId || !['case', 'record', 'chat'].includes(resourceType)) return false;
  
  const accountType = getAccountType(user);
  const dataScope = getDataScope(user);

  const record = SystemDataAccess.getRecordById(resourceId) ?? (() => {
    try {
      const legacyRow = db.prepare('SELECT * FROM erp_records WHERE id = ?').get(resourceId) as any;
      if (!legacyRow) return null;
      return typeof legacyRow.data === 'string' ? JSON.parse(legacyRow.data) : legacyRow.data;
    } catch (e) {
      return null;
    }
  })();

  if (!record) return false;
  const recordData: any = record && typeof record === 'object' && 'data' in record ? ((record as any).data || record) : record;

  if (
    accountType === "INTERNAL"
    && ["case", "record"].includes(resourceType)
    && isCaseFeedbackPortalOpen(resourceId)
  ) return true;
  if (dataScope === 'ALL') return true;
  if (accountType === 'CUSTOMER') {
    return matchesClientRecord(recordData, user, { allowNameFallback: hasUniqueCustomerName(user) });
  }

  if (accountType === 'PARTNER') {
    if (matchesLinkedCaseId(recordData, user)) return true;

    const userId = String(user.id ?? "");
    const assignedPartnerIds = [recordData.partnerUserId]
      .map((id: any) => String(id ?? ""))
      .filter(Boolean);
    if (userId && assignedPartnerIds.includes(userId)) return true;
    if (!(options.allowPartnerNameFallback ?? hasUniquePartnerName(user))) return false;

    const userNames = [user.name, user.username].map(normalizeClientMatchValue).filter(Boolean);
    return [recordData.partner].some(name => userNames.includes(normalizeClientMatchValue(name)));
  }

  if (dataScope === 'ASSIGNED') {
    const userName = normalizeClientMatchValue(user.name || user.username);
    if (!userName) return false;
    const assignedNames = [
      recordData.mainAssignee,
      recordData.partner,
      ...(Array.isArray(recordData.relatedStaff) ? recordData.relatedStaff : []),
    ];
    return assignedNames.some(name => normalizeClientMatchValue(name) === userName);
  }
  
  return false;
}

export function requireResourceAccess(resourceType: string, idParamName: string = 'id') {
  return (req: any, res: any, next: NextFunction) => {
    auth(req, res, () => {
      if (!req.user) {
        return res.status(401).json({ error: "Xác thực không hợp lệ hoặc chưa đăng nhập", success: false });
      }
      const resourceId = req.params[idParamName] || req.body[idParamName] || req.query[idParamName];
      if (!resourceId) {
        return res.status(400).json({ error: "resource id required", success: false });
      }
      
      const hasAccess = checkResourceAccess(req.user, resourceType, resourceId);
      if (hasAccess) {
        return next();
      }
      return res.status(403).json({ error: "permission denied for resource: " + resourceType + "/" + resourceId, success: false });
    });
  };
}
