export function upsertNotification<T extends { id: string | number }, U extends { id: string | number }>(
  notifications: T[],
  notification: U
): (T | U)[] {
  return [
    notification,
    ...notifications.filter((item) => String(item.id) !== String(notification.id)),
  ];
}
