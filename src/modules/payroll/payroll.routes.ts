import { Router } from "express";
import { auth, getAccountType, requirePermission } from "../../middleware/auth";
import db from "../../db/database";
import { createSystemMailer } from "../../services/systemMailTransport";
import { mapRoleToDb } from "../../utils/role";
import { canViewPayroll } from "../../utils/hrPermissions";
import { enrichUsersWithStaffCode } from "../../utils/staffCode";
import { normalizeBranchName } from "../../utils/branch";

const router = Router();
const canManageFinance = requirePermission("manageFinance");

function getInternalPayrollEmployee(employeeId: unknown) {
  const id = Number(employeeId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const employee = db.prepare("SELECT id, role, account_type, staff_code, title, branch, salary FROM users WHERE id = ?").get(id) as
    | { id: number; role?: string; account_type?: string; staff_code?: string; title?: string; branch?: string; salary?: string | number }
    | undefined;
  return employee && getAccountType(employee) === "INTERNAL" ? employee : null;
}

router.get("/staff-directory", canManageFinance, (req: any, res: any) => {
  try {
    const employees = db.prepare(`
      SELECT id, username, name, role, staff_code, branch, salary
      FROM users
      WHERE COALESCE(UPPER(account_type), 'INTERNAL') = 'INTERNAL'
        AND role NOT IN ('client', 'partner', 'user')
      ORDER BY name COLLATE NOCASE ASC
    `).all();
    res.json(employees);
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to load payroll staff" });
  }
});

for (const column of ["food_allowance", "gas_allowance", "phone_allowance", "other_benefits", "dependents", "working_days", "violations"]) {
  try { db.prepare(`ALTER TABLE hr_payrolls ADD COLUMN ${column} REAL DEFAULT 0`).run(); } catch { /* Existing installations already have the column. */ }
}

// Real-time synchronization middleware for payroll
router.use((req: any, res: any, next: any) => {
  const originalJson = res.json;
  res.json = function (data: any) {
    if (data && data.success && (req.method === "POST" || req.method === "PUT" || req.method === "DELETE")) {
      try {
        const io = req.app.get("io");
        if (io) {
          io.emit("payroll_updated");
          io.emit("finance_updated");
        }
      } catch (e) {}
    }
    return originalJson.call(this, data);
  };
  next();
});

router.post("/monthly-payrolls", canManageFinance, (req: any, res: any) => {
  const { user_id, month, year, staff_code, title, branch, working_days, dependents, gross, insurance, tax, food_allowance, gas_allowance, phone_allowance, other_benefits, violations, total_salary } = req.body;
  const userProfile = getInternalPayrollEmployee(user_id);
  if (!userProfile) {
    return res.status(422).json({ success: false, error: "Chỉ có thể lập bảng lương cho nhân sự nội bộ." });
  }
  const canonicalBranch = normalizeBranchName(userProfile?.branch || branch);
  
  // Always synchronize bonus from evaluations table (only for personnel/individual rewards)
  const sumBonus = (db.prepare(`SELECT SUM(bonus_amount) as s FROM evaluations WHERE user_id=? AND month=? AND year=? AND target_type='personnel'`).get(user_id, month, year) as any)?.s || 0;
  
  // Recalculate net salary to ensure it's correct
  const net = (total_salary || 0) + (other_benefits || 0) + sumBonus - (violations || 0) - (insurance || 0) - (tax || 0);

  const existing = db.prepare(`SELECT id FROM monthly_payrolls WHERE user_id=? AND month=? AND year=?`).get(user_id, month, year);
  if (existing) {
    db.prepare(`UPDATE monthly_payrolls SET staff_code=?, title=?, branch=?, working_days=?, dependents=?, gross=?, insurance=?, tax=?, net=?, food_allowance=?, gas_allowance=?, phone_allowance=?, other_benefits=?, bonus=?, violations=?, total_salary=? WHERE id=?`).run(
      staff_code, title, branch, working_days, dependents, gross, insurance, tax, net, food_allowance, gas_allowance, phone_allowance, other_benefits, sumBonus, violations, total_salary, (existing as any).id
    );
  } else {
    db.prepare(`INSERT INTO monthly_payrolls (user_id, month, year, staff_code, title, branch, working_days, dependents, gross, insurance, tax, net, food_allowance, gas_allowance, phone_allowance, other_benefits, bonus, violations, total_salary) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      user_id, month, year, staff_code, title, branch, working_days, dependents, gross, insurance, tax, net, food_allowance, gas_allowance, phone_allowance, other_benefits, sumBonus, violations, total_salary
    );
  }
  res.json({ success: true });
});

const parseSalaryNumber = (val: any): number => {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return val;
  const str = String(val).replace(/[^0-9]/g, '');
  return Number(str) || 0;
};

const calculatePayrollTaxes = (gross: number, dependents: number) => {
  const baseSalary = 2340000;
  const regionMinWage = 4960000;
  const bhxh_bhyt_cap = baseSalary * 20;
  const bhtn_cap = regionMinWage * 20;

  const bhxh_bhyt =
      Math.min(gross, bhxh_bhyt_cap) * 0.08 +
      Math.min(gross, bhxh_bhyt_cap) * 0.015; // 8% BHXH + 1.5% BHYT
  const bhtn = Math.min(gross, bhtn_cap) * 0.01; // 1% BHTN
  const insurance = Math.round(bhxh_bhyt + bhtn);

  const personalDeduction = 15500000;
  const dependentDeduction = 6200000 * dependents;

  const taxableIncome =
      gross - insurance - personalDeduction - dependentDeduction;
  let tax = 0;

  if (taxableIncome > 0) {
    if (taxableIncome <= 10000000) {
      tax = taxableIncome * 0.05;
    } else if (taxableIncome <= 30000000) {
      tax = taxableIncome * 0.1 - 500000;
    } else if (taxableIncome <= 50000000) {
      tax = taxableIncome * 0.2 - 3500000;
    } else if (taxableIncome <= 100000000) {
      tax = taxableIncome * 0.3 - 9500000;
    } else {
      tax = taxableIncome * 0.35 - 14500000;
    }
  }

  return { insurance, tax: Math.round(tax) };
};

const upsertHrPayroll = (payload: any) => {
  const userId = String(payload.employee_id);
  const month = Number(payload.month);
  const year = Number(payload.year);
  const user = getInternalPayrollEmployee(userId);
  if (!user) throw new Error("Không tìm thấy nhân sự nội bộ.");

  const gross = parseSalaryNumber(payload.base_salary ?? payload.gross ?? user.salary);
  const allowance = parseSalaryNumber(payload.allowance);
  const foodAllowance = parseSalaryNumber(payload.food_allowance);
  const gasAllowance = parseSalaryNumber(payload.gas_allowance);
  const phoneAllowance = parseSalaryNumber(payload.phone_allowance);
  const componentAllowance = foodAllowance + gasAllowance + phoneAllowance;
  const normalizedAllowance = payload.allowance_is_detail_split
    ? allowance + componentAllowance
    : allowance || componentAllowance;
  const dependents = Math.max(0, Number(payload.dependents) || 0);
  const workingDays = Number(payload.working_days) || 26;
  const insurance = calculatePayrollTaxes(gross, dependents).insurance;
  const tax = calculatePayrollTaxes(gross, dependents).tax;
  const totalSalary = gross + normalizedAllowance;
  const bonus = parseSalaryNumber(payload.bonus);
  const violations = parseSalaryNumber(payload.violations);
  const otherBenefits = parseSalaryNumber(payload.other_benefits);
  const netSalary = totalSalary + otherBenefits + bonus - violations - insurance - tax;
  const id = payload.id || `PAY-${userId}-${month}-${year}`;

  db.prepare(`
    INSERT INTO hr_payrolls (id, employee_id, month, year, base_salary, allowance, food_allowance, gas_allowance, phone_allowance, other_benefits, dependents, working_days, bonus, violations, insurance, tax, net_salary, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      base_salary=excluded.base_salary, allowance=excluded.allowance, food_allowance=excluded.food_allowance,
      gas_allowance=excluded.gas_allowance, phone_allowance=excluded.phone_allowance, other_benefits=excluded.other_benefits,
      dependents=excluded.dependents, working_days=excluded.working_days, bonus=excluded.bonus, violations=excluded.violations,
      insurance=excluded.insurance, tax=excluded.tax, net_salary=excluded.net_salary,
      status=excluded.status
  `).run(id, userId, month, year, gross, normalizedAllowance, foodAllowance, gasAllowance, phoneAllowance, otherBenefits, dependents, workingDays, bonus, violations, insurance, tax, netSalary, payload.status || "Approved");

  return {
    id, employee_id: userId, month, year, base_salary: gross, allowance: normalizedAllowance,
    food_allowance: foodAllowance, gas_allowance: gasAllowance, phone_allowance: phoneAllowance,
    other_benefits: otherBenefits, dependents, working_days: workingDays, bonus, violations,
    insurance, tax, net_salary: netSalary, status: payload.status || "Approved"
  };
};

router.post("/payroll/upsert", canManageFinance, (req: any, res: any) => {
  try {
    const payroll = upsertHrPayroll(req.body);
    res.json({ success: true, data: payroll });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || "Không thể lưu bảng lương." });
  }
});

router.put("/payroll/:id", canManageFinance, (req: any, res: any) => {
  try {
    const payroll = upsertHrPayroll({ ...req.body, id: req.params.id });
    res.json({ success: true, data: payroll });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || "Không thể cập nhật bảng lương." });
  }
});

router.get("/monthly-payrolls", auth, (req: any, res: any) => {
  const { month, year } = req.query;
  const user = req.session.user;
  if (getAccountType(user) !== "INTERNAL") {
    return res.status(403).json({ success: false, error: "Chỉ tài khoản nội bộ được xem bảng lương." });
  }
  
  const mappedRole = mapRoleToDb(user.role);
  const p = db.prepare(`SELECT manageFinance, manageUsers FROM role_permissions WHERE role=?`).get(mappedRole) as any;
  const hasAccess = canViewPayroll(mappedRole, p);

  let dbPayrolls: any[];
  if (hasAccess) {
    dbPayrolls = db.prepare(`
      SELECT p.*, u.name as user_name, u.email as user_email
      FROM monthly_payrolls p 
      JOIN users u ON p.user_id = u.id
      WHERE p.month = ? AND p.year = ?
    `).all(month, year);
  } else {
    dbPayrolls = db.prepare(`
      SELECT p.*, u.name as user_name, u.email as user_email
      FROM monthly_payrolls p 
      JOIN users u ON p.user_id = u.id
      WHERE p.month = ? AND p.year = ? AND p.user_id = ?
    `).all(month, year, user.id);
  }
  
  // Fetch all users to obtain latest profiles & computed staff codes
  const allUsers = db.prepare(`SELECT id, name, role, title, branch, salary, email, account_type FROM users`).all() as Array<Record<string, any>>;
  const enrichedUsers = enrichUsersWithStaffCode(allUsers.filter(user => getAccountType(user) === "INTERNAL"));

  const targetUsers = enrichedUsers.filter(u => {
    if (mapRoleToDb(u.role) === "user") return false;
    if (hasAccess) return true;
    return u.id === user.id;
  });

  const results: any[] = [];
  const userById = new Map(enrichedUsers.map((employee) => [employee.id, employee]));
  
  for (const u of targetUsers) {
    const existing = dbPayrolls.find(p => p.user_id === u.id);
    const sumBonus = (db.prepare(`SELECT SUM(bonus_amount) as s FROM evaluations WHERE user_id=? AND month=? AND year=? AND target_type='personnel'`).get(u.id, month, year) as any)?.s || 0;
    
    if (existing) {
      existing.is_virtual = false;
      const currentEmployee = userById.get(existing.user_id);
      existing.user_name = currentEmployee?.name || u.name;
      existing.user_email = currentEmployee?.email || "";
      results.push(existing);
    } else {
      const grossVal = parseSalaryNumber(u.salary) || 0;
      const calcs = calculatePayrollTaxes(grossVal, 0);
      const totalSalary = grossVal;
      const netVal = totalSalary + sumBonus - calcs.insurance - calcs.tax;
      
      const defaultP = {
        id: -u.id,
        is_virtual: true,
        user_id: u.id,
        month: Number(month),
        year: Number(year),
        staff_code: u.staff_code,
        title: u.title || u.role,
        branch: u.branch || "",
        user_email: u.email || "",
        working_days: 26,
        dependents: 0,
        gross: grossVal,
        insurance: calcs.insurance,
        tax: calcs.tax,
        net: netVal,
        food_allowance: 0,
        gas_allowance: 0,
        phone_allowance: 0,
        other_benefits: 0,
        bonus: sumBonus,
        violations: 0,
        total_salary: totalSalary,
        user_name: u.name,
        synced_bonus: sumBonus
      };
      
      results.push(defaultP);
    }
  }

  // Sort by staff_code suffix ascending
  results.sort((a, b) => {
    const numA = Number((a.staff_code || "").match(/\d+$/)?.[0] || 999);
    const numB = Number((b.staff_code || "").match(/\d+$/)?.[0] || 999);
    return numA - numB;
  });

  res.json(results);
});

router.post("/monthly-payrolls/:id/email", canManageFinance, async (req: any, res: any) => {
  const payrollId = Number(req.params.id);
  if (!Number.isSafeInteger(payrollId) || payrollId <= 0) {
    return res.status(400).json({ success: false, error: "Mã phiếu lương không hợp lệ." });
  }

  const pdfBase64 = req.body?.pdfBase64;
  if (
    typeof pdfBase64 !== "string"
    || pdfBase64.length > 8_000_000
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(pdfBase64)
  ) {
    return res.status(422).json({ success: false, error: "Tệp PDF không hợp lệ hoặc vượt quá dung lượng cho phép." });
  }
  const pdfBuffer = Buffer.from(pdfBase64, "base64");
  if (
    pdfBuffer.length < 5
    || pdfBuffer.length > 6_000_000
    || pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-"
    || pdfBuffer.toString("base64").replace(/=+$/, "") !== pdfBase64.replace(/=+$/, "")
  ) {
    return res.status(422).json({ success: false, error: "Tệp đính kèm phải là PDF hợp lệ." });
  }

  const payroll = db.prepare(`
    SELECT p.*, u.name AS user_name, u.email AS user_email,
           u.account_type, u.role
    FROM monthly_payrolls p
    JOIN users u ON u.id = p.user_id
    WHERE p.id = ?
  `).get(payrollId) as any;
  if (!payroll || getAccountType(payroll) !== "INTERNAL") {
    return res.status(404).json({ success: false, error: "Không tìm thấy phiếu lương đã lưu." });
  }

  const recipient = String(payroll.user_email || "").trim();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(recipient)) {
    return res.status(422).json({ success: false, error: "Nhân sự chưa có địa chỉ email hợp lệ trong hồ sơ." });
  }

  const systemMailer = createSystemMailer();
  if (!systemMailer) {
    return res.status(503).json({ success: false, error: "Chưa cấu hình SMTP để gửi phiếu lương." });
  }
  const { mailer, from } = systemMailer;
  const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] || character);
  const salaryLines: Array<[string, number]> = [
    ["Lương cơ bản", payroll.gross],
    ["Phụ cấp ăn trưa", payroll.food_allowance],
    ["Phụ cấp xăng xe", payroll.gas_allowance],
    ["Phụ cấp điện thoại", payroll.phone_allowance],
    ["Phúc lợi khác", payroll.other_benefits],
    ["Thưởng", payroll.bonus],
    ["Vi phạm / khấu trừ", payroll.violations],
    ["Bảo hiểm", payroll.insurance],
    ["Thuế TNCN", payroll.tax],
    ["Tổng lương", payroll.total_salary],
    ["Thực nhận", payroll.net],
  ];
  const formatMoney = (value: number) => `${Number(value || 0).toLocaleString("vi-VN")} ₫`;
  const salaryRows = salaryLines.map(([label, amount]) => `
    <tr>
      <td style="padding:10px;border-bottom:1px solid #e2e8f0">${label}</td>
      <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right">${formatMoney(amount)}</td>
    </tr>
  `).join("");
  try {
    await mailer.sendMail({
      from,
      to: recipient,
      subject: `Phiếu lương ${payroll.month}/${payroll.year}`,
      text: [
        `Kính gửi ${payroll.user_name || "Anh/Chị"},`,
        `Phiếu lương kỳ ${payroll.month}/${payroll.year}:`,
        ...salaryLines.map(([label, amount]) => `${label}: ${formatMoney(amount)}`),
        "",
        "Ánh Dương Law Firm",
      ].join("\n"),
      html: `
        <div style="font-family:Arial,sans-serif;color:#172033;max-width:680px;margin:auto">
          <h2 style="color:#1d4ed8">Phiếu lương ${payroll.month}/${payroll.year}</h2>
          <p>Kính gửi <strong>${escapeHtml(payroll.user_name || "Anh/Chị")}</strong> (${escapeHtml(payroll.staff_code || "")}),</p>
          <p>Kỳ lương: ${payroll.month}/${payroll.year} · Ngày công: ${escapeHtml(payroll.working_days ?? 0)}</p>
          <table style="width:100%;border-collapse:collapse">${salaryRows}</table>
          <p style="color:#64748b;font-size:12px;margin-top:24px">Phiếu lương được gửi từ số liệu đã lưu trong hệ thống.</p>
        </div>
      `,
      attachments: [{
        filename: `Payslip_${payroll.month}_${payroll.year}.pdf`,
        content: pdfBuffer,
        contentType: "application/pdf",
      }],
    });
    return res.json({ success: true });
  } catch (error) {
    console.error("[Payroll] Payslip email delivery failed.", error);
    return res.status(502).json({ success: false, error: "Không gửi được email phiếu lương. Vui lòng thử lại sau." });
  } finally {
    mailer.close();
  }
});

router.delete("/monthly-payrolls/:id", canManageFinance, (req: any, res: any) => {
  db.prepare(`DELETE FROM monthly_payrolls WHERE id=?`).run(req.params.id);
  res.json({ success: true });
});

router.post("/evaluations", canManageFinance, (req: any, res: any) => {
  const { id, user_id, month, year, rating, bonus_amount, notes, target_type, target_name } = req.body;
  
  const tType = target_type || "personnel";
  const tName = target_name || null;
  const uId = tType === "personnel" ? user_id : null;
  if (tType === "personnel" && !getInternalPayrollEmployee(uId)) {
    return res.status(422).json({ success: false, error: "Đánh giá nhân sự chỉ áp dụng cho tài khoản nội bộ." });
  }

  if (id) {
    db.prepare(`UPDATE evaluations SET user_id=?, target_type=?, target_name=?, rating=?, bonus_amount=?, notes=? WHERE id=?`).run(
      uId, tType, tName, rating, bonus_amount, notes, id
    );
  } else {
    db.prepare(`INSERT INTO evaluations (user_id, month, year, rating, bonus_amount, notes, target_type, target_name) VALUES (?,?,?,?,?,?,?,?)`).run(
      uId, month, year, rating, bonus_amount, notes, tType, tName
    );
  }

  res.json({ success: true });
});

router.get("/evaluations", auth, (req: any, res: any) => {
  const { month, year } = req.query;
  const user = req.session.user;
  if (getAccountType(user) !== "INTERNAL") {
    return res.status(403).json({ success: false, error: "Chỉ tài khoản nội bộ được xem đánh giá nhân sự." });
  }

  const mappedRole = mapRoleToDb(user.role);
  const p = db.prepare(`SELECT manageFinance, manageUsers FROM role_permissions WHERE role=?`).get(mappedRole) as any;
  const hasAccess = canViewPayroll(mappedRole, p);
  const internalUserIds = new Set(
    (db.prepare("SELECT id, role, account_type FROM users").all() as Array<Record<string, unknown>>)
      .filter(employee => getAccountType(employee) === "INTERNAL")
      .map(employee => String(employee.id)),
  );

  let evaluations: any[];
  if (hasAccess) {
    evaluations = db.prepare(`
      SELECT e.*, u.name as user_name, u.staff_code, u.title, u.branch 
      FROM evaluations e 
      LEFT JOIN users u ON e.user_id = u.id
      WHERE e.month = ? AND e.year = ?
    `).all(month, year);
  } else {
    evaluations = db.prepare(`
      SELECT e.*, u.name as user_name, u.staff_code, u.title, u.branch 
      FROM evaluations e 
      LEFT JOIN users u ON e.user_id = u.id
      WHERE e.month = ? AND e.year = ? AND (e.user_id = ? OR e.target_type != 'personnel')
    `).all(month, year, user.id);
  }
  evaluations = evaluations.filter(evaluation =>
    evaluation.target_type !== "personnel" || internalUserIds.has(String(evaluation.user_id)),
  );
  
  // Fetch latest profiles and dynamic codes to keep evaluations consistent
  const allUsers = db.prepare(`SELECT id, name, role, title, branch, account_type FROM users`).all() as Array<Record<string, any>>;
  const enrichedUsers = enrichUsersWithStaffCode(allUsers.filter(user => getAccountType(user) === "INTERNAL"));

  const targetUsers = enrichedUsers.filter(u => {
    if (mapRoleToDb(u.role) === "user") return false;
    if (hasAccess) return true;
    return u.id === user.id;
  });

  const results: any[] = [];
  for (const u of targetUsers) {
    const existing = evaluations.find(ev => ev.user_id === u.id && ev.target_type === 'personnel');
    if (existing) {
      existing.is_virtual = false;
      existing.staff_code = u.staff_code;
      existing.user_name = u.name;
      existing.title = u.title || u.role;
      existing.branch = u.branch || "";
      results.push(existing);
    } else {
      results.push({
        id: -u.id, // negative ID to indicate virtual row
        is_virtual: true,
        user_id: u.id,
        month: Number(month),
        year: Number(year),
        rating: "-",
        bonus_amount: 0,
        notes: "",
        target_type: "personnel",
        target_name: null,
        staff_code: u.staff_code,
        user_name: u.name,
        title: u.title || u.role,
        branch: u.branch || ""
      });
    }
  }

  // Include non-personnel evaluations (e.g. department/team rewards)
  const groupEvals = evaluations.filter(ev => ev.target_type !== 'personnel');
  
  // Sort the personnel ones by staff_code suffix
  results.sort((a, b) => {
    const numA = Number((a.staff_code || "").match(/\d+$/)?.[0] || 999);
    const numB = Number((b.staff_code || "").match(/\d+$/)?.[0] || 999);
    return numA - numB;
  });
  
  const finalResults = [...results, ...groupEvals];
  res.json(finalResults);
});

router.delete("/evaluations/:id", canManageFinance, (req: any, res: any) => {
  db.prepare(`DELETE FROM evaluations WHERE id=?`).run(req.params.id);

  res.json({ success: true });
});

// Helper to sync QC records with Evaluations & Payrolls
export function syncQcAndPayroll(userId: number, month: number, year: number) {
  try {
    // 1. Fetch user info
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
    if (!user) return;

    // 2. Fetch all QC records for this user in this month and year
    const records = db.prepare(`
      SELECT r.*, rule.type, rule.points_effect, rule.money_effect 
      FROM qc_records r
      JOIN qc_rules rule ON r.rule_code = rule.code
      WHERE r.user_id = ? AND r.month = ? AND r.year = ?
    `).all(userId, month, year) as any[];

    let totalViolationsFines = 0;
    let totalBonusesGains = 0;
    let totalPoints = 100;

    for (const r of records) {
      if (r.type === 'violation') {
        totalViolationsFines += Math.abs(r.money_effect || 0);
        totalPoints += (r.points_effect || 0);
      } else if (r.type === 'bonus') {
        totalBonusesGains += Math.abs(r.money_effect || 0);
        totalPoints += (r.points_effect || 0);
      }
    }

    if (totalPoints < 0) totalPoints = 0;
    if (totalPoints > 120) totalPoints = 120;

    // Determine Rating
    let rating = 'B';
    if (totalPoints >= 95) rating = 'A';
    else if (totalPoints >= 80) rating = 'B';
    else if (totalPoints >= 60) rating = 'C';
    else rating = 'D';

    // 3. Upsert evaluation record
    const existingEval = db.prepare(`
      SELECT id FROM evaluations 
      WHERE user_id = ? AND month = ? AND year = ? AND target_type = 'personnel'
    `).get(userId, month, year) as any;

    const evaluationNotes = `Hệ thống tự động xếp loại từ điểm thi đua: ${totalPoints} điểm. (Trừ lỗi: -${100 - totalPoints + (totalPoints > 100 ? totalPoints - 100 : 0)}đ)`;

    if (existingEval) {
      db.prepare(`
        UPDATE evaluations 
        SET rating = ?, bonus_amount = ?, notes = ?
        WHERE id = ?
      `).run(rating, totalBonusesGains, evaluationNotes, existingEval.id);
    } else {
      db.prepare(`
        INSERT INTO evaluations (user_id, month, year, rating, bonus_amount, notes, target_type, target_name)
        VALUES (?, ?, ?, ?, ?, ?, 'personnel', NULL)
      `).run(userId, month, year, rating, totalBonusesGains, evaluationNotes);
    }

    // 4. Fetch updated total bonus from all evaluations
    const sumBonus = (db.prepare(`
      SELECT SUM(bonus_amount) as s 
      FROM evaluations 
      WHERE user_id = ? AND month = ? AND year = ? AND target_type = 'personnel'
    `).get(userId, month, year) as any)?.s || 0;

    // 5. Upsert monthly payroll record
    const payroll = db.prepare(`
      SELECT * FROM monthly_payrolls 
      WHERE user_id = ? AND month = ? AND year = ?
    `).get(userId, month, year) as any;

    const gross = payroll ? Number(payroll.gross) || 0 : parseSalaryNumber(user.salary) || 0;
    const staffCode = payroll?.staff_code || user.staff_code || "";
    const title = payroll?.title || user.title || user.role || "";
    const branch = payroll?.branch || user.branch || "";
    const dependents = payroll ? (payroll.dependents || 0) : 0;
    const food = payroll ? (payroll.food_allowance || 0) : 0;
    const gas = payroll ? (payroll.gas_allowance || 0) : 0;
    const phone = payroll ? (payroll.phone_allowance || 0) : 0;
    const otherBenefits = payroll ? (payroll.other_benefits || 0) : 0;

    const calcs = payroll
      ? { insurance: Number(payroll.insurance) || 0, tax: Number(payroll.tax) || 0 }
      : calculatePayrollTaxes(gross, dependents);
    const totalSalary = gross + food + gas + phone;
    const net = totalSalary + otherBenefits + sumBonus - totalViolationsFines - calcs.insurance - calcs.tax;

    if (!payroll) {
      db.prepare(`
        INSERT INTO monthly_payrolls (
          user_id, month, year, staff_code, title, branch, working_days, dependents, 
          gross, insurance, tax, net, food_allowance, gas_allowance, phone_allowance, 
          other_benefits, bonus, violations, total_salary
        ) VALUES (?, ?, ?, ?, ?, ?, 26, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userId, month, year, staffCode, title, branch,
        dependents, gross, calcs.insurance, calcs.tax, net, food, gas, phone, 
        otherBenefits, sumBonus, totalViolationsFines, totalSalary
      );
    }
  } catch (err: any) {
    console.error("Error syncing QC and Payroll:", err.message);
  }
}

// Controller / QC Authorization Middleware
const isControllerOrAdmin = (req: any, res: any, next: any) => {
  const user = req.session.user;
  if (!user) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }
  if (getAccountType(user) !== "INTERNAL") {
    return res.status(403).json({ success: false, error: "Chỉ tài khoản nội bộ được quản lý kiểm soát chất lượng." });
  }
  const role = mapRoleToDb(user.role);
  if (role === 'admin' || role === 'director' || role === 'controller' || role === 'prosecutor') {
    next();
  } else {
    res.status(403).json({ success: false, error: "Chỉ Kiểm soát viên hoặc Quản trị viên mới có quyền thực hiện thao tác này." });
  }
};

// QC Rules Routes
router.get("/qc-rules", auth, (req: any, res: any) => {
  try {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ success: false, error: "Chỉ tài khoản nội bộ được xem quy tắc kiểm soát." });
    }
    const rules = db.prepare("SELECT * FROM qc_rules ORDER BY code ASC").all();
    res.json(rules);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/qc-rules", auth, isControllerOrAdmin, (req: any, res: any) => {
  try {
    const { id, code, name, type, points_effect, money_effect, category } = req.body;
    if (id) {
      db.prepare(`
        UPDATE qc_rules 
        SET code = ?, name = ?, type = ?, points_effect = ?, money_effect = ?, category = ?
        WHERE id = ?
      `).run(code, name, type, Number(points_effect), Number(money_effect), category, id);
    } else {
      db.prepare(`
        INSERT INTO qc_rules (code, name, type, points_effect, money_effect, category)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(code, name, type, Number(points_effect), Number(money_effect), category);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete("/qc-rules/:id", auth, isControllerOrAdmin, (req: any, res: any) => {
  try {
    db.prepare("DELETE FROM qc_rules WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// QC Records Routes
router.get("/qc-records", auth, (req: any, res: any) => {
  try {
    const { month, year } = req.query;
    const user = req.session.user;
    const role = mapRoleToDb(user.role);
    
    if (getAccountType(user) !== "INTERNAL") {
      return res.status(403).json({ success: false, error: "Chỉ tài khoản nội bộ được xem hồ sơ kiểm soát." });
    }
    const hasFullAccess = ['admin', 'director', 'controller', 'prosecutor', 'accountant'].includes(role);
    
    let records: any[];
    if (hasFullAccess) {
      records = db.prepare(`
        SELECT r.*, u.name as user_name, u.staff_code, u.title, u.branch,
               rule.name as rule_name, rule.type as rule_type, rule.points_effect, rule.money_effect, rule.category
        FROM qc_records r
        JOIN users u ON r.user_id = u.id
        JOIN qc_rules rule ON r.rule_code = rule.code
        WHERE r.month = ? AND r.year = ?
        ORDER BY r.id DESC
      `).all(Number(month), Number(year));
    } else {
      records = db.prepare(`
        SELECT r.*, u.name as user_name, u.staff_code, u.title, u.branch,
               rule.name as rule_name, rule.type as rule_type, rule.points_effect, rule.money_effect, rule.category
        FROM qc_records r
        JOIN users u ON r.user_id = u.id
        JOIN qc_rules rule ON r.rule_code = rule.code
        WHERE r.month = ? AND r.year = ? AND r.user_id = ?
        ORDER BY r.id DESC
      `).all(Number(month), Number(year), user.id);
    }
    res.json(records);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/qc-records", auth, isControllerOrAdmin, (req: any, res: any) => {
  try {
    const { id, user_id, rule_code, month, year, note } = req.body;
    const author = req.session.user.name || req.session.user.username;
    if (!getInternalPayrollEmployee(user_id)) {
      return res.status(422).json({ success: false, error: "Hồ sơ kiểm soát chỉ áp dụng cho nhân sự nội bộ." });
    }
    
    if (id) {
      db.prepare(`
        UPDATE qc_records 
        SET user_id = ?, rule_code = ?, month = ?, year = ?, note = ?
        WHERE id = ?
      `).run(Number(user_id), rule_code, Number(month), Number(year), note, id);
    } else {
      db.prepare(`
        INSERT INTO qc_records (user_id, rule_code, month, year, note, created_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(Number(user_id), rule_code, Number(month), Number(year), note, author);
    }

    // Recalculate and sync payroll / evaluation
    syncQcAndPayroll(Number(user_id), Number(month), Number(year));

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete("/qc-records/:id", auth, isControllerOrAdmin, (req: any, res: any) => {
  try {
    const record = db.prepare("SELECT user_id, month, year FROM qc_records WHERE id = ?").get(req.params.id) as any;
    if (record) {
      db.prepare("DELETE FROM qc_records WHERE id = ?").run(req.params.id);
      syncQcAndPayroll(record.user_id, record.month, record.year);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
