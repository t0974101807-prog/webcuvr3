import db from "../../db/database";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { formatCaseCode, getCanonicalCaseCode } from "../../utils/formatCaseCode";
import { resolveCaseIdentity } from "../../utils/caseIdentity";

export interface FinancialSummaryReport {
  totalContractValue: number;
  totalCollected: number;
  totalPending: number;
  collectionRate: number;
  receiptsCount: number;
  schedulesCount: number;
  completedSchedulesCount: number;
  monthlyRevenue: { month: string; collected: number; expected: number }[];
  topDebtCases: { caseId: string; caseCode: string; clientName: string; remaining: number }[];
}

export class FinancialReportEngine {
  public getSummaryReport(): FinancialSummaryReport {
    try {
      const paymentRows = db.prepare("SELECT * FROM payments").all() as any[];
      const scheduleRows = db.prepare("SELECT * FROM payment_schedules").all() as any[];
      const receiptRows = db.prepare("SELECT * FROM receipts").all() as any[];
      const transactionRows = db.prepare(`
        SELECT * FROM payment_transactions
        WHERE LOWER(COALESCE(status, '')) = 'matched'
          AND COALESCE(transaction_id, '') NOT LIKE 'SIM-%'
          AND UPPER(COALESCE(transfer_content, '')) NOT LIKE 'CHUYEN KHOAN THANH TOAN%'
          AND UPPER(COALESCE(transfer_content, '')) NOT LIKE 'CHUYEN KHOAN THANH TOAN MOT PHAN%'
          AND COALESCE(reconciliation_notes, '') <> 'Tự động đối chiếu thành công qua Banking Gateway'
        ORDER BY transaction_time ASC, id ASC
      `).all() as any[];

      const caseRecords = SystemDataAccess.getAllRecords() as any[];
      const contractByCase = new Map<string, { value: number; caseCode: string; clientName: string }>();
      for (const payment of paymentRows) {
        const id = String(payment.case_id || "");
        if (!id) continue;
        const resolution = resolveCaseIdentity(caseRecords, id);
        const currentCaseCode = resolution.status === "found"
          ? getCanonicalCaseCode(resolution.record)
          : "—";
        contractByCase.set(id, {
          value: Math.max(0, Number(payment.contract_value) || 0),
          caseCode: currentCaseCode !== "—"
            ? currentCaseCode
            : payment.case_code && formatCaseCode(payment.case_code) !== "—"
              ? formatCaseCode(payment.case_code)
              : "",
          clientName: payment.client_name || "Khách hàng"
        });
      }

      // Include active case agreements that do not yet have a payment plan without writing a plan during report reads.
      for (const record of caseRecords) {
        if (!record?.id || record.deleted === true || record.deleted === 1 || record.is_deleted === true || record.is_deleted === 1 || record.status === "TRASHED") continue;
        const id = String(record.id);
        if (contractByCase.has(id)) continue;
        const rawValue = record.contractValue ?? record.feeAmount ?? record.revenue ?? record.fee ?? 0;
        const value = Number(String(rawValue).replace(/,/g, ""));
        contractByCase.set(id, {
          value: Number.isFinite(value) ? Math.max(0, value) : 0,
          caseCode: getCanonicalCaseCode(record) === "—" ? "" : getCanonicalCaseCode(record),
          clientName: record.client || record.customer || "Khách hàng"
        });
      }

      const totalContractValue = Array.from(contractByCase.values()).reduce((total, contract) => total + contract.value, 0);
      const collectedByCase = new Map<string, number>();
      const collectedByMonth = new Map<string, number>();
      const verifiedRefs = new Set<string>();
      let totalCollected = 0;
      for (const transaction of transactionRows) {
        const amount = Math.max(0, Number(transaction.amount) || 0);
        const caseId = String(transaction.case_id || "");
        const paymentRef = String(transaction.payment_ref || "");
        totalCollected += amount;
        if (caseId) collectedByCase.set(caseId, (collectedByCase.get(caseId) || 0) + amount);
        if (paymentRef) verifiedRefs.add(paymentRef);
        const date = new Date(transaction.transaction_time || transaction.created_at || "");
        if (!Number.isNaN(date.getTime())) {
          const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
          collectedByMonth.set(key, (collectedByMonth.get(key) || 0) + amount);
        }
      }

      const actualReceipts = receiptRows.filter(receipt => {
        const notes = String(receipt.notes || "");
        return !notes.startsWith("Phiếu thu tự động đợt ")
          && !notes.startsWith("Phiếu thu một phần đợt ")
          && (!receipt.payment_ref || verifiedRefs.has(String(receipt.payment_ref)));
      });

      const totalPending = Math.max(0, totalContractValue - totalCollected);
      const collectionRate = totalContractValue > 0 ? Number(((totalCollected / totalContractValue) * 100).toFixed(1)) : 0;

      const completedSchedulesCount = scheduleRows.filter(s =>
        (s.status === "Completed" || s.status === "Receipt Created" || s.status === "Finance Approved")
        && verifiedRefs.has(String(s.payment_ref || ""))
      ).length;

      const topDebtCases = Array.from(contractByCase.entries())
        .map(([caseId, contract]) => ({
          caseId,
          caseCode: contract.caseCode,
          clientName: contract.clientName,
          remaining: Math.max(0, contract.value - (collectedByCase.get(caseId) || 0))
        }))
        .filter(item => item.remaining > 0)
        .sort((a, b) => b.remaining - a.remaining)
        .slice(0, 5)
        .map(item => ({ caseId: item.caseId, caseCode: item.caseCode, clientName: item.clientName, remaining: item.remaining }));

      const now = new Date();
      const months = Array.from({ length: 6 }, (_, index) => {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
        return {
          key: `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`,
          label: monthDate.toLocaleDateString("vi-VN", { month: "2-digit", year: "numeric" })
        };
      });
      const scheduledByMonth = new Map<string, number>();
      for (const schedule of scheduleRows) {
        const date = new Date(schedule.due_date || "");
        if (Number.isNaN(date.getTime()) || ["Cancelled", "Draft"].includes(String(schedule.status))) continue;
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        scheduledByMonth.set(key, (scheduledByMonth.get(key) || 0) + Math.max(0, Number(schedule.amount) || 0));
      }
      const monthlyRevenue = months.map(({ key, label }) => ({
        month: label,
        collected: collectedByMonth.get(key) || 0,
        expected: scheduledByMonth.get(key) || 0
      }));

      return {
        totalContractValue,
        totalCollected,
        totalPending,
        collectionRate,
        receiptsCount: actualReceipts.length,
        schedulesCount: scheduleRows.length,
        completedSchedulesCount,
        monthlyRevenue,
        topDebtCases
      };
    } catch (err) {
      console.error("[FinancialReportEngine] Error generating summary report:", err);
      return {
        totalContractValue: 0,
        totalCollected: 0,
        totalPending: 0,
        collectionRate: 0,
        receiptsCount: 0,
        schedulesCount: 0,
        completedSchedulesCount: 0,
        monthlyRevenue: [],
        topDebtCases: []
      };
    }
  }
}

export const financialReportEngine = new FinancialReportEngine();
