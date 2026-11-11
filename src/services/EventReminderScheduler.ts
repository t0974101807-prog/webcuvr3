import db from "../db/database";
import { normalizeNotificationImportance } from "../utils/notifications";
import { isReminderDue } from "./eventReminderSchedule";

type EventRow = {
  id: string;
  title: string;
  date: string;
  startDate: string | null;
  start: string | null;
  startTime: string | null;
  reminder: string | null;
  priority: string | null;
  created_by: string | null;
  created_by_id: string | null;
  participants: string | null;
};

function parseParticipants(value: string | null): unknown[] {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function resolveRecipients(event: EventRow) {
  const participants = parseParticipants(event.participants);
  const recipients = new Map<string, { id: string; username: string; name: string }>();
  const findById = db.prepare("SELECT id, username, name, role FROM users WHERE id = ?");
  const findByName = db.prepare("SELECT id, username, name, role FROM users WHERE username = ? OR name = ? COLLATE NOCASE");

  for (const participant of participants) {
    const user = typeof participant === "number" || /^\d+$/.test(String(participant))
      ? findById.get(Number(participant)) as any
      : findByName.get(String(participant), String(participant)) as any;
    if (user && !["user", "partner"].includes(String(user.role || "").toLowerCase())) {
      recipients.set(String(user.id), { id: String(user.id), username: String(user.username || ""), name: String(user.name || user.username || "") });
    }
  }

  if (recipients.size === 0) {
    const owner = event.created_by_id
      ? findById.get(Number(event.created_by_id)) as any
      : event.created_by
        ? findByName.get(event.created_by, event.created_by) as any
        : null;
    if (owner) recipients.set(String(owner.id), { id: String(owner.id), username: String(owner.username || ""), name: String(owner.name || owner.username || "") });
  }
  return Array.from(recipients.values());
}

export function dispatchDueEventReminders(io: any, now = new Date()) {
  const events = db.prepare(`
    SELECT id, title, date, startDate, start, startTime, reminder, priority, created_by, created_by_id, participants
    FROM system_events
    WHERE reminder IS NOT NULL AND reminder NOT IN ('', 'none', 'Không nhắc nhở', 'stop')
  `).all() as EventRow[];
  let delivered = 0;

  for (const event of events) {
    const eventDate = event.startDate || event.date;
    const eventTime = event.start || event.startTime || "09:00";
    const eventAt = new Date(`${eventDate}T${eventTime}`).getTime();
    if (!isReminderDue(eventAt, event.reminder, now.getTime())) continue;

    for (const recipient of resolveRecipients(event)) {
      const notificationId = `event-reminder-${event.id}-${recipient.id}`;
      try {
        const createDelivery = db.transaction(() => {
          const result = db.prepare(`
            INSERT OR IGNORE INTO system_event_reminder_deliveries (event_id, user_id, reminder_at, notification_id)
            VALUES (?, ?, ?, ?)
          `).run(String(event.id), recipient.id, now.toISOString(), notificationId);
          if (result.changes === 0) return false;

          db.prepare(`
            INSERT OR IGNORE INTO system_notifications
              (id, title, content, time, read, importance, sendTo, selectedUsers, selectedCases, sender, displaySendTo, created_at)
            VALUES (?, ?, ?, ?, 0, ?, 'specific', ?, '[]', 'Lịch biểu', ?, ?)
          `).run(
            notificationId,
            `Nhắc lịch: ${event.title || "Sự kiện"}`,
            `Sự kiện bắt đầu lúc ${eventTime} ngày ${eventDate}.`,
            now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
            normalizeNotificationImportance(event.priority),
            JSON.stringify([recipient.id, recipient.username].filter(Boolean)),
            recipient.name,
            now.toISOString()
          );
          return true;
        });

        if (createDelivery()) {
          delivered++;
          io?.to(`chat_user_${recipient.id}`).emit("notifications_updated", { action: "event_reminder", id: notificationId });
        }
      } catch (error) {
        console.error("Failed to dispatch event reminder:", error);
      }
    }
  }

  return delivered;
}

export function startEventReminderScheduler(io: any) {
  const timer = setInterval(() => dispatchDueEventReminders(io), 15_000);
  timer.unref?.();
  dispatchDueEventReminders(io);
  return () => clearInterval(timer);
}
