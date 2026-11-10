export function canViewNotification(user: any, notification: any): boolean {
  return Boolean(user && notification);
}