export function upsertNotification<T extends { id: string | number }, U extends { id: string | number }>(
  notifications: T[],
  notification: U
): (T | U)[] {
  return [
    notification,
    ...notifications.filter((item) => String(item.id) !== String(notification.id)),
  ];
}

export type NotificationLike = {
  id?: string | number;
  read?: unknown;
  read_at?: unknown;
  user_read_at?: unknown;
  userReadAt?: unknown;
  importance?: unknown;
  priority?: unknown;
  title?: unknown;
  content?: unknown;
};

export function isNotificationUnread(notification: NotificationLike): boolean {
  if (notification.read_at || notification.user_read_at || notification.userReadAt) return false;
  const value = notification.read;
  return value !== true
    && value !== 1
    && !["1", "true", "yes"].includes(String(value ?? "").trim().toLowerCase());
}

export type NotificationImportance = "low" | "normal" | "important" | "urgent";
export type EventPriorityLabel = "Thấp" | "Bình thường" | "Cao" | "Khẩn cấp";

export function normalizeNotificationImportance(value: unknown): NotificationImportance {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d");

  if (["urgent", "critical", "khan cap", "gap", "rat gap", "cap bach"].some((item) => normalized.includes(item))) {
    return "urgent";
  }
  if (["important", "high", "cao", "quan trong"].some((item) => normalized.includes(item))) {
    return "important";
  }
  if (["low", "thap"].some((item) => normalized.includes(item))) return "low";
  return "normal";
}

export function toEventPriorityLabel(value: unknown): EventPriorityLabel {
  switch (normalizeNotificationImportance(value)) {
    case "urgent":
      return "Khẩn cấp";
    case "important":
      return "Cao";
    case "low":
      return "Thấp";
    default:
      return "Bình thường";
  }
}

export function isNotificationHighPriority(notification: NotificationLike): boolean {
  return normalizeNotificationImportance(notification.importance ?? notification.priority) === "important"
    || normalizeNotificationImportance(notification.importance ?? notification.priority) === "urgent";
}

export function isDueNotification(notification: NotificationLike): boolean {
  const text = `${notification.title ?? ""} ${notification.content ?? ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d");
  return ["den han", "qua han", "het han", "han chot", "nhac lich", "nhac han", "sap den han", "deadline", "due date", "reminder"]
    .some((phrase) => text.includes(phrase));
}

export function getReminderSignature(
  notifications: readonly NotificationLike[],
  records: readonly { id?: unknown; systemId?: unknown; viewed?: unknown }[],
  unreadLiveMessages = 0,
  totalUnreadInternal = 0,
): string {
  const notificationIds = notifications
    .filter(isNotificationUnread)
    .map((notification) => String(notification.id ?? notification.title ?? "unread"))
    .sort();
  const recordIds = records
    .filter((record) => record.viewed === false)
    .map((record) => String(record.id ?? record.systemId ?? "unviewed"))
    .sort();

  if (!notificationIds.length && !recordIds.length && unreadLiveMessages <= 0 && totalUnreadInternal <= 0) return "";
  return JSON.stringify({ notificationIds, recordIds, unreadLiveMessages, totalUnreadInternal });
}
