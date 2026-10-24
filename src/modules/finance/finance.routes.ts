import { Router } from "express";
import { auth, requirePermission } from "../../middleware/auth";
import db from "../../db/database";
import { mapRoleToDb } from "../../utils/role";
import { encodeCursor, decodeCursor } from "../../utils/cursor";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { v4 as uuidv4 } from "uuid";
import { parseFinanceTransactionInput } from "./financeTransactionInput";
import { getCanonicalCaseCode } from "../../utils/formatCaseCode";

const router = Router();

const checkFinancePermission = requirePermission("manageFinance");

// 1. Get transactions
router.get("/transactions", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    if (req.query.summary === "true") {
      const summary = db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(CAST(amount AS REAL)), 0) as totalAmount
        FROM finance_transactions
      `).get() as { count: number; totalAmount: number };
      return res.json({ success: true, summary });
    }

    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    let query = "SELECT * FROM finance_transactions";
    const params: any = {};

    if (limit !== null) {
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.id) {
          query += " WHERE id < :cursorId";
          params.cursorId = cursor.id;
        }
      }

      query += " ORDER BY id DESC LIMIT :limitPlusOne";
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
      query += " ORDER BY id DESC";
      const transactions = db.prepare(query).all(params);
      res.json({ success: true, data: transactions });
    }
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 2. Create transaction
router.post("/transactions", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const parsedInput = parseFinanceTransactionInput(req.body);
    if (parsedInput.success === false) {
      return res.status(422).json({ success: false, error: parsedInput.error });
    }
    const { type, amount, category, description, date } = parsedInput.data;
    const user = req.session.user;
    const mappedRole = mapRoleToDb(user.role);
    
    // Accountant role creates 'chi' with status 'pending_approval'
    // Admin & Director create directly as 'completed'
    let status = "completed";
    if (type === "chi" && mappedRole === "accountant") {
      status = "pending_approval";
    }

    const result = db.prepare(`
      INSERT INTO finance_transactions (type, amount, category, description, date, created_by, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(type, amount, category, description, date, user.name || user.username, status);

    try {
      const io = req.app.get("io");
      if (io) io.emit("finance_updated");
    } catch (e) {}

    res.json({ 
      success: true, 
      data: { 
        id: result.lastInsertRowid, 
        type, 
        amount, 
        category, 
        description, 
        date, 
        created_by: user.name || user.username, 
        status 
      } 
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Approve / Reject transaction
router.post("/transactions/approve", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { id, action } = req.body; // action: 'approve' or 'reject'
    const user = req.session.user;
    const mappedRole = mapRoleToDb(user.role);

    // Only Director/Admin can approve
    const isApprover = mappedRole === 'admin' || mappedRole === 'director';
    if (!isApprover) {
      return res.status(403).json({ success: false, error: "Only Directors or Admins can approve expenditure orders." });
    }

    const status = action === "approve" ? "completed" : "rejected";
    const result = db.prepare(`
      UPDATE finance_transactions 
      SET status = ?, approved_by = ? 
      WHERE id = ? AND status = 'pending_approval'
    `).run(status, user.name || user.username, id);

    if (result.changes === 0) {
      return res.status(404).json({ success: false, error: "No pending transaction found with that ID." });
    }

    try {
      const io = req.app.get("io");
      if (io) io.emit("finance_updated");
    } catch (e) {}

    res.json({ success: true, message: `Expenditure order successfully ${status}` });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. Assets & Debts
router.get("/assets-debts", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const assets = db.prepare("SELECT * FROM company_assets ORDER BY id DESC").all();
    const debts = db.prepare("SELECT * FROM company_debts ORDER BY id DESC").all() as any[];

    // Include unpaid case debts from erp_records
    const erpRecords = SystemDataAccess.getAllRecords();
    const erpDebts: any[] = [];
    for (const d of erpRecords) {
      try {
        const remFee = Number(d?.remainingFee !== undefined ? d.remainingFee : (d?.debt || 0));
        if (remFee > 0) {
          const clientName = d.clientName || d.client || "Khách hàng";
          const caseId = String(d.systemId || d.id || "");
          const caseCode = getCanonicalCaseCode(d);
          const caseLabel = caseCode === "—" ? `Mã hệ thống ${caseId}` : `Mã hồ sơ ${caseCode}`;
          // Check if already in debts list to prevent duplication
          const exists = debts.some((item: any) => String(item.description || '').includes(caseId));
          if (!exists) {
            erpDebts.push({
              id: `ERP-DEBT-${caseId}`,
              case_id: caseId,
              case_code: caseCode === "—" ? null : caseCode,
              debtor_name: `${clientName} (${caseLabel})`,
              type: "phai_thu",
              amount: remFee,
              due_date: d.deadline || d.date || "2026-07-30",
              status: "chua_thanh_toan",
              description: `Phí dịch vụ pháp lý đợt tiếp theo còn nợ theo ${caseLabel} [${caseId}]: ${d.title || ''}`
            });
          }
        }
      } catch (e) {}
    }

    res.json({ success: true, data: { assets, debts: [...debts, ...erpDebts] } });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. Add asset
router.post("/assets", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { name, value, purchase_date, description } = req.body;
    db.prepare(`
      INSERT INTO company_assets (name, value, purchase_date, description)
      VALUES (?, ?, ?, ?)
    `).run(name, Number(value), purchase_date, description);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 6. Add/Update debt
router.post("/debts", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { id, debtor_name, type, amount, due_date, status, description } = req.body;
    if (id) {
      db.prepare(`
        UPDATE company_debts 
        SET debtor_name = ?, type = ?, amount = ?, due_date = ?, status = ?, description = ?
        WHERE id = ?
      `).run(debtor_name, type, Number(amount), due_date, status, description, id);
    } else {
      db.prepare(`
        INSERT INTO company_debts (debtor_name, type, amount, due_date, status, description)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(debtor_name, type, Number(amount), due_date, status, description);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 7. Get tax reports
router.get("/tax-reports", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const reports = db.prepare("SELECT * FROM tax_reports ORDER BY year DESC, period DESC").all();
    res.json({ success: true, data: reports });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 8. Add/Update tax report
router.post("/tax-reports", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { id, period, year, tax_type, amount, status, submission_date, notes } = req.body;
    if (id) {
      db.prepare(`
        UPDATE tax_reports 
        SET period = ?, year = ?, tax_type = ?, amount = ?, status = ?, submission_date = ?, notes = ?
        WHERE id = ?
      `).run(period, Number(year), tax_type, Number(amount), status, submission_date, notes, id);
    } else {
      db.prepare(`
        INSERT INTO tax_reports (period, year, tax_type, amount, status, submission_date, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(period, Number(year), tax_type, Number(amount), status, submission_date, notes);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 9. Get budget plans
router.get("/budget-plans", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const budgets = db.prepare("SELECT * FROM budget_plans ORDER BY year DESC, period DESC").all();
    res.json({ success: true, data: budgets });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 10. Add/Update budget plan
router.post("/budget-plans", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { id, period, year, budget_amount, expected_revenue, expected_expense, notes } = req.body;
    if (id) {
      db.prepare(`
        UPDATE budget_plans 
        SET period = ?, year = ?, budget_amount = ?, expected_revenue = ?, expected_expense = ?, notes = ?
        WHERE id = ?
      `).run(period, Number(year), Number(budget_amount), Number(expected_revenue), Number(expected_expense), notes, id);
    } else {
      db.prepare(`
        INSERT INTO budget_plans (period, year, budget_amount, expected_revenue, expected_expense, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(period, Number(year), Number(budget_amount), Number(expected_revenue), Number(expected_expense), notes);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 11. Get salary orders
router.get("/salary-orders", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const orders = db.prepare("SELECT * FROM salary_payment_orders ORDER BY id DESC").all();
    res.json({ success: true, data: orders });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 12. Create salary order
router.post("/salary-orders", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { month, year, total_amount, details } = req.body;
    const user = req.session.user;

    const result = db.prepare(`
      INSERT INTO salary_payment_orders (month, year, total_amount, status, created_by, details)
      VALUES (?, ?, ?, 'pending_approval', ?, ?)
    `).run(Number(month), Number(year), Number(total_amount), user.name || user.username, JSON.stringify(details));

    res.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 13. Approve salary order
router.post("/salary-orders/approve", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { id } = req.body;
    const user = req.session.user;
    const mappedRole = mapRoleToDb(user.role);

    // Only Director / Admin can approve
    if (mappedRole !== 'admin' && mappedRole !== 'director') {
      return res.status(403).json({ success: false, error: "Only Directors or Admins can approve salary orders." });
    }

    db.prepare(`
      UPDATE salary_payment_orders 
      SET status = 'approved', approved_by = ? 
      WHERE id = ? AND status = 'pending_approval'
    `).run(user.name || user.username, id);

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 14. Pay salary order (Bank integration simulation)
router.post("/salary-orders/pay", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { id } = req.body;
    
    // Retrieve the order to get details
    const order = db.prepare("SELECT * FROM salary_payment_orders WHERE id = ?").get(id) as any;
    if (!order) {
      return res.status(404).json({ success: false, error: "Salary order not found." });
    }
    if (order.status !== "approved") {
      return res.status(409).json({ success: false, error: `Lệnh lương chưa ở trạng thái approved (hiện tại: ${order.status}).` });
    }

    const update = db.prepare(`
      UPDATE salary_payment_orders 
      SET status = 'paid', paid_at = ? 
      WHERE id = ? AND status = 'approved'
    `).run(new Date().toISOString(), id);
    if (update.changes !== 1) {
      return res.status(409).json({ success: false, error: "Lệnh lương đã được xử lý hoặc không còn hợp lệ." });
    }

    // Record as an expenditure transaction ('chi') in finance_transactions automatically!
    db.prepare(`
      INSERT INTO finance_transactions (type, amount, category, description, date, created_by, status)
      VALUES ('chi', ?, 'Chi lương', ?, ?, 'Hệ thống ngân hàng', 'completed')
    `).run(order.total_amount, `Chi trả lương tự động Tháng ${order.month}/${order.year}`, new Date().toISOString().split("T")[0]);

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 15. Get performance (analytical figures for dashboards)
router.get("/performance", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    // Contract face values are receivables, not cash revenue; ignore ERP-created contract-value ledger placeholders.
    const thuTrans = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM finance_transactions
      WHERE type = 'thu' AND status = 'completed'
        AND description NOT LIKE 'Doanh thu từ hồ sơ %'
        AND description NOT LIKE 'Ghi nhận doanh thu từ hồ sơ quét CCCD %'
    `).get() as any;
    const verifiedBankReceipts = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM payment_transactions
      WHERE LOWER(COALESCE(status, '')) = 'matched'
        AND COALESCE(transaction_id, '') NOT LIKE 'SIM-%'
        AND UPPER(COALESCE(transfer_content, '')) NOT LIKE 'CHUYEN KHOAN THANH TOAN%'
        AND UPPER(COALESCE(reconciliation_notes, '')) <> UPPER('Tự động đối chiếu thành công qua Banking Gateway')
    `).get() as any;
    const totalThu = Number(thuTrans?.total || 0) + Number(verifiedBankReceipts?.total || 0);

    // Expenses: only completed outflow entries in the finance ledger.
    const chiTrans = db.prepare("SELECT SUM(amount) as s FROM finance_transactions WHERE type='chi' AND status='completed'").get() as any;
    const totalChi = chiTrans?.s || 0;

    const profit = totalThu - totalChi;

    res.json({
      success: true,
      data: {
        revenue: totalThu,
        expense: totalChi,
        profit,
        revenueBasis: "completed_ledger_income_and_verified_bank_receipts",
        expenseBasis: "completed_ledger_expenses"
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 16. Update user commission rates
router.post("/config", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { user_id, commission_percent, bonus_completion_percent } = req.body;
    db.prepare(`
      UPDATE users 
      SET commission_percent = ?, bonus_completion_percent = ? 
      WHERE id = ?
    `).run(Number(commission_percent), Number(bonus_completion_percent), user_id);

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get("/credit-accounts", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const accounts = db.prepare(`
      SELECT a.*, COALESCE(SUM(CASE WHEN t.transaction_type = 'draw' AND t.status = 'posted' THEN t.amount WHEN t.transaction_type = 'repayment' AND t.status = 'posted' THEN -t.amount ELSE 0 END), 0) AS calculated_utilized_amount
      FROM finance_credit_accounts a
      LEFT JOIN finance_credit_transactions t ON t.credit_account_id = a.id
      GROUP BY a.id
      ORDER BY a.created_at DESC
    `).all();
    res.json({ success: true, data: accounts });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post("/credit-accounts", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { counterparty_id, counterparty_name, credit_type, credit_limit, currency, expires_at, notes } = req.body || {};
    const limit = Number(credit_limit);
    if (!String(counterparty_name || '').trim() || !String(credit_type || '').trim() || !Number.isFinite(limit) || limit < 0) {
      return res.status(400).json({ success: false, error: "Thông tin hạn mức tín dụng không hợp lệ." });
    }
    const now = new Date().toISOString();
    const id = uuidv4();
    db.prepare(`
      INSERT INTO finance_credit_accounts (id, counterparty_id, counterparty_name, credit_type, credit_limit, currency, expires_at, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, counterparty_id || null, String(counterparty_name).trim(), String(credit_type).trim(), Math.round(limit), currency || 'VND', expires_at || null, notes || '', req.user?.name || req.user?.username, now, now);
    res.status(201).json({ success: true, data: db.prepare("SELECT * FROM finance_credit_accounts WHERE id = ?").get(id) });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post("/credit-accounts/:id/transactions", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    const { transaction_type, amount, reference_id } = req.body || {};
    const value = Number(amount);
    if (!['draw', 'repayment'].includes(transaction_type) || !Number.isFinite(value) || value <= 0) {
      return res.status(400).json({ success: false, error: "Giao dịch tín dụng không hợp lệ." });
    }
    const account = db.prepare("SELECT * FROM finance_credit_accounts WHERE id = ?").get(req.params.id) as any;
    if (!account) return res.status(404).json({ success: false, error: "Không tìm thấy tài khoản tín dụng." });
    const utilized = (db.prepare("SELECT COALESCE(SUM(CASE WHEN transaction_type = 'draw' THEN amount WHEN transaction_type = 'repayment' THEN -amount ELSE 0 END), 0) AS amount FROM finance_credit_transactions WHERE credit_account_id = ? AND status = 'posted'").get(account.id) as any)?.amount || 0;
    if (transaction_type === 'draw' && utilized + value > Number(account.credit_limit)) {
      return res.status(409).json({ success: false, error: "Giao dịch vượt hạn mức tín dụng." });
    }
    if (transaction_type === 'repayment' && value > utilized) {
      return res.status(409).json({ success: false, error: "Số tiền hoàn trả vượt dư nợ hiện tại." });
    }
    const now = new Date().toISOString();
    const id = uuidv4();
    const transaction = db.transaction(() => {
      db.prepare("INSERT INTO finance_credit_transactions (id, credit_account_id, transaction_type, amount, reference_id, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, account.id, transaction_type, Math.round(value), reference_id || null, req.user?.name || req.user?.username, now);
      db.prepare("UPDATE finance_credit_accounts SET utilized_amount = ?, updated_at = ? WHERE id = ?").run(transaction_type === 'draw' ? utilized + value : utilized - value, now, account.id);
    });
    transaction();
    res.status(201).json({ success: true, data: db.prepare("SELECT * FROM finance_credit_transactions WHERE id = ?").get(id) });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 17. Get dynamic staff commissions
router.get("/staff-commissions", auth, checkFinancePermission, (req: any, res: any) => {
  try {
    // Get all users who are litigation staff
    const staff = db.prepare(`
      SELECT id, name, username, role, title, commission_percent, bonus_completion_percent 
      FROM users 
      WHERE LOWER(COALESCE(role, '')) NOT IN ('client', 'customer', 'khách hàng', 'khach hang')
    `).all() as any[];

    // Get all erp records
    const records = SystemDataAccess.getAllRecords();
    
    const results = staff.map(s => {
      let earnedCommission = 0;
      let earnedCompletionReward = 0;
      const associatedCases: any[] = [];

      records.forEach((data: any) => {
        try {
          // Check if main assignee is this staff member (checking name or username)
          if (data.mainAssignee === s.name || data.mainAssignee === s.username) {
            const revenue = Number(data.revenue || data.feeAmount || 0);
            
            // Commission: based on revenue
            const commission = revenue * ((s.commission_percent || 5) / 100);
            earnedCommission += commission;

            // Completion reward: if status is completed ("Hoàn thành")
            let reward = 0;
            if (data.status === "Hoàn thành") {
              reward = revenue * ((s.bonus_completion_percent || 10) / 100);
              earnedCompletionReward += reward;
            }

            associatedCases.push({
              id: data.id || "---",
              title: data.title || "---",
              client: data.client || "---",
              revenue: revenue,
              status: data.status,
              commission,
              reward
            });
          }
        } catch (e) {}
      });

      return {
        id: s.id,
        name: s.name || s.username,
        role: s.role,
        title: s.title || s.role,
        commission_percent: s.commission_percent || 5,
        bonus_completion_percent: s.bonus_completion_percent || 10,
        earnedCommission,
        earnedCompletionReward,
        totalCompensation: earnedCommission + earnedCompletionReward,
        cases: associatedCases
      };
    });

    res.json({ success: true, data: results });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
