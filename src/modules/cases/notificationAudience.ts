import { mapRoleToDb } from "../../utils/role";

function parseStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function canViewNotification(user: any, notification: any, canViewAll = false): boolean {
  if (!user || !notification) return false;
  if (canViewAll) return true;

  const userIds = [user.id, user.username, user.name].filter((value) => value !== undefined && value !== null).map(String);
  const selectedUsers = parseStringList(notification.selectedUsers);
  const selectedCases = parseStringList(notification.selectedCases);
  if (userIds.includes(String(notification.sender || ""))) return true;
  if (selectedUsers.some((id) => userIds.includes(id))) return true;
  if (selectedCases.includes(String(user.case_id || "")) && user.case_id) return true;

  const audience = String(notification.sendTo || "all").toLowerCase();
  if (audience === "all" && selectedUsers.length === 0 && selectedCases.length === 0) return true;
  return audience === String(mapRoleToDb(user.role)).toLowerCase();
}