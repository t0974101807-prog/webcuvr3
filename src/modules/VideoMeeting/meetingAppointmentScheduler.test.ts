import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { after, test } from "node:test";
import os from "node:os";
import path from "node:path";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-meeting-scheduler-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { activateDueMeetingAppointments }] = await Promise.all([
  import("../../db/database"),
  import("./meetingAppointmentScheduler"),
]);
(db as any).isSyncingFromFirestore = true;

const creator = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'lawyer', 'INTERNAL')
`).run(`meeting-scheduler-creator-${randomUUID()}`, "Meeting creator").lastInsertRowid);
const participant = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'specialist', 'INTERNAL')
`).run(`meeting-scheduler-participant-${randomUUID()}`, "Meeting participant").lastInsertRowid);

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("due appointments activate once and notify the creator and each invited participant", () => {
  const appointmentId = randomUUID();
  const now = new Date();
  db.prepare(`
    INSERT INTO meeting_appointments (id, title, room_name, starts_at, status, created_by, created_at)
    VALUES (?, ?, ?, ?, 'scheduled', ?, ?)
  `).run(appointmentId, "Scheduled consultation", `ad-${randomUUID()}`, new Date(now.getTime() - 1000).toISOString(), creator, now.toISOString());
  db.prepare(`
    INSERT INTO meeting_appointment_participants (appointment_id, user_id)
    VALUES (?, ?), (?, ?)
  `).run(appointmentId, creator, appointmentId, participant);

  const notifications: Array<{ room: string; event: string; payload: { appointmentId?: string } }> = [];
  const io = {
    to(room: string) {
      return {
        emit(event: string, payload: { appointmentId?: string }) {
          notifications.push({ room, event, payload });
        },
      };
    },
  };

  assert.equal(activateDueMeetingAppointments(io, now), 1);
  assert.equal(activateDueMeetingAppointments(io, now), 0);
  assert.equal(
    (db.prepare("SELECT status FROM meeting_appointments WHERE id = ?").get(appointmentId) as { status: string }).status,
    "live",
  );
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM system_notifications WHERE id LIKE ?").get(`meeting-start-${appointmentId}-%`) as { count: number }).count,
    2,
  );
  assert.equal(notifications.filter(({ event }) => event === "meeting_appointment_started").length, 2);
});
