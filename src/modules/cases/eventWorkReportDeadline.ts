type WorkEventDate = {
  date?: string | null;
  startDate?: string | null;
  start?: string | null;
  startTime?: string | null;
  allDay?: boolean | number | null;
};

const VIETNAM_OFFSET = "+07:00";

function nextCalendarDay(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day + 1));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
  };
}

function formatDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getEventWorkReportAvailableAt(event: WorkEventDate): string | null {
  const date = String(event.startDate || event.date || "");
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const time = String(event.startTime || event.start || "09:00");
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!dateMatch || (!event.allDay && !timeMatch)) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const inputDate = new Date(Date.UTC(year, month - 1, day));
  if (
    inputDate.getUTCFullYear() !== year
    || inputDate.getUTCMonth() !== month - 1
    || inputDate.getUTCDate() !== day
  ) return null;

  const hour = event.allDay ? 0 : Number(timeMatch?.[1]);
  const minute = event.allDay ? 0 : Number(timeMatch?.[2]);
  return new Date(
    `${formatDate(year, month, day)}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00${VIETNAM_OFFSET}`,
  ).toISOString();
}

export function getEventWorkReportDueAt(event: WorkEventDate): string | null {
  const date = String(event.startDate || event.date || "");
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const time = String(event.startTime || event.start || "09:00");
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!dateMatch || (!event.allDay && !timeMatch)) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const inputDate = new Date(Date.UTC(year, month - 1, day));
  if (
    inputDate.getUTCFullYear() !== year
    || inputDate.getUTCMonth() !== month - 1
    || inputDate.getUTCDate() !== day
  ) return null;

  const weekday = inputDate.getUTCDay();
  const hour = event.allDay ? 9 : Number(timeMatch?.[1]);
  let dueDate = { year, month, day, weekday };
  let dueHour = 17;

  if (weekday === 0 || weekday === 6 || (weekday === 5 && hour >= 12)) {
    do {
      dueDate = nextCalendarDay(dueDate.year, dueDate.month, dueDate.day);
    } while (dueDate.weekday !== 1);
    dueHour = 7;
  } else if (hour >= 12) {
    dueDate = nextCalendarDay(year, month, day);
    dueHour = 7;
  }

  return new Date(
    `${formatDate(dueDate.year, dueDate.month, dueDate.day)}T${String(dueHour).padStart(2, "0")}:00:00${VIETNAM_OFFSET}`,
  ).toISOString();
}

export function isEventWorkReportLate(dueAt: string, now = new Date()): boolean {
  const deadline = new Date(dueAt);
  return !Number.isFinite(deadline.getTime()) || now.getTime() >= deadline.getTime();
}
