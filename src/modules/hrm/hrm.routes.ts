import { Router } from "express";
import { auth, getAccountType, requirePermission as requireSystemPermission } from "../../middleware/auth";
import db from "../../db/database";
import { ATTENDANCE_DEVICE_TYPES } from "../iot/attendanceDeviceTypes";
import { generateConfiguredAiContent } from "../ai/ai.routes";
import { v4 as uuidv4 } from "uuid";
import { encodeCursor, decodeCursor } from "../../utils/cursor";
import { normalizeBranchName } from "../../utils/branch";
import { SharedDirectoryService } from "../../application/services/sharedDirectory.service";
import { mapRoleToDb } from "../../utils/role";
import { resolveAttendanceAction } from "./attendanceState";
import { buildLeaveReadScope } from "./leaveReadScope";
import { validatePayrollImport, type PayrollImportRow } from "./payrollImport";
import { validateLeaveRequest } from "./leaveRequest";
import bcrypt from "bcrypt";
import { validatePassword } from "../../utils/password";
import { syncRowToFirestore } from "../../db/firestore-sync";
import { canCreateElevatedHrRole, canViewPayroll, isAllowedHrCreatedRole } from "../../utils/hrPermissions";
import { deriveOrgChartFromUsers } from "../../utils/orgChart";
import { HR_INSURANCE_EVENT_TYPES } from "./workforceAnalytics";

const router = Router();
const requireHrManage = (req: any, res: any, next: any) => {
  auth(req, res, () => {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ success: false, error: 'Chỉ tài khoản nội bộ được quản lý nghiệp vụ nhân sự.' });
    }
    const role = mapRoleToDb(req.user?.role || req.session?.user?.role || '');
    if (role === 'admin') return next();
    const permissions = db.prepare('SELECT manageHR, manageUsers FROM role_permissions WHERE role = ?').get(role) as any;
    if (permissions?.manageHR || permissions?.manageUsers) return next();
    return res.status(403).json({ success: false, error: 'Bạn không có quyền quản lý nghiệp vụ nhân sự.' });
  });
};
const requirePermission = (permissionKey: string) =>
  permissionKey === 'manageUsers' ? requireHrManage : requireSystemPermission(permissionKey);

const requireEmployeeDirectoryRead = (req: any, res: any, next: any) => {
  auth(req, res, () => {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ success: false, error: 'Chỉ tài khoản nội bộ được xem danh sách nhân sự.' });
    }
    const role = mapRoleToDb(req.user?.role || req.session?.user?.role || '');
    const permissions = db.prepare('SELECT manageHR, manageUsers, manageFinance FROM role_permissions WHERE role = ?').get(role) as any;
    if (permissions?.manageHR || permissions?.manageUsers || canViewPayroll(role, permissions)) return next();
    return res.status(403).json({ success: false, error: 'Bạn không có quyền xem danh sách nhân sự.' });
  });
};

const requireHrRead = (req: any, res: any, next: any) => {
  auth(req, res, () => {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ success: false, error: 'Chỉ tài khoản nội bộ được xem dữ liệu nhân sự.' });
    }
    const role = mapRoleToDb(req.user?.role || req.session?.user?.role || '');
    const permissions = db.prepare('SELECT manageHR, manageUsers FROM role_permissions WHERE role = ?').get(role) as any;
    const canViewAll = Boolean(permissions?.manageHR || permissions?.manageUsers) || ['admin', 'director', 'deputyDirector', 'controller', 'accountant', 'prosecutor'].includes(role);
    req.hrCanViewAll = canViewAll;
    if (canViewAll) return next();
    const requestedEmployee = req.query.employee_id || req.query.employeeId || req.body?.employee_id;
    if (requestedEmployee && String(requestedEmployee) !== String(req.user?.id)) {
      return res.status(403).json({ success: false, error: 'Bạn không có quyền xem dữ liệu nhân sự của người khác.' });
    }
    req.query.employee_id = String(req.user?.id);
    return next();
  });
};
const requirePayrollRead = (req: any, res: any, next: any) => {
  auth(req, res, () => {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ success: false, error: 'Chỉ tài khoản nội bộ được xem bảng lương.' });
    }
    const role = mapRoleToDb(req.user?.role || req.session?.user?.role || '');
    const permissions = db.prepare('SELECT manageUsers, manageFinance FROM role_permissions WHERE role = ?').get(role) as any;
    if (!canViewPayroll(role, permissions)) {
      if (role === "hr_admin") {
        return res.status(403).json({ success: false, error: 'Vai trò Hành chính nhân sự không có quyền truy cập bảng lương.' });
      }
      const requestedEmployee = req.query.employee_id || req.query.employeeId || req.body?.employee_id;
      if (requestedEmployee && String(requestedEmployee) !== String(req.user?.id)) {
        return res.status(403).json({ success: false, error: 'Bạn không có quyền xem bảng lương của người khác.' });
      }
      req.hrCanViewAll = false;
      req.query.employee_id = String(req.user?.id || '');
      return next();
    }
    req.hrCanViewAll = true;
    return next();
  });
};

function canManageHrData(user: any): boolean {
  if (!user?.role || getAccountType(user) !== "INTERNAL") return false;
  const mappedRole = mapRoleToDb(user.role);
  const permissions = db.prepare("SELECT manageUsers FROM role_permissions WHERE role = ?").get(mappedRole) as any;
  return !!permissions?.manageUsers;
}

const requireInternalEmployee = (req: any, res: any, next: any) => {
  const user = req.user || req.session?.user;
  const accountType = String(user?.account_type || user?.accountType || '').toUpperCase();
  const roleAccountType = getAccountType(user?.role);
  const mappedRole = mapRoleToDb(user?.role);
  const roleExists = !!db.prepare("SELECT 1 FROM role_permissions WHERE role = ?").get(mappedRole);
  if (!user || !roleExists || roleAccountType !== 'INTERNAL' || accountType === 'CUSTOMER' || accountType === 'PARTNER') {
    return res.status(403).json({ success: false, error: "Chức năng HR chỉ dành cho nhân sự nội bộ." });
  }
  next();
};

// Socket broadcast middleware for HRM events
router.use((req: any, res: any, next: any) => {
  const originalJson = res.json;
  res.json = function (data: any) {
    if (data && data.success && ["POST", "PUT", "DELETE"].includes(req.method)) {
      try {
        const io = req.app.get("io");
        if (io) {
          io.emit("hrm_updated", { path: req.originalUrl, timestamp: new Date().toISOString() });
        }
      } catch (e) {}
    }
    return originalJson.call(this, data);
  };
  next();
});

/* ==========================================================================
   1. HR DASHBOARD REALTIME METRICS
   ========================================================================== */
router.get("/dashboard", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const totalEmployees = SharedDirectoryService.listStaff().length;
    const presentToday = (db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM hr_attendance WHERE date = ? AND status = 'Present'").get(today) as any)?.c || 0;
    const lateToday = (db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM hr_attendance WHERE date = ? AND late_minutes > 0").get(today) as any)?.c || 0;
    const earlyLeaveToday = (db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM hr_attendance WHERE date = ? AND early_leave > 0").get(today) as any)?.c || 0;
    const onLeaveToday = (db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM hr_leave_requests WHERE ? BETWEEN start_date AND end_date AND status = 'Approved'").get(today) as any)?.c || 0;
    const businessTripToday = (db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM hr_business_trips WHERE ? BETWEEN start_date AND end_date AND status = 'Approved'").get(today) as any)?.c || 0;
    const otToday = (db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM hr_overtimes WHERE date = ? AND status = 'Approved'").get(today) as any)?.c || 0;
    const missingCheckoutToday = (db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM hr_attendance WHERE date = ? AND (check_out IS NULL OR check_out = '')").get(today) as any)?.c || 0;
    
    const probationCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE contract_type LIKE '%Thử việc%' OR contract_type LIKE '%Probation%'").get() as any)?.c || 0;
    
    // Contracts expiring in next 30 days
    const next30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    const expiringContracts = db.prepare("SELECT c.*, u.name as employee_name FROM hr_contracts c JOIN users u ON c.employee_id = CAST(u.id AS TEXT) WHERE c.end_date BETWEEN ? AND ? AND c.status = 'Active'").all(today, next30);
    
    // Birthdays this month
    const currentMonth = (new Date().getMonth() + 1).toString().padStart(2, '0');
    const birthdayEmployees = db.prepare("SELECT id, name, dob, title, branch FROM users WHERE dob LIKE ? OR dob LIKE ?").all(`%/${currentMonth}/%`, `%- ${currentMonth}-%`);

    // Report stale devices as offline without mutating inventory during a read.
    const timekeeperTypePlaceholders = ATTENDANCE_DEVICE_TYPES.map(() => "?").join(", ");
    const timekeepers = (db.prepare(`
      SELECT id, name, device_type,
             CASE
               WHEN last_seen IS NULL OR datetime(last_seen) < datetime('now', '-5 minutes') THEN 'offline'
               ELSE status
             END AS status,
             last_seen, ip_address
      FROM iot_devices
      WHERE device_type IN (${timekeeperTypePlaceholders})
      ORDER BY name ASC
    `).all(...ATTENDANCE_DEVICE_TYPES) as any[]).map(device => ({
      id: device.id,
      name: device.name,
      type: device.device_type,
      status: String(device.status || "offline").toLowerCase() === "online" ? "Online" : "Offline",
      lastSync: device.last_seen || null,
      ip: device.ip_address || ""
    }));

    res.json({
      success: true,
      data: {
        totalEmployees,
        presentToday,
        lateToday,
        earlyLeaveToday,
        onLeaveToday,
        businessTripToday,
        otToday,
        missingCheckoutToday,
        probationCount,
        expiringContractsCount: expiringContracts.length,
        expiringContracts,
        birthdayEmployees,
        timekeepers,
        onlineDevices: timekeepers.filter(t => t.status === "Online").length,
        offlineDevices: timekeepers.filter(t => t.status === "Offline").length
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   2. EMPLOYEES MANAGEMENT
   ========================================================================== */
router.get("/employees", requireEmployeeDirectoryRead, (req: any, res: any) => {
  try {
    const role = mapRoleToDb(req.user?.role || req.session?.user?.role || "");
    const permissions = db.prepare("SELECT manageUsers, manageFinance FROM role_permissions WHERE role = ?").get(role) as any;
    const canReadPayroll = canViewPayroll(role, permissions);
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    let employees;
    let nextCursor: string | null = null;
    let hasNextPage = false;

    if (limit !== null) {
      let cursorId: number | string | undefined;
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.id) {
          cursorId = cursor.id;
        }
      }

      const rows = SharedDirectoryService.listStaffPage(cursorId, limit + 1);
      hasNextPage = rows.length > limit;
      employees = hasNextPage ? rows.slice(0, limit) : rows;

      if (hasNextPage && employees.length > 0) {
        nextCursor = encodeCursor({ id: employees[employees.length - 1].id });
      }
    } else {
      employees = SharedDirectoryService.listStaff();
    }

    // Enrich with employee code, department, QR, face/finger ID
    const enriched = employees.map((emp: any) => {
      const { salary, bonus, ...profile } = emp;
      return {
        ...(canReadPayroll ? { salary, bonus } : {}),
        ...profile,
        branch: normalizeBranchName(emp.branch),
        employee_code: emp.staff_code || null,
        department_id: emp.practice_areas || null,
        erp_account: emp.username || null
      };
    });

    if (limit !== null) {
      res.json({
        success: true,
        data: enriched,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      res.json({ success: true, data: enriched });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/employees", requirePermission("manageUsers"), async (req: any, res: any) => {
  try {
    const { username, name, role, title, branch, salary, bonus, phone, email, dob, gender, address, department, password } = req.body || {};
    const normalizedEmail = typeof email === "string" ? email.trim() : "";
    const normalizedName = typeof name === "string" ? name.trim() : "";
    const normalizedUsername = typeof username === "string" && username.trim()
      ? username.trim()
      : normalizedEmail.split("@")[0];
    if (!normalizedName || !normalizedEmail || !normalizedEmail.includes("@") || !normalizedUsername) {
      return res.status(400).json({ success: false, error: "Vui lòng nhập họ tên, email và tên đăng nhập hợp lệ." });
    }
    const passwordError = validatePassword(typeof password === "string" ? password : "");
    if (passwordError) {
      return res.status(400).json({ success: false, error: passwordError });
    }
    const actorRole = mapRoleToDb(req.user?.role || req.session?.user?.role || "");
    const actorPermissions = db.prepare("SELECT manageUsers, manageFinance FROM role_permissions WHERE role = ?").get(actorRole) as any;
    const requestedRole = mapRoleToDb(typeof role === "string" && role.trim() ? role : "lawyer");
    if (requestedRole === "admin" || (
      !canCreateElevatedHrRole(actorRole, actorPermissions) &&
      !isAllowedHrCreatedRole(requestedRole)
    )) {
      return res.status(403).json({ success: false, error: "Bạn không có quyền tạo tài khoản với vai trò này." });
    }
    const canSetSalary = canViewPayroll(actorRole, actorPermissions);
    const salaryValue = canSetSalary ? String(salary ?? "0") : "0";
    const bonusValue = canSetSalary ? String(bonus ?? "0") : "0";
    const staff_code = req.body.staff_code || `NV-${Math.floor(1000 + Math.random() * 9000)}`;
    const start_date = req.body.start_date || new Date().toISOString().split("T")[0];
    const contract_type = req.body.contract_type || "HĐLĐ 12-36 tháng";
    const normalizedBranch = typeof branch === "string" && branch.trim() ? normalizeBranchName(branch) : null;

    const stmt = db.prepare(`
      INSERT INTO users (username, password, name, role, title, staff_code, branch, start_date, contract_type, salary, bonus, phone, email, dob, gender, address, practice_areas, account_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INTERNAL')
    `);
    const info = stmt.run(
      normalizedUsername,
      bcrypt.hashSync(password, 12),
      normalizedName,
      requestedRole,
      title || "Luật sư",
      staff_code,
      normalizedBranch,
      start_date,
      contract_type,
      salaryValue,
      bonusValue,
      phone || null,
      normalizedEmail,
      dob || null,
      gender || null,
      address || null,
      department || null
    );

    const userId = Number(info.lastInsertRowid);
    await syncRowToFirestore("users", userId);
    try {
      const io = req.app.get("io");
      if (io) io.emit("users_updated");
    } catch (error) {
      console.error("[HRM] Failed to emit users_updated:", error);
    }
    res.json({ success: true, id: userId, staff_code });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   3. DEPARTMENTS & POSITIONS
   ========================================================================== */
router.get("/departments", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const depts = db.prepare("SELECT * FROM hr_departments").all();
    res.json({ success: true, data: depts });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/departments", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { department_name, manager_id, description } = req.body;
    const id = `DEPT-${Date.now()}`;
    db.prepare("INSERT INTO hr_departments (id, department_name, manager_id, description) VALUES (?, ?, ?, ?)").run(id, department_name, manager_id || "", description || "");
    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/positions", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const positions = db.prepare("SELECT * FROM hr_positions").all();
    res.json({ success: true, data: positions });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   4. SHIFTS MANAGEMENT
   ========================================================================== */
router.get("/shifts", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const shifts = db.prepare(`
      SELECT id, COALESCE(code, id) AS code, shift_name AS name, start_time, end_time,
        break_time, late_allowance, early_allowance, working_days, sort_order, 1 AS active
      FROM hr_shifts
      ORDER BY sort_order ASC, shift_name COLLATE NOCASE ASC
    `).all();
    res.json({ success: true, data: shifts });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/shifts/order", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.some((id: any) => typeof id !== "string")) {
      return res.status(400).json({ success: false, error: "Danh sách thứ tự ca không hợp lệ." });
    }
    const updateOrder = db.prepare("UPDATE hr_shifts SET sort_order = ? WHERE id = ?");
    db.transaction(() => ids.forEach((id: string, index: number) => updateOrder.run(index, id)))();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/shifts", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { name, code, start_time, end_time, break_time, sort_order } = req.body || {};
    if (!String(name || "").trim() || !String(code || "").trim() || !start_time || !end_time) {
      return res.status(400).json({ success: false, error: "Vui lòng nhập tên, mã và thời gian ca làm." });
    }
    const id = `SHIFT-${uuidv4()}`;
    db.prepare(`
      INSERT INTO hr_shifts (id, code, shift_name, start_time, end_time, break_time, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, String(code).trim(), String(name).trim(), start_time, end_time, break_time || "", Number(sort_order) || 0);
    res.status(201).json({ success: true, data: { id, code: String(code).trim(), name: String(name).trim(), start_time, end_time, break_time: break_time || "", active: true } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.put("/shifts/:id", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { name, code, start_time, end_time, break_time } = req.body || {};
    if (!String(name || "").trim() || !String(code || "").trim() || !start_time || !end_time) {
      return res.status(400).json({ success: false, error: "Vui lòng nhập tên, mã và thời gian ca làm." });
    }
    const result = db.prepare(`
      UPDATE hr_shifts SET code = ?, shift_name = ?, start_time = ?, end_time = ?, break_time = ?
      WHERE id = ?
    `).run(String(code).trim(), String(name).trim(), start_time, end_time, break_time || "", req.params.id);
    if (!result.changes) return res.status(404).json({ success: false, error: "Không tìm thấy ca làm việc." });
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.delete("/shifts/:id", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const result = db.prepare("DELETE FROM hr_shifts WHERE id = ?").run(req.params.id);
    if (!result.changes) return res.status(404).json({ success: false, error: "Không tìm thấy ca làm việc." });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   5. ATTENDANCE & TIMEKEEPING (Fingerprint, Face, QR, NFC, GPS, Mobile, AI)
   ========================================================================== */
router.get("/attendance", requireHrRead, (req: any, res: any) => {
  try {
    const { date, month, year, employee_id } = req.query;
    const user = req.user || req.session?.user;
    if (user?.id === undefined || user?.id === null) {
      return res.status(403).json({ success: false, error: "Không xác định được nhân viên đang đăng nhập." });
    }
    const canViewAll = canManageHrData(user);
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    let query = "SELECT a.*, u.name as employee_name, u.staff_code FROM hr_attendance a JOIN users u ON a.employee_id = CAST(u.id AS TEXT) WHERE 1=1";
    const params: any = {};

    if (date) {
      query += " AND a.date = :date";
      params.date = date;
    }
    if (month && year) {
      query += " AND a.date LIKE :monthPattern";
      params.monthPattern = `${year}-${String(month).padStart(2, '0')}%`;
    }
    if (canViewAll && employee_id) {
      query += " AND a.employee_id = :employee_id";
      params.employee_id = String(employee_id);
    } else if (!canViewAll) {
      query += " AND a.employee_id = :employee_id";
      params.employee_id = String(user.id);
    }

    if (limit !== null) {
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.date && cursor.id) {
          query += " AND (a.date < :cursorDate OR (a.date = :cursorDate AND a.id < :cursorId))";
          params.cursorDate = cursor.date;
          params.cursorId = cursor.id;
        }
      }

      query += " ORDER BY a.date DESC, a.id DESC LIMIT :limitPlusOne";
      params.limitPlusOne = limit + 1;

      const rows = db.prepare(query).all(params) as any[];
      const hasNextPage = rows.length > limit;
      const returnedRows = hasNextPage ? rows.slice(0, limit) : rows;

      let nextCursor: string | null = null;
      if (hasNextPage && returnedRows.length > 0) {
        const lastRow = returnedRows[returnedRows.length - 1];
        nextCursor = encodeCursor({ date: lastRow.date, id: lastRow.id });
      }

      res.json({
        success: true,
        data: returnedRows,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      query += " ORDER BY a.date DESC, a.check_in ASC";
      const rows = db.prepare(query).all(params);
      res.json({ success: true, data: rows });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/attendance/check-in-out", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { employee_id, date, time, method, gps, ip, device_id, photo, type } = req.body;
    const currentUser = req.user || req.session?.user;
    const currentUserId = currentUser?.id;
    if (currentUserId === undefined || currentUserId === null) {
      return res.status(403).json({ success: false, error: "Không xác định được nhân viên đang đăng nhập." });
    }
    const requestedEmployeeId = employee_id === undefined || employee_id === null ? String(currentUserId) : String(employee_id);
    const mappedRole = mapRoleToDb(currentUser.role);
    const permissions = db.prepare("SELECT manageUsers FROM role_permissions WHERE role = ?").get(mappedRole) as any;
    const canManageAttendanceForOthers = !!permissions?.manageUsers || mappedRole === 'admin';
    if (requestedEmployeeId !== String(currentUserId) && !canManageAttendanceForOthers) {
      return res.status(403).json({ success: false, error: "Chỉ được chấm công cho tài khoản đang đăng nhập." });
    }
    const today = date || new Date().toISOString().split("T")[0];
    const nowTime = time || new Date().toTimeString().split(" ")[0].substring(0, 5);
    const normalizedMethod = String(method || "Mobile App").trim().toUpperCase();

    const empIdStr = String(employee_id || "");
    if (!/^\d+$/.test(empIdStr)) {
      return res.status(400).json({ success: false, error: "Mã nhân viên không hợp lệ." });
    }
    if (type !== "check-in" && type !== "check-out") {
      return res.status(400).json({ success: false, error: "Loại thao tác chấm công không hợp lệ." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(nowTime)) {
      return res.status(400).json({ success: false, error: "Ngày hoặc giờ chấm công không hợp lệ." });
    }
    if (normalizedMethod === "GPS") {
      const coordinates = typeof gps === "string" ? gps.split(",").map(Number) : [];
      const [latitude, longitude] = coordinates;
      if (
        coordinates.length !== 2 ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 ||
        longitude < -180 || longitude > 180
      ) {
        return res.status(400).json({ success: false, error: "Tọa độ GPS hợp lệ là bắt buộc cho phương thức GPS." });
      }
    }
    const employee = db.prepare("SELECT id, role, account_type FROM users WHERE id = ?").get(empIdStr) as
      | { id: number; role?: string; account_type?: string }
      | undefined;
    if (!employee || getAccountType(employee) !== "INTERNAL") {
      return res.status(404).json({ success: false, error: "Không tìm thấy nhân viên nội bộ." });
    }
    const existing = db.prepare("SELECT * FROM hr_attendance WHERE employee_id = ? AND date = ?").get(empIdStr, today) as any;
    const action = resolveAttendanceAction(existing, type);
    if (!action) {
      return res.status(409).json({
        success: false,
        error: "Trạng thái chấm công không khớp với thao tác được chọn.",
      });
    }

    const aiWarning = "";

    if (action === "CHECK_IN") {
      const lateMins = nowTime > "08:00" ? Math.round((new Date(`1970-01-01T${nowTime}:00`).getTime() - new Date("1970-01-01T08:00:00").getTime()) / 60000) : 0;
      const id = `ATT-${Date.now()}`;
      db.prepare(`
        INSERT INTO hr_attendance (id, employee_id, date, check_in, working_hours, late_minutes, device_id, attendance_method, gps, ip, photo, status, ai_warning)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, empIdStr, today, nowTime, 0, Math.max(0, lateMins), device_id || "MOBILE-APP", normalizedMethod, gps || "", ip || req.ip, photo || "", "Present", aiWarning);

      res.json({ success: true, action: "CHECK_IN", time: nowTime, late_minutes: Math.max(0, lateMins), aiWarning });
    } else {
      // Calculate working hours
      let workingHours = 8;
      if (existing.check_in) {
        const inMs = new Date(`1970-01-01T${existing.check_in}:00`).getTime();
        const outMs = new Date(`1970-01-01T${nowTime}:00`).getTime();
        workingHours = Math.max(0, Math.round(((outMs - inMs) / 3600000) * 10) / 10);
      }
      const earlyLeave = nowTime < "17:00" ? Math.round((new Date("1970-01-01T17:00:00").getTime() - new Date(`1970-01-01T${nowTime}:00`).getTime()) / 60000) : 0;

      const result = db.prepare(`
        UPDATE hr_attendance 
        SET check_out = ?, working_hours = ?, early_leave = ?, ai_warning = COALESCE(ai_warning, '') || ?
        WHERE id = ? AND (check_out IS NULL OR check_out = '')
      `).run(nowTime, workingHours, Math.max(0, earlyLeave), aiWarning ? ` | ${aiWarning}` : "", existing.id);
      if (result.changes !== 1) {
        return res.status(409).json({
          success: false,
          error: "Bản ghi chấm công đã được cập nhật trước đó.",
        });
      }

      res.json({ success: true, action: "CHECK_OUT", time: nowTime, working_hours: workingHours, early_leave: Math.max(0, earlyLeave) });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   6. LEAVE REQUESTS & WORKFLOWS
   ========================================================================== */
router.get("/leave", requireHrRead, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    if (user?.id === undefined || user?.id === null) {
      return res.status(403).json({ success: false, error: "Không xác định được nhân viên đang đăng nhập." });
    }
    const canViewAll = canManageHrData(user);
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;
    const scope = buildLeaveReadScope(req.hrCanViewAll, req.query.employee_id);

    let query = `
      SELECT l.*, u.name as employee_name, u.staff_code, u.title 
      FROM hr_leave_requests l 
      JOIN users u ON l.employee_id = CAST(u.id AS TEXT)
      WHERE 1 = 1
    `;
    const params: any = { ...scope.params };
    const conditions = scope.clause ? [scope.clause] : [];

    if (limit !== null) {
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.startDate && cursor.id) {
          conditions.push("(l.start_date < :cursorStartDate OR (l.start_date = :cursorStartDate AND l.id < :cursorId))");
          params.cursorStartDate = cursor.startDate;
          params.cursorId = cursor.id;
        }
      }

      if (conditions.length) query += ` WHERE ${conditions.join(" AND ")}`;
      query += " ORDER BY l.start_date DESC, l.id DESC LIMIT :limitPlusOne";
      params.limitPlusOne = limit + 1;

      const rows = db.prepare(query).all(params) as any[];
      const hasNextPage = rows.length > limit;
      const returnedRows = hasNextPage ? rows.slice(0, limit) : rows;

      let nextCursor: string | null = null;
      if (hasNextPage && returnedRows.length > 0) {
        const lastRow = returnedRows[returnedRows.length - 1];
        nextCursor = encodeCursor({ startDate: lastRow.start_date, id: lastRow.id });
      }

      res.json({
        success: true,
        data: returnedRows,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      if (conditions.length) query += ` WHERE ${conditions.join(" AND ")}`;
      query += " ORDER BY l.start_date DESC, l.id DESC";
      const leaves = db.prepare(query).all(params);
      res.json({ success: true, data: leaves });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/leave", auth, requireInternalEmployee, (req: any, res: any) => {
  try {
    const { leave_type, start_date, end_date, reason, attachment } = req.body;
    const validationError = validateLeaveRequest({ leave_type, start_date, end_date, reason });
    if (validationError) {
      return res.status(400).json({ success: false, error: validationError });
    }

    const currentEmployeeId = String(req.user?.id ?? "");
    const requestedEmployeeId = String(req.body?.employee_id ?? currentEmployeeId).trim();
    if (!currentEmployeeId || !requestedEmployeeId) {
      return res.status(401).json({ success: false, error: "Không xác định được nhân sự gửi đơn." });
    }
    const role = mapRoleToDb(req.user?.role || "");
    const permissions = db.prepare("SELECT manageHR, manageUsers FROM role_permissions WHERE role = ?").get(role) as { manageHR?: number; manageUsers?: number } | undefined;
    const canSubmitForOthers = role === "admin" || Boolean(permissions?.manageHR || permissions?.manageUsers);
    if (requestedEmployeeId !== currentEmployeeId && !canSubmitForOthers) {
      return res.status(403).json({ success: false, error: "Bạn chỉ có thể gửi đơn nghỉ phép cho chính mình." });
    }
    const employee = db.prepare("SELECT id, role, account_type FROM users WHERE CAST(id AS TEXT) = ?").get(requestedEmployeeId) as
      | { id: number; role?: string; account_type?: string }
      | undefined;
    if (!employee || getAccountType(employee) !== "INTERNAL") {
      return res.status(404).json({ success: false, error: "Không tìm thấy nhân sự nội bộ được chọn." });
    }
    if (typeof attachment === "string" && attachment.length > 1_000_000) {
      return res.status(400).json({ success: false, error: "Tệp đính kèm vượt quá dung lượng cho phép." });
    }
    const id = `LEAVE-${uuidv4()}`;

    db.prepare(`
      INSERT INTO hr_leave_requests (id, employee_id, leave_type, start_date, end_date, reason, attachment, status, workflow_step)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, requestedEmployeeId, leave_type.trim(), start_date, end_date, reason || "", attachment || "", "Pending", 1);

    res.json({ success: true, id, message: "Đã gửi đơn xin nghỉ phép đến Trưởng phòng duyệt!" });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/leave/:id/approve", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { status } = req.body;
    if (status !== "Approved" && status !== "Rejected") {
      return res.status(400).json({ success: false, error: "Trạng thái phê duyệt không hợp lệ." });
    }
    const result = db.prepare(`
      UPDATE hr_leave_requests
      SET status = ?, approved_by = ?
      WHERE id = ? AND status IN ('Pending', 'Chờ duyệt')
    `).run(status, String(req.user?.name || req.user?.username || "HR"), req.params.id);
    if (result.changes === 0) {
      const existing = db.prepare("SELECT status FROM hr_leave_requests WHERE id = ?").get(req.params.id) as { status: string } | undefined;
      if (!existing) return res.status(404).json({ success: false, error: "Không tìm thấy đơn nghỉ phép." });
      return res.status(409).json({ success: false, error: "Đơn nghỉ phép đã được xử lý trước đó." });
    }
    res.json({ success: true, message: `Đơn nghỉ phép đã được ${status === "Approved" ? "phê duyệt" : "từ chối"}.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   7. BUSINESS TRIPS & OVERTIME
   ========================================================================== */
router.get("/business-trip", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    if (user?.id === undefined || user?.id === null) {
      return res.status(403).json({ success: false, error: "Không xác định được nhân viên đang đăng nhập." });
    }
    const canViewAll = canManageHrData(user);
    const trips = canViewAll
      ? db.prepare("SELECT t.*, u.name as employee_name FROM hr_business_trips t JOIN users u ON t.employee_id = CAST(u.id AS TEXT) ORDER BY t.start_date DESC").all()
      : db.prepare("SELECT t.*, u.name as employee_name FROM hr_business_trips t JOIN users u ON t.employee_id = CAST(u.id AS TEXT) WHERE t.employee_id = ? ORDER BY t.start_date DESC").all(String(user.id));
    res.json({ success: true, data: trips });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/business-trip", auth, requireInternalEmployee, (req: any, res: any) => {
  try {
    const { destination, start_date, end_date, budget, task_description } = req.body;
    const employeeId = req.user?.id ?? req.session?.user?.id;
    if (employeeId === undefined || employeeId === null) {
      return res.status(403).json({ success: false, error: "Không xác định được nhân viên đang đăng nhập." });
    }
    const empId = String(employeeId);
    const id = `TRIP-${Date.now()}`;
    db.prepare("INSERT INTO hr_business_trips (id, employee_id, destination, start_date, end_date, budget, task_description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(id, empId, destination, start_date, end_date, budget || 0, task_description || "", "Pending");
    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/overtime", requireHrRead, (req: any, res: any) => {
  try {
    const scope = req.hrCanViewAll ? "" : " WHERE o.employee_id = @employee_id";
    const ots = db.prepare(`SELECT o.*, u.name as employee_name FROM hr_overtimes o JOIN users u ON o.employee_id = CAST(u.id AS TEXT)${scope} ORDER BY o.date DESC`).all(req.hrCanViewAll ? {} : { employee_id: String(req.user.id) });
    res.json({ success: true, data: ots });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/overtime", auth, requireInternalEmployee, (req: any, res: any) => {
  try {
    const { date, ot_hours, multiplier, reason } = req.body;
    const employeeId = req.user?.id ?? req.session?.user?.id;
    if (employeeId === undefined || employeeId === null) {
      return res.status(403).json({ success: false, error: "Không xác định được nhân viên đang đăng nhập." });
    }
    const empId = String(employeeId);
    const id = `OT-${Date.now()}`;
    db.prepare("INSERT INTO hr_overtimes (id, employee_id, date, ot_hours, multiplier, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, empId, date || new Date().toISOString().split("T")[0], ot_hours || 2, multiplier || 1.5, reason || "Hồ sơ gấp", "Pending");
    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   8. PAYROLL, INSURANCE & TAXES
   ========================================================================== */
router.get("/payroll", requirePayrollRead, (req: any, res: any) => {
  try {
    const { month, year } = req.query;
    const now = new Date();
    const m = Number(month || now.getMonth() + 1);
    const y = Number(year || now.getFullYear());

    const scope = req.hrCanViewAll ? "" : " AND p.employee_id = @employee_id";
    const rows = db.prepare(`
      SELECT p.*, u.name as employee_name, u.staff_code, u.title, u.branch
      FROM hr_payrolls p
      JOIN users u ON p.employee_id = CAST(u.id AS TEXT)
      WHERE p.month = @month AND p.year = @year${scope}
      ORDER BY u.id ASC
    `).all(req.hrCanViewAll ? { month: m, year: y } : { month: m, year: y, employee_id: String(req.user.id) });

    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Import payroll list from Excel
router.post("/payroll/import", requireSystemPermission("manageFinance"), async (req: any, res: any) => {
  try {
    const { payrolls, month, year } = req.body;
    const now = new Date();
    const m = Number(month ?? now.getMonth() + 1);
    const y = Number(year ?? now.getFullYear());
    const validationError = validatePayrollImport(payrolls, m, y);
    if (validationError) {
      return res.status(400).json({ success: false, error: validationError });
    }

    const validatedPayrolls = payrolls as PayrollImportRow[];
    const employeeIds = [...new Set(validatedPayrolls.map(payroll => payroll.employee_id))];
    const existingEmployees = new Set(
      (db.prepare(`SELECT CAST(id AS TEXT) AS id FROM users WHERE CAST(id AS TEXT) IN (${employeeIds.map(() => "?").join(",")})`).all(...employeeIds) as Array<{ id: string }>)
        .map(employee => employee.id),
    );
    const unknownEmployeeId = employeeIds.find(employeeId => !existingEmployees.has(employeeId));
    if (unknownEmployeeId) {
      return res.status(400).json({ success: false, error: `Không tìm thấy nhân sự có mã ${unknownEmployeeId}.` });
    }

    const insertStmt = db.prepare(`
      INSERT OR REPLACE INTO hr_payrolls (id, employee_id, month, year, base_salary, allowance, insurance, tax, net_salary, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.transaction(() => {
      for (const p of validatedPayrolls) {
        const id = p.id || `PAY-${p.employee_id}-${m}-${y}`;
        insertStmt.run(
          id,
          String(p.employee_id),
          m,
          y,
          p.base_salary,
          p.allowance,
          p.insurance,
          p.tax,
          p.net_salary,
          p.status
        );
      }
    })();

    // Retrieve updated list
    const rows = db.prepare(`
      SELECT p.*, u.name as employee_name, u.staff_code, u.title, u.branch
      FROM hr_payrolls p
      JOIN users u ON p.employee_id = CAST(u.id AS TEXT)
      WHERE p.month = ? AND p.year = ?
      ORDER BY u.id ASC
    `).all(m, y);

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error("Payroll import error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   9. LAWYER & CONSULTANT KPI & PERFORMANCE (360 Degree Evaluation)
   ========================================================================== */
router.get("/kpi", requireHrRead, (req: any, res: any) => {
  try {
    const { month, year } = req.query;
    const m = Number(month || 7);
    const y = Number(year || 2026);

    const scope = req.hrCanViewAll ? "" : " AND p.employee_id = @employee_id";
    const kpis = db.prepare(`
      SELECT p.*, u.name as employee_name, u.title, u.role, u.practice_areas
      FROM hr_performances p
      JOIN users u ON p.employee_id = CAST(u.id AS TEXT)
      WHERE p.month = @month AND p.year = @year AND LOWER(COALESCE(u.role, '')) <> 'admin' AND LOWER(COALESCE(u.username, '')) <> 'admin'${scope}
    `).all(req.hrCanViewAll ? { month: m, year: y } : { month: m, year: y, employee_id: String(req.user.id) });

    if (kpis.length === 0) {
      return res.json({ success: true, data: [] });
    }

    res.json({ success: true, data: kpis });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/kpi", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const payload = req.body || {};
    const employeeId = String(payload.employee_id || "").trim();
    const month = Number(payload.month);
    const year = Number(payload.year);
    if (!employeeId || !Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000) {
      return res.status(400).json({ success: false, error: "Nhân sự, tháng hoặc năm đánh giá không hợp lệ." });
    }
    const scoreFields = ["kpi_score", "ai_score", "manager_score"];
    for (const field of scoreFields) {
      const value = Number(payload[field]);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        return res.status(400).json({ success: false, error: `${field} phải nằm trong khoảng 0 đến 100.` });
      }
    }
    const numericFields = ["billable_hours", "non_billable_hours", "court_time", "client_meetings"];
    for (const field of numericFields) {
      const value = Number(payload[field] ?? 0);
      if (!Number.isFinite(value) || value < 0) {
        return res.status(400).json({ success: false, error: `${field} không được âm.` });
      }
    }
    const total = Math.round((Number(payload.kpi_score) + Number(payload.ai_score) + Number(payload.manager_score)) / 3);
    const rank = total >= 92 ? "A+" : total >= 85 ? "A" : total >= 70 ? "B" : "C";
    const id = String(payload.id || `PERF-${employeeId}-${month}-${year}`);
    db.prepare(`
      INSERT INTO hr_performances (
        id, employee_id, month, year, kpi_score, ai_score, manager_score, total_score, rank,
        billable_hours, non_billable_hours, court_time, client_meetings
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        employee_id = excluded.employee_id, month = excluded.month, year = excluded.year,
        kpi_score = excluded.kpi_score, ai_score = excluded.ai_score, manager_score = excluded.manager_score,
        total_score = excluded.total_score, rank = excluded.rank, billable_hours = excluded.billable_hours,
        non_billable_hours = excluded.non_billable_hours, court_time = excluded.court_time,
        client_meetings = excluded.client_meetings
    `).run(
      id, employeeId, month, year, Number(payload.kpi_score), Number(payload.ai_score), Number(payload.manager_score), total, rank,
      Number(payload.billable_hours || 0), Number(payload.non_billable_hours || 0), Number(payload.court_time || 0), Number(payload.client_meetings || 0)
    );
    res.json({ success: true, data: { ...payload, id, employee_id: employeeId, month, year, total_score: total, rank } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.delete("/kpi/:id", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const result = db.prepare("DELETE FROM hr_performances WHERE id = ?").run(req.params.id);
    if (!result.changes) return res.status(404).json({ success: false, error: "Không tìm thấy đánh giá KPI." });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Import KPI / Evaluation from Excel
router.post("/kpi/import", requirePermission("manageUsers"), async (req: any, res: any) => {
  try {
    const { kpis, month, year } = req.body;
    const m = Number(month || 7);
    const y = Number(year || 2026);

    if (!Array.isArray(kpis)) {
      return res.status(400).json({ success: false, error: "Invalid KPIs data format" });
    }

    const insertStmt = db.prepare(`
      INSERT OR REPLACE INTO hr_performances (id, employee_id, month, year, kpi_score, ai_score, manager_score, total_score, rank, billable_hours, non_billable_hours, court_time, client_meetings)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.transaction(() => {
      for (const k of kpis) {
        const id = k.id || `PERF-${k.employee_id}-${m}-${y}`;
        insertStmt.run(
          id,
          String(k.employee_id),
          m,
          y,
          Number(k.kpi_score) || 0,
          Number(k.ai_score) || 0,
          Number(k.manager_score) || 0,
          Number(k.total_score) || 0,
          k.rank || "B",
          Number(k.billable_hours) || 0,
          30, // Default non-billable hours
          Number(k.court_time) || 0,
          Number(k.client_meetings) || 0
        );
      }
    })();

    // Retrieve updated KPI list
    const updatedKpis = db.prepare(`
      SELECT p.*, u.name as employee_name, u.title, u.role
      FROM hr_performances p
      JOIN users u ON p.employee_id = CAST(u.id AS TEXT)
      WHERE p.month = ? AND p.year = ? AND LOWER(COALESCE(u.role, '')) <> 'admin' AND LOWER(COALESCE(u.username, '')) <> 'admin'
    `).all(m, y);

    res.json({ success: true, data: updatedKpis });
  } catch (err: any) {
    console.error("KPI import error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   10. CONTRACTS, EQUIPMENT, TRAINING, RECRUITMENT
   ========================================================================== */
router.get("/insurance-events", requirePermission("manageUsers"), (_req: any, res: any) => {
  try {
    const events = db.prepare(`
      SELECT * FROM hr_insurance_events
      ORDER BY effective_date DESC, created_at DESC, id DESC
    `).all();
    res.json({ success: true, data: events });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/insurance-events", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { employee_id, event_type, effective_date, previous_base, new_base, note } = req.body || {};
    if (!HR_INSURANCE_EVENT_TYPES.includes(event_type)) {
      return res.status(400).json({ success: false, error: "Loại biến động BHXH không hợp lệ." });
    }
    const parsedEffectiveDate = typeof effective_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(effective_date)
      ? new Date(`${effective_date}T00:00:00Z`)
      : null;
    if (!parsedEffectiveDate || Number.isNaN(parsedEffectiveDate.getTime()) || parsedEffectiveDate.toISOString().slice(0, 10) !== effective_date) {
      return res.status(400).json({ success: false, error: "Ngày hiệu lực không hợp lệ." });
    }
    const parseBase = (value: unknown) => {
      if (value === undefined || value === null || value === "") return null;
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : NaN;
    };
    const previousBase = parseBase(previous_base);
    const newBase = parseBase(new_base);
    if (Number.isNaN(previousBase) || Number.isNaN(newBase)) {
      return res.status(400).json({ success: false, error: "Mức lương đóng BHXH phải là số không âm." });
    }
    if ((event_type === "insurance_join" && (newBase === null || newBase <= 0)) ||
      (event_type === "insurance_increase" && (previousBase === null || previousBase <= 0 || newBase === null || newBase <= previousBase)) ||
      (event_type === "insurance_decrease" && (previousBase === null || previousBase <= 0 || newBase === null || newBase <= 0 || newBase >= previousBase)) ||
      (event_type === "insurance_stop" && (previousBase === null || previousBase <= 0 || newBase !== 0))) {
      return res.status(400).json({ success: false, error: "Mức đóng trước/sau không phù hợp với loại biến động." });
    }

    const employee = db.prepare(`
      SELECT id, name, title, contract_type, start_date
      FROM users
      WHERE id = ? AND COALESCE(account_type, 'INTERNAL') = 'INTERNAL'
    `).get(employee_id) as any;
    if (!employee) return res.status(404).json({ success: false, error: "Không tìm thấy nhân sự nội bộ." });

    const id = uuidv4();
    const createdAt = new Date().toISOString();
    db.prepare(`
      INSERT INTO hr_insurance_events (
        id, employee_id, employee_name, event_type, effective_date, previous_base, new_base,
        contract_type, title, start_date, note, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, String(employee.id), employee.name, event_type, effective_date, previousBase, newBase,
      employee.contract_type || "", employee.title || "", employee.start_date || "",
      typeof note === "string" ? note.trim().slice(0, 500) : "", String(req.user?.id || ""), createdAt,
    );

    const event = db.prepare("SELECT * FROM hr_insurance_events WHERE id = ?").get(id);
    res.status(201).json({ success: true, data: event });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/contracts", requireHrRead, (req: any, res: any) => {
  try {
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    let query = "SELECT c.*, u.name as employee_name FROM hr_contracts c JOIN users u ON c.employee_id = CAST(u.id AS TEXT)";
    const params: any = {};
    if (!req.hrCanViewAll) {
      query += " WHERE c.employee_id = :employee_id";
      params.employee_id = String(req.user.id);
    }

    if (limit !== null) {
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.id) {
          query += `${query.includes(" WHERE ") ? " AND" : " WHERE"} c.id < :cursorId`;
          params.cursorId = cursor.id;
        }
      }

      query += " ORDER BY c.id DESC LIMIT :limitPlusOne";
      params.limitPlusOne = limit + 1;

      const rows = db.prepare(query).all(params) as any[];
      const hasNextPage = rows.length > limit;
      const returnedRows = hasNextPage ? rows.slice(0, limit) : rows;

      let nextCursor: string | null = null;
      if (hasNextPage && returnedRows.length > 0) {
        nextCursor = encodeCursor({ id: returnedRows[returnedRows.length - 1].id });
      }

      res.json({
        success: true,
        data: returnedRows,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      query += " ORDER BY c.id DESC";
      const contracts = db.prepare(query).all(params);
      res.json({ success: true, data: contracts });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/equipment", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const eq = db.prepare("SELECT e.*, u.name as employee_name FROM hr_equipment e JOIN users u ON e.employee_id = CAST(u.id AS TEXT)").all();
    res.json({ success: true, data: eq });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/training", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const tr = db.prepare("SELECT t.*, u.name as employee_name FROM hr_training t JOIN users u ON t.employee_id = CAST(u.id AS TEXT)").all();
    res.json({ success: true, data: tr });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/recruitment", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    let query = "SELECT * FROM hr_recruitment";
    const params: any = {};

    if (limit !== null) {
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.interviewDate && cursor.id) {
          query += " WHERE interview_date < :cursorInterviewDate OR (interview_date = :cursorInterviewDate AND id < :cursorId)";
          params.cursorInterviewDate = cursor.interviewDate;
          params.cursorId = cursor.id;
        }
      }

      query += " ORDER BY interview_date DESC, id DESC LIMIT :limitPlusOne";
      params.limitPlusOne = limit + 1;

      const rows = db.prepare(query).all(params) as any[];
      const hasNextPage = rows.length > limit;
      const returnedRows = hasNextPage ? rows.slice(0, limit) : rows;

      let nextCursor: string | null = null;
      if (hasNextPage && returnedRows.length > 0) {
        const lastRow = returnedRows[returnedRows.length - 1];
        nextCursor = encodeCursor({ interviewDate: lastRow.interview_date, id: lastRow.id });
      }

      res.json({
        success: true,
        data: returnedRows,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      query += " ORDER BY interview_date DESC, id DESC";
      const rec = db.prepare(query).all(params);
      res.json({ success: true, data: rec });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post("/recruitment", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { candidate_name, email, phone, position, cv_url, ai_score, ocr_summary, status, interview_date } = req.body || {};
    if (!String(candidate_name || "").trim() || !String(position || "").trim()) {
      return res.status(400).json({ success: false, error: "Vui lòng nhập tên ứng viên và vị trí ứng tuyển." });
    }
    const id = uuidv4();
    db.prepare(`
      INSERT INTO hr_recruitment (id, candidate_name, email, phone, position, cv_url, ai_score, ocr_summary, status, interview_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, String(candidate_name).trim(), email || "", phone || "", String(position).trim(), cv_url || "", Number(ai_score) || 0, ocr_summary || "", status || "New", interview_date || "");
    res.status(201).json({ success: true, data: { id, candidate_name, email, phone, position, cv_url, ai_score: Number(ai_score) || 0, ocr_summary, status: status || "New", interview_date } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/recruitment/:id", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const { candidate_name, email, phone, position, cv_url, ai_score, ocr_summary, status, interview_date } = req.body || {};
    if (!String(candidate_name || "").trim() || !String(position || "").trim()) {
      return res.status(400).json({ success: false, error: "Vui lòng nhập tên ứng viên và vị trí ứng tuyển." });
    }
    const result = db.prepare(`
      UPDATE hr_recruitment SET candidate_name = ?, email = ?, phone = ?, position = ?, cv_url = ?, ai_score = ?, ocr_summary = ?, status = ?, interview_date = ?
      WHERE id = ?
    `).run(String(candidate_name).trim(), email || "", phone || "", String(position).trim(), cv_url || "", Number(ai_score) || 0, ocr_summary || "", status || "New", interview_date || "", req.params.id);
    if (!result.changes) return res.status(404).json({ success: false, error: "Không tìm thấy hồ sơ ứng viên." });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete("/recruitment/:id", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const result = db.prepare("DELETE FROM hr_recruitment WHERE id = ?").run(req.params.id);
    if (!result.changes) return res.status(404).json({ success: false, error: "Không tìm thấy hồ sơ ứng viên." });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   11. AI HR ASSISTANT & CHATBOT
   ========================================================================== */
router.post("/ai-assistant", auth, requirePermission("manageUsers"), async (req: any, res: any) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ success: false, error: "Trống câu hỏi AI" });

    const q = question.toLowerCase();

    // Natural Language Queries handling
    if (q.includes("chưa chấm công") || q.includes("quên check")) {
      const today = new Date().toISOString().split("T")[0];
      const uncheck = db.prepare(`
        SELECT u.name, u.staff_code, u.title, u.branch 
        FROM users u 
        WHERE LOWER(COALESCE(u.role, '')) NOT IN ('client', 'customer', 'khách hàng', 'khach hang') AND u.id NOT IN (SELECT employee_id FROM hr_attendance WHERE date = ?)
      `).all(today);

      return res.json({
        success: true,
        answer: `Hôm nay (${today}) có ${uncheck.length} nhân sự chưa chấm công:`,
        data: uncheck
      });
    }

    if (q.includes("đi trễ") || q.includes("muộn")) {
      const lateStaff = db.prepare(`
        SELECT u.name, u.staff_code, COUNT(a.id) as late_count, SUM(a.late_minutes) as total_late_minutes
        FROM hr_attendance a
        JOIN users u ON a.employee_id = CAST(u.id AS TEXT)
        WHERE a.late_minutes > 0
        GROUP BY a.employee_id
        HAVING late_count >= 1
        ORDER BY late_count DESC
      `).all();

      return res.json({
        success: true,
        answer: `Thống kê danh sách nhân sự có lịch sử đi trễ trong tháng:`,
        data: lateStaff
      });
    }

    if (q.includes("hết hạn hợp đồng") || q.includes("sắp hết hợp đồng")) {
      const contracts = db.prepare(`
        SELECT c.*, u.name as employee_name, u.title 
        FROM hr_contracts c 
        JOIN users u ON c.employee_id = CAST(u.id AS TEXT)
        WHERE c.status = 'Active'
      `).all();

      return res.json({
        success: true,
        answer: `Danh sách các hợp đồng nhân sự đang trong thời hạn theo dõi:`,
        data: contracts
      });
    }

    const response = await generateConfiguredAiContent(
      `Câu hỏi: "${question}"`,
      {
        systemInstruction: "Bạn là trợ lý AI nhân sự của Legal OS (Hãng luật Ánh Dương). Hãy trả lời chuyên nghiệp, chính xác về nội quy, tính lương, KPI, phép năm và đánh giá hiệu suất. Không khẳng định quy định pháp luật nếu không có căn cứ chắc chắn.",
      },
    );
    return res.json({ success: true, answer: response.text });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ==========================================================================
   12. ORG CHART & WORKFLOW ENGINE
   ========================================================================== */
router.get("/org-chart", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const users = db.prepare(`
      SELECT id, name, username, role, account_type, title, practice_areas, branch, manager_id, avatar
      FROM users
      WHERE name IS NOT NULL AND TRIM(name) <> ''
      ORDER BY id ASC
    `).all() as any[];
    const derivedChart = deriveOrgChartFromUsers(users);

    if (derivedChart) {
      const chart = {
        ...derivedChart,
        name: derivedChart.name,
        title: derivedChart.title,
        children: derivedChart.children,
        source: "employee-manager",
      };
      return res.json({ success: true, data: chart });
    }

    return res.json({
      success: true,
      data: {
        id: "empty",
        name: "Ban Giám đốc",
        title: "Chưa có nhân sự nội bộ",
        department: "Chưa phân phòng",
        branch: "Chưa xác định",
        avatar: "",
        children: [],
        source: "empty",
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/org-chart", requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const chart = req.body?.chart;
    if (!chart || typeof chart.name !== "string" || typeof chart.title !== "string" || !Array.isArray(chart.children)) {
      return res.status(400).json({ success: false, error: "Cấu trúc sơ đồ tổ chức không hợp lệ." });
    }
    const serialized = JSON.stringify(chart);
    db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run("hr_org_chart", serialized);
    res.json({ success: true, data: chart });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

export default router;
