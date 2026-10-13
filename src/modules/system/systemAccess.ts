import type { NextFunction } from "express";
import { getAccountType } from "../../middleware/auth";
import { mapRoleToDb } from "../../utils/role";
import { isInternalAccount, requireInternalAccountAccess } from "../cases/auditLogAccess";

const SYSTEM_MONITOR_ROLES = new Set(["admin", "director", "deputyDirector", "controller", "manager"]);

export function canMonitorSystem(user: {
  role?: unknown;
  account_type?: unknown;
  username?: unknown;
  name?: unknown;
} | null | undefined): boolean {
  if (!isInternalAccount(user) || typeof user?.role !== "string") return false;
  return SYSTEM_MONITOR_ROLES.has(mapRoleToDb(user.role));
}

export function requireSystemMonitorAccess(req: any, res: any, next: NextFunction) {
  return requireInternalAccountAccess(req, res, () => {
    if (!canMonitorSystem(req.currentInternalUser)) {
      return res.status(403).json({ error: "Access Denied: Admin or system monitoring role required" });
    }
    return next();
  });
}
