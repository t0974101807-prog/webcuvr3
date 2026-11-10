import db from "../../db/database";

db.exec(`
  CREATE TABLE IF NOT EXISTS case_feedback_portals (
    case_id TEXT PRIMARY KEY,
    is_open INTEGER NOT NULL DEFAULT 0,
    opened_by_id INTEGER NOT NULL,
    opened_by_name TEXT NOT NULL,
    opened_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS case_feedback (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL,
    author_id INTEGER NOT NULL,
    author_name TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    is_used INTEGER NOT NULL DEFAULT 0,
    used_at TEXT,
    used_by_id INTEGER,
    reward_amount INTEGER NOT NULL DEFAULT 0,
    rewarded_at TEXT,
    rewarded_by_id INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_case_feedback_case_created
    ON case_feedback(case_id, created_at DESC);
`);

export function isCaseFeedbackPortalOpen(caseId: string): boolean {
  const portal = db.prepare(
    "SELECT is_open FROM case_feedback_portals WHERE case_id = ?",
  ).get(caseId) as { is_open?: number } | undefined;
  return portal?.is_open === 1;
}
