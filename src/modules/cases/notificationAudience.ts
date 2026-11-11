import { checkResourceAccess, getAccountType } from "../../middleware/auth";
import { mapRoleToDb } from "../../utils/role";

export type NotificationAudienceUser = {
  id?: string | number;
  username?: string;
  role?: string;
  account_type?: string;
  accountType?: string;
};

function parseSelection(value: unknown): string[] | null {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : null;
  } catch {
    return null;
  }
}

export function canViewNotification(
  user: NotificationAudienceUser | null | undefined,
  notification: any,
  canAccessCase: (user: NotificationAudienceUser, caseId: string) => boolean = (currentUser, caseId) =>
    checkResourceAccess(currentUser, "record", caseId),
): boolean {
  if (!user || !notification || getAccountType(user) !== "INTERNAL") return false;

  const selectedCases = parseSelection(notification.selectedCases);
  if (selectedCases === null) return false;
  if (selectedCases.length > 0 && !selectedCases.some((caseId) => canAccessCase(user, caseId))) return false;

  const sendTo = String(notification.sendTo || "all");
  if (sendTo === "all") return true;

  if (sendTo === "specific") {
    const selectedUsers = parseSelection(notification.selectedUsers);
    if (!selectedUsers || selectedUsers.length === 0) return false;
    const recipientIds = new Set([String(user.id ?? ""), String(user.username ?? "")].filter(Boolean));
    return selectedUsers.some((recipient) => recipientIds.has(recipient));
  }

  return mapRoleToDb(user.role) === mapRoleToDb(sendTo);
}
