import { randomUUID } from "node:crypto";
import db from "../../db/database";
import { checkResourceAccess } from "../../middleware/auth";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { getAccountType } from "../../utils/accountType";
import { mapRoleToDb } from "../../utils/role";
import { askHermesAgent, getHermesRuntimeStatus, getHermesWorkflowSystemPrompt } from "./hermes.service";

const SCHEDULER_INTERVAL_MS = 60_000;
let schedulerStarted = false;
let processingDueSchedules = false;

function getNextRunAt(cadence: string, from = new Date()) {
  const next = new Date(from);
  if (cadence === "daily") next.setUTCDate(next.getUTCDate() + 1);
  else if (cadence === "weekly") next.setUTCDate(next.getUTCDate() + 7);
  else next.setUTCMonth(next.getUTCMonth() + 1);
  return next.toISOString();
}

function toReportRecord(record: any) {
  return {
    id: String(record.id || ""),
    code: String(record.code || record.caseCode || ""),
    title: String(record.title || record.name || ""),
    category: String(record.category || record.practice_area || ""),
    status: String(record.status || ""),
    date: String(record.date || ""),
    mainAssignee: String(record.mainAssignee || ""),
  };
}

async function runDueSchedules() {
  if (processingDueSchedules) return;
  processingDueSchedules = true;
  try {
    const now = new Date().toISOString();
    const schedules = db.prepare(`
      SELECT id, created_by_id, cadence, prompt, next_run_at
      FROM ai_hermes_report_schedules
      WHERE active = 1 AND next_run_at <= ?
      ORDER BY next_run_at LIMIT 3
    `).all(now) as Array<{
      id: string;
      created_by_id: number;
      cadence: string;
      prompt: string;
      next_run_at: string;
    }>;

    for (const schedule of schedules) {
      const nextRunAt = getNextRunAt(schedule.cadence);
      const claimed = db.prepare(`
        UPDATE ai_hermes_report_schedules SET next_run_at = ?, last_error = NULL
        WHERE id = ? AND active = 1 AND next_run_at = ?
      `).run(nextRunAt, schedule.id, schedule.next_run_at);
      if (!claimed.changes) continue;

      try {
        const owner = db.prepare(`
          SELECT id, username, name, role, account_type
          FROM users WHERE id = ?
        `).get(schedule.created_by_id) as any;
        if (
          !owner
          || getAccountType(owner) !== "INTERNAL"
          || !["admin", "director"].includes(mapRoleToDb(owner.role))
        ) {
          db.prepare("UPDATE ai_hermes_report_schedules SET active = 0, last_error = ? WHERE id = ?")
            .run("Lịch đã tạm dừng vì người tạo không còn quyền quản trị.", schedule.id);
          continue;
        }

        const runtime = await getHermesRuntimeStatus();
        if (!runtime.available || !runtime.safe) {
          throw new Error("Hermes is unavailable or has unsafe API toolsets enabled.");
        }

        const records = SystemDataAccess.getAllRecords()
          .filter(record => checkResourceAccess(owner, "record", String(record.id)))
          .slice(0, 75)
          .map(toReportRecord);
        const context = `Các hồ sơ được phép xem (tối đa 75):\n${JSON.stringify(records, null, 2)}`;
        const systemPrompt = getHermesWorkflowSystemPrompt("scheduled_report", context);
        const content = await askHermesAgent([
          { role: "system", content: systemPrompt },
          { role: "user", content: schedule.prompt },
        ]);
        const createdAt = new Date().toISOString();
        db.prepare(`
          INSERT INTO ai_hermes_reports (id, schedule_id, created_by_id, content, status, created_at)
          VALUES (?, ?, ?, ?, 'success', ?)
        `).run(randomUUID(), schedule.id, schedule.created_by_id, content, createdAt);
        db.prepare("UPDATE ai_hermes_report_schedules SET last_run_at = ?, last_error = NULL WHERE id = ?")
          .run(createdAt, schedule.id);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown failure.";
        console.error("[Hermes] Scheduled report failed:", message);
        db.prepare("UPDATE ai_hermes_report_schedules SET last_error = ? WHERE id = ?")
          .run(message.slice(0, 500), schedule.id);
        db.prepare(`
          INSERT INTO ai_hermes_reports (id, schedule_id, created_by_id, content, status, created_at)
          VALUES (?, ?, ?, ?, 'error', ?)
        `).run(randomUUID(), schedule.id, schedule.created_by_id, "Báo cáo chưa tạo được; hãy kiểm tra cấu hình Hermes.", new Date().toISOString());
      }
    }
  } finally {
    processingDueSchedules = false;
  }
}

export function startHermesReportScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const timer = setInterval(() => {
    void runDueSchedules().catch(error => {
      console.error("[Hermes] Report scheduler failed:", error instanceof Error ? error.message : "Unknown failure.");
    });
  }, SCHEDULER_INTERVAL_MS);
  timer.unref();
}
