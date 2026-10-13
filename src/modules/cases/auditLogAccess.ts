import type { NextFunction } from "express";
import { auth, getAccountType } from "../../middleware/auth";
import { mapRoleToDb } from "../../utils/role";
import db from "../../db/database";

const AUDIT_LOG_VIEWER_ROLES = new Set(["admin", "director", "controller"]);

export function isInternalAccount(
  user: { role?: unknown; account_type?: unknown } | null | undefined,
): boolean {
  if (!user) return false;
  if (typeof user.account_type === "string" && user.account_type.trim()) {
    return user.account_type.trim().toUpperCase() === "INTERNAL";
  }
  return typeof user.role === "string" && getAccountType(user.role) === "INTERNAL";
}

export function canViewAuditLogs(user: { role?: unknown; account_type?: unknown } | null | undefined): boolean {
  if (!isInternalAccount(user) || typeof user?.role !== "string") return false;
  return AUDIT_LOG_VIEWER_ROLES.has(mapRoleToDb(user.role));
}

export function requireAuditLogAccess(req: any, res: any, next: NextFunction) {
  return requireInternalRoleAccess(...AUDIT_LOG_VIEWER_ROLES)(req, res, next);
}

export function requireInternalRoleAccess(...allowedRoles: string[]) {
  const normalizedRoles = new Set(allowedRoles.map(mapRoleToDb));
  return (req: any, res: any, next: NextFunction) => auth(req, res, () => {
    const sessionUser = req.user || req.session?.user;
    const userId = Number(sessionUser?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(403).json({ error: "permission denied" });
    }

    try {
      const user = db.prepare("SELECT role, account_type FROM users WHERE id = ?").get(userId) as
        | { role?: string; account_type?: string }
        | undefined;
      if (
        !user
        || getAccountType(user) !== "INTERNAL"
        || typeof user.role !== "string"
        || !normalizedRoles.has(mapRoleToDb(user.role))
      ) {
        return res.status(403).json({ error: "permission denied" });
      }
      return next();
    } catch (error) {
      console.error("[Authorization] Failed to verify internal role access:", error);
      return res.status(503).json({ error: "Unable to verify account access" });
    }
  });
}

export function requireInternalAccountAccess(req: any, res: any, next: NextFunction) {
  return auth(req, res, () => {
    const sessionUser = req.user || req.session?.user;
    const userId = Number(sessionUser?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(403).json({ error: "permission denied" });
    }

    try {
      const user = db.prepare("SELECT id, username, name, role, account_type FROM users WHERE id = ?").get(userId) as
        | { id: number; username?: string; name?: string; role?: string; account_type?: string }
        | undefined;
      if (!user || getAccountType(user) !== "INTERNAL") {
        return res.status(403).json({ error: "permission denied" });
      }
      req.currentInternalUser = user;
      return next();
    } catch (error) {
      console.error("[Authorization] Failed to verify internal account:", error);
      return res.status(503).json({ error: "Unable to verify account access" });
    }
  });
}

export function requireInternalAuditLogWrite(req: any, res: any, next: NextFunction) {
  return requireInternalAccountAccess(req, res, () => {
    req.auditLogActor = req.currentInternalUser;
    return next();
  });
}
