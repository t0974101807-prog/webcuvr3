import { Router } from "express";
import db from "../../db/database";
import { auth, getAccountType, requirePermission } from "../../middleware/auth";
import { mapRoleToDb } from "../../utils/role";
import { canViewPayroll } from "../../utils/hrPermissions";
import { buildCallAccessScope, CALL_MANAGEMENT_ROLES } from "../calls/calls.analytics";
import { requireInternalAccountAccess } from "../cases/auditLogAccess";
import {
  canExportDailyReport,
  getReportBusinessDate,
  getReportDateRange,
  isReportDate,
  isReportPeriod,
  toCsv,
  type ReportPeriod,
} from "./reportPeriods";

const router = Router();
const CSV_HEADERS: Record<string, string[]> = {
  payment: ["Ngày báo cáo", "Mã giao dịch", "Mã thanh toán", "Mã hồ sơ", "Số tiền", "Trạng thái", "Thời điểm giao dịch"],
  calls: ["Ngày báo cáo", "Mã cuộc gọi", "Chiều gọi", "Trạng thái", "Thời lượng (giây)", "Nhân sự", "Chi nhánh", "Số điện thoại"],
  payroll: ["Tháng", "Năm", "Mã nhân sự", "Nhân sự", "Chức danh", "Chi nhánh", "Lương gộp", "Thưởng", "Khấu trừ", "Thực lĩnh"],
  kpi: ["Loại dữ liệu", "Kỳ báo cáo", "Mã nhân sự", "Nhân sự", "Chi nhánh", "Trạng thái", "Giờ công", "Tăng ca", "Đi trễ (phút)", "Về sớm (phút)", "Điểm KPI", "Điểm AI", "Điểm quản lý", "Tổng điểm", "Xếp hạng", "Giờ tính phí", "Giờ không tính phí", "Giờ tại tòa", "Số buổi gặp khách"],
};

function getValidatedRange(req: any, res: any): { period: ReportPeriod; startDate: string; endDate: string } | null {
  const period = req.query.period;
  const date = req.query.date;
  if (!isReportPeriod(period) || !isReportDate(date)) {
    res.status(400).json({ error: "Kỳ báo cáo hoặc ngày báo cáo không hợp lệ." });
    return null;
  }
  const range = getReportDateRange(period, date);
  if (!range) {
    res.status(400).json({ error: "Không thể xác định khoảng thời gian báo cáo." });
    return null;
  }
  if (period === "day" && !canExportDailyReport(date)) {
    res.status(425).json({ error: "Báo cáo ngày hiện tại chỉ khả dụng sau 17:00 (giờ Việt Nam); ngày tương lai không thể xuất." });
    return null;
  }
  return { period, ...range };
}

function sendCsv(res: any, reportType: keyof typeof CSV_HEADERS, period: ReportPeriod, startDate: string, endDate: string, rows: Array<Record<string, unknown>>) {
  const filename = `${reportType}-${period}-${startDate}-${endDate}.csv`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(`\uFEFF${toCsv(rows, CSV_HEADERS[reportType])}`);
}

function inReportRange(value: unknown, startDate: string, endDate: string): string | null {
  const reportDate = getReportBusinessDate(value);
  return reportDate && reportDate >= startDate && reportDate <= endDate ? reportDate : null;
}

function canViewPayrollReport(user: any): boolean {
  if (getAccountType(user) !== "INTERNAL") return false;
  const role = mapRoleToDb(user?.role);
  const permissions = db.prepare("SELECT manageFinance, manageUsers FROM role_permissions WHERE role = ?").get(role) as
    | { manageFinance?: number; manageUsers?: number }
    | undefined;
  return canViewPayroll(role, permissions);
}

router.get("/payment/export", requirePermission("manageFinance"), (req: any, res: any) => {
  try {
    const range = getValidatedRange(req, res);
    if (!range) return;
    const transactions = db.prepare(`
      SELECT id, payment_ref, case_id, amount, transaction_time, status,
             transaction_id, transfer_content, reconciliation_notes
      FROM payment_transactions
      WHERE LOWER(COALESCE(status, '')) = 'matched'
        AND COALESCE(transaction_id, '') NOT LIKE 'SIM-%'
        AND UPPER(COALESCE(transfer_content, '')) NOT LIKE 'CHUYEN KHOAN THANH TOAN%'
        AND UPPER(COALESCE(transfer_content, '')) NOT LIKE 'CHUYEN KHOAN THANH TOAN MOT PHAN%'
        AND COALESCE(reconciliation_notes, '') <> 'Tự động đối chiếu thành công qua Banking Gateway'
      ORDER BY transaction_time ASC, id ASC
    `).all() as any[];
    const rows = transactions.flatMap((transaction) => {
      const reportDate = inReportRange(transaction.transaction_time, range.startDate, range.endDate);
      if (!reportDate) return [];
      return [{
        "Ngày báo cáo": reportDate,
        "Mã giao dịch": transaction.transaction_id || transaction.id,
        "Mã thanh toán": transaction.payment_ref || "",
        "Mã hồ sơ": transaction.case_id || "",
        "Số tiền": Number(transaction.amount) || 0,
        "Trạng thái": transaction.status || "",
        "Thời điểm giao dịch": transaction.transaction_time || "",
      }];
    });
    sendCsv(res, "payment", range.period, range.startDate, range.endDate, rows);
  } catch (error) {
    console.error("[Reports] Failed to export payment report:", error);
    res.status(500).json({ error: "Không thể xuất báo cáo thanh toán." });
  }
});

router.get("/calls/export", requirePermission("viewReports"), requireInternalAccountAccess, (req: any, res: any) => {
  try {
    const range = getValidatedRange(req, res);
    if (!range) return;
    const user = req.currentInternalUser;
    const role = mapRoleToDb(user.role);
    const access = buildCallAccessScope({ ...user, role });
    const calls = db.prepare(`SELECT * FROM voip_calls WHERE ${access.clause} ORDER BY timestamp ASC, id ASC`).all(...access.params) as any[];
    const canSeeFullCallDetails = CALL_MANAGEMENT_ROLES.has(role);
    const rows = calls.flatMap((call) => {
      const time = [call.timestamp, call.start_time, call.created_at].find((value) => getReportBusinessDate(value));
      const reportDate = inReportRange(time, range.startDate, range.endDate);
      if (!reportDate) return [];
      const phone = String(call.phone || call.phone_number || "");
      const maskedPhone = phone.length <= 6
        ? `${phone.slice(0, 1)}${"*".repeat(Math.max(1, phone.length - 2))}${phone.slice(-1)}`
        : `${phone.slice(0, 3)}${"*".repeat(phone.length - 6)}${phone.slice(-3)}`;
      return [{
        "Ngày báo cáo": reportDate,
        "Mã cuộc gọi": call.id || "",
        "Chiều gọi": call.direction || call.type || "",
        "Trạng thái": call.status || "",
        "Thời lượng (giây)": Number(call.duration) || 0,
        "Nhân sự": call.staffName || call.employee_id || "",
        "Chi nhánh": call.branch || call.office_id || "",
        "Số điện thoại": canSeeFullCallDetails
          ? phone
          : maskedPhone,
      }];
    });
    sendCsv(res, "calls", range.period, range.startDate, range.endDate, rows);
  } catch (error) {
    console.error("[Reports] Failed to export call report:", error);
    res.status(500).json({ error: "Không thể xuất báo cáo cuộc gọi." });
  }
});

router.get("/payroll/export", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    if (!canViewPayrollReport(user)) return res.status(403).json({ error: "Bạn không có quyền xuất báo cáo lương." });
    const range = getValidatedRange(req, res);
    if (!range) return;
    if (range.period === "day" || range.period === "week") {
      return res.status(422).json({ error: "Hệ thống chỉ lưu bảng lương đã chốt theo tháng; báo cáo ngày/tuần không thể suy diễn từ dữ liệu này." });
    }

    const payrolls = db.prepare(`
      SELECT p.*, u.name AS employee_name
      FROM monthly_payrolls p
      JOIN users u ON u.id = p.user_id
      WHERE (p.year > ? OR (p.year = ? AND p.month >= ?))
        AND (p.year < ? OR (p.year = ? AND p.month <= ?))
      ORDER BY p.year, p.month, u.name COLLATE NOCASE
    `).all(
      Number(range.startDate.slice(0, 4)),
      Number(range.startDate.slice(0, 4)),
      Number(range.startDate.slice(5, 7)),
      Number(range.endDate.slice(0, 4)),
      Number(range.endDate.slice(0, 4)),
      Number(range.endDate.slice(5, 7)),
    ) as any[];
    const rows = payrolls.map((payroll) => ({
      "Tháng": payroll.month,
      "Năm": payroll.year,
      "Mã nhân sự": payroll.staff_code || "",
      "Nhân sự": payroll.employee_name || "",
      "Chức danh": payroll.title || "",
      "Chi nhánh": payroll.branch || "",
      "Lương gộp": Number(payroll.gross) || 0,
      "Thưởng": Number(payroll.bonus) || 0,
      "Khấu trừ": (Number(payroll.violations) || 0) + (Number(payroll.insurance) || 0) + (Number(payroll.tax) || 0),
      "Thực lĩnh": Number(payroll.net) || 0,
    }));
    sendCsv(res, "payroll", range.period, range.startDate, range.endDate, rows);
  } catch (error) {
    console.error("[Reports] Failed to export payroll report:", error);
    res.status(500).json({ error: "Không thể xuất báo cáo lương." });
  }
});

router.get("/kpi/export", requirePermission("viewReports"), requireInternalAccountAccess, (req: any, res: any) => {
  try {
    const range = getValidatedRange(req, res);
    if (!range) return;
    const user = req.currentInternalUser;
    const role = mapRoleToDb(user.role);
    const permissions = db.prepare("SELECT viewAllRecords FROM role_permissions WHERE role = ?").get(role) as
      | { viewAllRecords?: number }
      | undefined;
    const canSeeAllStaff = role === "admin" || Boolean(permissions?.viewAllRecords);
    const params: unknown[] = [];
    const scopeConditions: string[] = [];
    let query = `
      SELECT a.*, u.name AS employee_name, u.staff_code, u.branch
      FROM hr_attendance a
      LEFT JOIN users u ON CAST(u.id AS TEXT) = a.employee_id
    `;
    if (!canSeeAllStaff && (role === "manager" || role === "head_of_department")) {
      const profile = db.prepare("SELECT branch FROM users WHERE id = ?").get(user.id) as { branch?: string } | undefined;
      if (profile?.branch) {
        scopeConditions.push("u.branch = ?");
        params.push(profile.branch);
      } else {
        scopeConditions.push("a.employee_id = ?");
        params.push(String(user.id));
      }
    } else if (!canSeeAllStaff) {
      scopeConditions.push("a.employee_id = ?");
      params.push(String(user.id));
    }
    if (scopeConditions.length) query += ` WHERE ${scopeConditions.join(" AND ")}`;
    query += " ORDER BY a.date ASC, a.employee_id ASC";
    const attendance = db.prepare(query).all(...params) as any[];
    let rows: Array<Record<string, unknown>>;
    if (range.period === "day" || range.period === "week") {
      rows = attendance.flatMap((entry) => {
        const eventTime = entry.check_in || entry.date;
        const reportDate = inReportRange(eventTime, range.startDate, range.endDate);
        if (!reportDate) return [];
        return [{
          "Loại dữ liệu": "Chấm công",
          "Kỳ báo cáo": reportDate,
          "Mã nhân sự": entry.staff_code || entry.employee_id || "",
          "Nhân sự": entry.employee_name || "",
          "Chi nhánh": entry.branch || "",
          "Trạng thái": entry.status || "",
          "Giờ công": Number(entry.working_hours) || 0,
          "Tăng ca": Number(entry.ot_hours) || 0,
          "Đi trễ (phút)": Number(entry.late_minutes) || 0,
          "Về sớm (phút)": Number(entry.early_leave) || 0,
          "Điểm KPI": "",
          "Điểm AI": "",
          "Điểm quản lý": "",
          "Tổng điểm": "",
          "Xếp hạng": "",
          "Giờ tính phí": "",
          "Giờ không tính phí": "",
          "Giờ tại tòa": "",
          "Số buổi gặp khách": "",
        }];
      });
    } else {
      const byEmployeeMonth = new Map<string, Record<string, any>>();
      for (const entry of attendance) {
        const reportDate = inReportRange(entry.check_in || entry.date, range.startDate, range.endDate);
        if (!reportDate) continue;
        const month = reportDate.slice(0, 7);
        const key = `${String(entry.employee_id)}|${month}`;
        const aggregate = byEmployeeMonth.get(key) || {
          employee_id: String(entry.employee_id),
          month,
          employee_name: entry.employee_name || "",
          staff_code: entry.staff_code || "",
          branch: entry.branch || "",
          attendance_days: 0,
          working_hours: 0,
          ot_hours: 0,
          late_minutes: 0,
          early_leave: 0,
        };
        aggregate.attendance_days += 1;
        aggregate.working_hours += Number(entry.working_hours) || 0;
        aggregate.ot_hours += Number(entry.ot_hours) || 0;
        aggregate.late_minutes += Number(entry.late_minutes) || 0;
        aggregate.early_leave += Number(entry.early_leave) || 0;
        byEmployeeMonth.set(key, aggregate);
      }

      const performanceParams: unknown[] = [];
      let performanceQuery = `
        SELECT p.*, u.name AS employee_name, u.staff_code, u.branch
        FROM hr_performances p
        LEFT JOIN users u ON CAST(u.id AS TEXT) = p.employee_id
      `;
      const performanceScope: string[] = [];
      if (!canSeeAllStaff && (role === "manager" || role === "head_of_department")) {
        const profile = db.prepare("SELECT branch FROM users WHERE id = ?").get(user.id) as { branch?: string } | undefined;
        if (profile?.branch) {
          performanceScope.push("u.branch = ?");
          performanceParams.push(profile.branch);
        } else {
          performanceScope.push("p.employee_id = ?");
          performanceParams.push(String(user.id));
        }
      } else if (!canSeeAllStaff) {
        performanceScope.push("p.employee_id = ?");
        performanceParams.push(String(user.id));
      }
      if (performanceScope.length) performanceQuery += ` WHERE ${performanceScope.join(" AND ")}`;
      const performanceRows = db.prepare(performanceQuery).all(...performanceParams) as any[];
      for (const performance of performanceRows) {
        const month = `${performance.year}-${String(performance.month).padStart(2, "0")}`;
        if (month < range.startDate.slice(0, 7) || month > range.endDate.slice(0, 7)) continue;
        const key = `${String(performance.employee_id)}|${month}`;
        const aggregate = byEmployeeMonth.get(key) || {
          employee_id: String(performance.employee_id),
          month,
          employee_name: performance.employee_name || "",
          staff_code: performance.staff_code || "",
          branch: performance.branch || "",
          attendance_days: 0,
          working_hours: 0,
          ot_hours: 0,
          late_minutes: 0,
          early_leave: 0,
        };
        Object.assign(aggregate, performance, {
          employee_name: performance.employee_name || aggregate.employee_name,
          staff_code: performance.staff_code || aggregate.staff_code,
          branch: performance.branch || aggregate.branch,
        });
        byEmployeeMonth.set(key, aggregate);
      }
      rows = Array.from(byEmployeeMonth.values())
        .sort((left, right) => left.month.localeCompare(right.month) || left.employee_name.localeCompare(right.employee_name))
        .map((item) => ({
          "Loại dữ liệu": "Hiệu suất tháng",
          "Kỳ báo cáo": item.month,
          "Mã nhân sự": item.staff_code || item.employee_id || "",
          "Nhân sự": item.employee_name || "",
          "Chi nhánh": item.branch || "",
          "Trạng thái": item.attendance_days ? `${item.attendance_days} ngày công` : "",
          "Giờ công": Number(item.working_hours) || 0,
          "Tăng ca": Number(item.ot_hours) || 0,
          "Đi trễ (phút)": Number(item.late_minutes) || 0,
          "Về sớm (phút)": Number(item.early_leave) || 0,
          "Điểm KPI": item.kpi_score ?? "",
          "Điểm AI": item.ai_score ?? "",
          "Điểm quản lý": item.manager_score ?? "",
          "Tổng điểm": item.total_score ?? "",
          "Xếp hạng": item.rank || "",
          "Giờ tính phí": item.billable_hours ?? "",
          "Giờ không tính phí": item.non_billable_hours ?? "",
          "Giờ tại tòa": item.court_time ?? "",
          "Số buổi gặp khách": item.client_meetings ?? "",
        }));
    }
    sendCsv(res, "kpi", range.period, range.startDate, range.endDate, rows);
  } catch (error) {
    console.error("[Reports] Failed to export KPI report:", error);
    res.status(500).json({ error: "Không thể xuất báo cáo chỉ số nhân sự." });
  }
});

export default router;
