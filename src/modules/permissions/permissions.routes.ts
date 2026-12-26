import { Router } from "express";
import { auth, requireRoles } from "../../middleware/auth";
import db from "../../db/database";
import { mapRoleToDb } from "../../utils/role";

const router = Router();
const DEPARTMENT_PERMISSION_KEY = "department_permissions_v1";
const DEPARTMENT_KEYS = new Set([
  "ban_giam_doc", "phong_van_hanh", "hanh_chinh_nhan_su", "ke_toan_tai_chinh",
  "phong_nghiep_vu", "kinh_doanh_cskh", "cong_nghe_thong_tin",
]);
const MODULE_PERMISSION_KEYS = new Set([
  "litigation", "advisory", "external_rep", "in_house", "arbitration",
  "reports_finance", "expense_approvals", "user_management", "hr_recruitment", "news_editor",
]);

function validateDepartmentPermissions(value: unknown): Record<string, { label: string; permissions: Record<string, boolean> }> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const normalized: Record<string, { label: string; permissions: Record<string, boolean> }> = {};
  for (const departmentKey of Object.keys(value as Record<string, unknown>)) {
    if (!DEPARTMENT_KEYS.has(departmentKey)) return null;
    const department = (value as Record<string, any>)[departmentKey];
    if (!department || typeof department !== "object" || typeof department.label !== "string") return null;
    if (!department.permissions || typeof department.permissions !== "object" || Array.isArray(department.permissions)) return null;
    const permissions: Record<string, boolean> = {};
    for (const [moduleKey, enabled] of Object.entries(department.permissions)) {
      if (!MODULE_PERMISSION_KEYS.has(moduleKey) || typeof enabled !== "boolean") return null;
      permissions[moduleKey] = enabled;
    }
    if (departmentKey === "ban_giam_doc") {
      for (const moduleKey of MODULE_PERMISSION_KEYS) permissions[moduleKey] = true;
    }
    normalized[departmentKey] = { label: department.label.slice(0, 100), permissions };
  }
  return normalized;
}

// Lấy danh sách phân quyền (cho Admin)
router.get("/permissions", requireRoles("admin", "director"), (req: any, res: any) => {
  try {
    const perms = db.prepare(`SELECT * FROM role_permissions`).all();
    // Transform to object mapping role -> permissions
    const permissionsMap: any = {};
    for (const p of perms as any[]) {
      permissionsMap[p.role] = {
        manageUsers: !!p.manageUsers,
        viewAllRecords: !!p.viewAllRecords,
        editAllRecords: !!p.editAllRecords,
        deleteRecords: !!p.deleteRecords,
        viewReports: !!p.viewReports,
        manageWeb: !!p.manageWeb,
        manageFinance: !!p.manageFinance,
        viewPersonalRecords: !!p.viewPersonalRecords,
        editPersonalRecords: !!p.editPersonalRecords,
        manageEvents: !!p.manageEvents,
        manageLegalDocs: !!p.manageLegalDocs,
        viewEventHistory: !!p.viewEventHistory,
        manageHR: !!p.manageHR,
        createUserAccounts: !!p.createUserAccounts,
        readDocumentRegistry: !!p.readDocumentRegistry,
        createDocumentRegistryDraft: !!p.createDocumentRegistryDraft,
        registerDocument: !!p.registerDocument,
        exportDocumentRegistry: !!p.exportDocumentRegistry,
        manageDocumentTypes: !!p.manageDocumentTypes,
        requestDocumentEdit: !!p.requestDocumentEdit,
        approveDocumentEdit: !!p.approveDocumentEdit,
        editAuthorizedDocument: !!p.editAuthorizedDocument,
        cancelRegisteredDocument: !!p.cancelRegisteredDocument
      };
    }
    res.json(permissionsMap);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Cập nhật phân quyền
router.put("/permissions", requireRoles("admin", "director"), (req: any, res: any) => {
  try {
    // Chỉ admin và director mới có quyền thực sự sửa
    const actor = req.user || req.session?.user;
    const userRole = mapRoleToDb(actor?.role);
    if (userRole !== 'admin' && userRole !== 'director') {
      return res.status(403).json({ error: "Access denied" });
    }

    const permissionsMap = req.body;
    const updatePerm = db.prepare(`
      UPDATE role_permissions 
      SET manageUsers=?, viewAllRecords=?, editAllRecords=?, deleteRecords=?, viewReports=?, manageWeb=?, manageFinance=?, viewPersonalRecords=?, editPersonalRecords=?, manageEvents=?, manageLegalDocs=?, viewEventHistory=?, manageHR=?, createUserAccounts=?,
          readDocumentRegistry=?, createDocumentRegistryDraft=?, registerDocument=?, exportDocumentRegistry=?,
          manageDocumentTypes=?, requestDocumentEdit=?, approveDocumentEdit=?, editAuthorizedDocument=?,
          cancelRegisteredDocument=?
      WHERE role=?
    `);

    db.transaction(() => {
      for (const [role, perms] of Object.entries(permissionsMap) as any[]) {
        updatePerm.run(
          perms.manageUsers ? 1 : 0,
          perms.viewAllRecords ? 1 : 0,
          perms.editAllRecords ? 1 : 0,
          perms.deleteRecords ? 1 : 0,
          perms.viewReports ? 1 : 0,
          perms.manageWeb ? 1 : 0,
          perms.manageFinance ? 1 : 0,
          perms.viewPersonalRecords ? 1 : 0,
          perms.editPersonalRecords ? 1 : 0,
          perms.manageEvents ? 1 : 0,
          perms.manageLegalDocs ? 1 : 0,
          perms.viewEventHistory ? 1 : 0,
          perms.manageHR ? 1 : 0,
          perms.createUserAccounts ? 1 : 0,
          perms.readDocumentRegistry ? 1 : 0,
          perms.createDocumentRegistryDraft ? 1 : 0,
          perms.registerDocument ? 1 : 0,
          perms.exportDocumentRegistry ? 1 : 0,
          perms.manageDocumentTypes ? 1 : 0,
          perms.requestDocumentEdit ? 1 : 0,
          perms.approveDocumentEdit ? 1 : 0,
          perms.editAuthorizedDocument ? 1 : 0,
          perms.cancelRegisteredDocument ? 1 : 0,
          mapRoleToDb(role)
        );
      }
    })();
    
    try {
      const io = req.app.get("io");
      if (io) io.emit("permissions_updated");
    } catch (e) {}
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy phân quyền của người dùng hiện tại (cái này trả về ở auth/me luôn là tốt nhất, nhưng có thể gọi thêm)
router.get("/department-permissions", requireRoles("admin", "director"), (_req: any, res: any) => {
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(DEPARTMENT_PERMISSION_KEY) as { value?: string } | undefined;
    if (!row?.value) return res.json({ success: true, permissions: null });
    const parsed = JSON.parse(row.value);
    const permissions = validateDepartmentPermissions(parsed);
    if (!permissions) return res.status(500).json({ success: false, error: "Ma trận phân quyền phòng ban lưu trữ không hợp lệ." });
    res.json({ success: true, permissions });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Không thể tải ma trận phân quyền phòng ban." });
  }
});

router.put("/department-permissions", requireRoles("admin", "director"), (req: any, res: any) => {
  const actor = req.user || req.session?.user;
  const userRole = mapRoleToDb(actor?.role);
  if (userRole !== "admin" && userRole !== "director") {
    return res.status(403).json({ success: false, error: "Access denied" });
  }
  const permissions = validateDepartmentPermissions(req.body?.permissions);
  if (!permissions) {
    return res.status(422).json({ success: false, error: "Ma trận phân quyền phòng ban không hợp lệ." });
  }
  try {
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(DEPARTMENT_PERMISSION_KEY, JSON.stringify(permissions));
    res.json({ success: true, permissions });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Không thể lưu ma trận phân quyền phòng ban." });
  }
});

router.get("/permissions/me", auth, (req: any, res: any) => {
  try {
    const role = (req.user || req.session?.user)?.role;
    if (!role) return res.json({});
    
    const mappedRole = mapRoleToDb(role);
    const p = db.prepare(`SELECT * FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    if (!p) return res.json({});

    res.json({
      manageUsers: !!p.manageUsers,
      viewAllRecords: !!p.viewAllRecords,
      editAllRecords: !!p.editAllRecords,
      deleteRecords: !!p.deleteRecords,
      viewReports: !!p.viewReports,
      manageWeb: !!p.manageWeb,
      manageFinance: !!p.manageFinance,
      viewPersonalRecords: !!p.viewPersonalRecords,
      editPersonalRecords: !!p.editPersonalRecords,
      manageEvents: !!p.manageEvents,
      manageLegalDocs: !!p.manageLegalDocs,
      viewEventHistory: !!p.viewEventHistory,
      manageHR: !!p.manageHR,
      createUserAccounts: !!p.createUserAccounts,
      readDocumentRegistry: !!p.readDocumentRegistry,
      createDocumentRegistryDraft: !!p.createDocumentRegistryDraft,
      registerDocument: !!p.registerDocument,
      exportDocumentRegistry: !!p.exportDocumentRegistry,
      manageDocumentTypes: !!p.manageDocumentTypes,
      requestDocumentEdit: !!p.requestDocumentEdit,
      approveDocumentEdit: !!p.approveDocumentEdit,
      editAuthorizedDocument: !!p.editAuthorizedDocument,
      cancelRegisteredDocument: !!p.cancelRegisteredDocument
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
