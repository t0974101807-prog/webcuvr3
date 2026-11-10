import { mapRoleToDb } from "../../utils/role";
import { isInternalAccount } from "../../utils/accountType";

export function canJoinChatIdentity(user: any, requestedUserId?: unknown): boolean {
  const userId = Number(user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return false;
  if (requestedUserId === undefined) return true;
  return Number(requestedUserId) === userId;
}

export function canAccessChatChannel(
  user: any,
  channel: any,
  isMember: boolean,
  canAccessCase?: (user: any, caseId: string) => boolean,
): boolean {
  if (!user || !channel || Number(channel.is_deleted || 0) !== 0) return false;
  const caseId = String(channel.case_id || "").trim();
  if (caseId && (!canAccessCase || !canAccessCase(user, caseId))) return false;
  if (Number(channel.is_private || 0) !== 1) return true;

  const role = mapRoleToDb(user.role);
  const isSystemAdmin = isInternalAccount(user) &&
    (["admin", "director"].includes(role) || String(user.role || "").toLowerCase() === "superadmin");
  return isMember || Number(channel.created_by) === Number(user.id) || isSystemAdmin;
}

export function canAccessChatMessage(
  user: any,
  message: any,
  channel: any,
  isMember: boolean,
  canAccessCase?: (user: any, caseId: string) => boolean,
): boolean {
  if (!user || !message) return false;
  if (message.channel_id !== null && message.channel_id !== undefined) {
    return canAccessChatChannel(user, channel, isMember, canAccessCase);
  }
  return Number(message.sender_id) === Number(user.id) || Number(message.receiver_id) === Number(user.id);
}