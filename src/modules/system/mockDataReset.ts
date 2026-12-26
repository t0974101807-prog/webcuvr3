import db from "../../db/database";

export type MockDataResetValidation =
  | { allowed: true }
  | { allowed: false; status: 403 | 400; error: string };

export function validateMockDataResetRequest(
  nodeEnv: string | undefined,
  confirmation: unknown,
): MockDataResetValidation {
  if (nodeEnv === "production") {
    return {
      allowed: false,
      status: 403,
      error: "Mock data reset is disabled in production.",
    };
  }
  if (confirmation !== "DELETE_SEEDED_MOCK_DATA") {
    return {
      allowed: false,
      status: 400,
      error: "Explicit seeded-data reset confirmation is required.",
    };
  }
  return { allowed: true };
}

const SEEDED_TABLES = [
  "erp_records", "cases", "clients", "tasks", "invoices", "payments", "payment_schedules",
  "payment_transactions", "payment_events", "court_schedule", "voip_calls", "call_events",
  "system_performance_metrics", "quality_assurance_evaluations", "qc_records", "recycle_bin",
  "system_events", "system_notifications", "live_messages", "record_messages", "finance_transactions",
  "company_assets", "company_debts", "tax_reports", "budget_plans", "salary_payment_orders",
  "visitor_stats", "messages",
];

export async function handleMockDataReset(req: any, res: any) {
  try {
    const validation = validateMockDataResetRequest(process.env.NODE_ENV, req.body?.confirmation);
    if (!validation.allowed) {
      return res.status(validation.status).json({ success: false, error: validation.error });
    }

    const { clearSeededFirestoreDocuments } = await import("../../db/firestore-sync");
    const cloudRows = await clearSeededFirestoreDocuments();
    const localRows = db.transaction(() => {
      let deleted = 0;
      for (const table of SEEDED_TABLES) {
        const columns = db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
        if (columns.some((column) => column.name === "is_seed")) {
          deleted += db.prepare(`DELETE FROM "${table}" WHERE is_seed = 1`).run().changes;
        } else if (table === "erp_records" && columns.some((column) => column.name === "data")) {
          deleted += db.prepare(`
            DELETE FROM erp_records
            WHERE CASE WHEN json_valid(data) THEN json_extract(data, '$.is_seed') = 1 ELSE 0 END
          `).run().changes;
        }
      }
      return deleted;
    })();

    try {
      const io = req.app.get("socketio");
      if (io) {
        io.emit("users_updated");
        io.to("authenticated_users").emit("erp_record_updated");
        io.to("authenticated_users").emit("erp_record_deleted");
      }
    } catch {
      // Socket.IO is optional for the reset operation.
    }

    return res.json({
      success: true,
      message: "Đã xóa các bản ghi dữ liệu mẫu được đánh dấu.",
      deleted: { local: localRows, cloud: cloudRows },
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
}
