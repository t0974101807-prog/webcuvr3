import { Request, Response, NextFunction } from "express";
import { mapRoleToDb } from "../utils/role";

export function requireRole(role: string) {
  return (req: any, res: any, next: NextFunction) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ error: "Yêu cầu đăng nhập", success: false });
    }
    // Strict role check
    const currentRole = mapRoleToDb(req.user?.role || req.session.user.role);
    const requiredRole = mapRoleToDb(role);
    if (currentRole !== requiredRole && currentRole !== "admin" && currentRole !== "director") {
      return res.status(403).json({ error: "Truy cập bị từ chối do không đủ thẩm quyền", success: false });
    }
    next();
  };
}
