import db from "../../db/database";
import { mapRoleToDb } from "../../utils/role";

export function requireCaseCreationPermission(req: any, res: any, next: any) {
  const user = req.user || req.session?.user;
  const mappedRole = mapRoleToDb(user?.role);
  try {
    const permissions = db.prepare(
      "SELECT editAllRecords, editPersonalRecords FROM role_permissions WHERE role = ?",
    ).get(mappedRole) as { editAllRecords?: number; editPersonalRecords?: number } | undefined;
    if (permissions?.editAllRecords || permissions?.editPersonalRecords) {
      req.caseCreationPermissions = {
        canEditAll: Boolean(permissions.editAllRecords),
        canEditPersonal: Boolean(permissions.editPersonalRecords),
      };
      return next();
    }
    return res.status(403).json({ error: "Bạn không có quyền tạo hồ sơ vụ án mới." });
  } catch (error) {
    console.error("[Authorization] Failed to verify case creation permission:", error);
    return res.status(503).json({ error: "Không thể xác minh quyền tạo hồ sơ." });
  }
}
