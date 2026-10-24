import db from "../../db/database";

type DueAppointment = {
  id: string;
  title: string;
  room_name: string;
  starts_at: string;
  participant_id: number;
  participant_username: string | null;
  participant_name: string | null;
};

export function activateDueMeetingAppointments(io: any, now = new Date()) {
  const dueAppointments = db.prepare(`
    SELECT a.id, a.title, a.room_name, a.starts_at,
      u.id AS participant_id, u.username AS participant_username, u.name AS participant_name
    FROM meeting_appointments a
    JOIN meeting_appointment_participants p ON p.appointment_id = a.id
    JOIN users u ON u.id = p.user_id
    WHERE a.status = 'scheduled' AND a.starts_at <= ?
    ORDER BY a.starts_at, a.id, u.id
  `).all(now.toISOString()) as DueAppointment[];
  const activate = db.transaction((rows: DueAppointment[]) => {
    const startedAt = now.toISOString();
    const changedAppointments = new Set<string>();
    const deliveries: Array<{ room: string; notificationId: string; appointmentId: string }> = [];
    for (const row of rows) {
      const appointmentKey = String(row.id);
      if (!changedAppointments.has(appointmentKey)) {
        const update = db.prepare(`
          UPDATE meeting_appointments SET status = 'live'
          WHERE id = ? AND status = 'scheduled'
        `).run(appointmentKey);
        if (update.changes === 0) continue;
        changedAppointments.add(appointmentKey);
      }
      const notificationId = `meeting-start-${appointmentKey}-${row.participant_id}`;
      const delivery = db.prepare(`
        INSERT OR IGNORE INTO meeting_appointment_notification_deliveries
          (appointment_id, user_id, notification_id)
        VALUES (?, ?, ?)
      `).run(appointmentKey, row.participant_id, notificationId);
      if (delivery.changes === 0) continue;
      db.prepare(`
        INSERT OR IGNORE INTO system_notifications
          (id, title, content, time, read, importance, sendTo, selectedUsers, selectedCases, sender, displaySendTo, created_at)
        VALUES (?, ?, ?, ?, 0, 'important', 'specific', ?, '[]', 'Lịch họp', ?, ?)
      `).run(
        notificationId,
        `Cuộc họp đang diễn ra: ${row.title}`,
        `Cuộc họp đã đến giờ. Mở phòng họp để tham gia.`,
        now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        JSON.stringify([String(row.participant_id), row.participant_username].filter(Boolean)),
        row.participant_name || row.participant_username || "Nhân sự",
        startedAt,
      );
      deliveries.push({
        room: `chat_user_${row.participant_id}`,
        notificationId,
        appointmentId: appointmentKey,
      });
    }
    return { changedAppointments: changedAppointments.size, deliveries };
  });
  const result = activate(dueAppointments);
  for (const delivery of result.deliveries) {
    io?.to(delivery.room).emit("notifications_updated", {
      action: "meeting_appointment_started",
      id: delivery.notificationId,
    });
    io?.to(delivery.room).emit("meeting_appointment_started", {
      appointmentId: delivery.appointmentId,
    });
  }
  return result.changedAppointments;
}

export function startMeetingAppointmentScheduler(io: any) {
  const timer = setInterval(() => {
    try {
      activateDueMeetingAppointments(io);
    } catch (error) {
      console.error("Failed to activate due meeting appointments:", error);
    }
  }, 5_000);
  timer.unref?.();
  activateDueMeetingAppointments(io);
  return () => clearInterval(timer);
}
