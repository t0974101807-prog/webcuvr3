import { createHmac, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../../config/env";
import { mapRoleToDb } from "../../utils/role";
import { getAccountType } from "../../utils/accountType";

interface LiveChatClaims extends jwt.JwtPayload {
  purpose: "anonymous-live-chat";
  visitorId: string;
}

const liveChatSigningKey = createHmac("sha256", config.SESSION_SECRET)
  .update("anh-duong-anonymous-live-chat-capability-v1")
  .digest();

const LIVE_CHAT_OPERATOR_ROLES = new Set([
  "admin",
  "director",
  "deputyDirector",
  "manager",
  "controller",
  "head_of_department",
]);
const LIVE_CHAT_OVERVIEW_ROLES = new Set(["admin", "director", "manager", "controller"]);

export function createAnonymousLiveChatSession() {
  const visitorId = `v_${randomUUID()}`;
  const token = jwt.sign(
    { purpose: "anonymous-live-chat", visitorId } satisfies LiveChatClaims,
    liveChatSigningKey,
    { expiresIn: "30d", issuer: "anh-duong-law-live-chat" }
  );
  return { visitorId, token };
}

export function verifyAnonymousLiveChatToken(token: unknown, visitorId: string) {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) return false;
  try {
    const claims = jwt.verify(token, liveChatSigningKey, { issuer: "anh-duong-law-live-chat" }) as LiveChatClaims;
    return claims.purpose === "anonymous-live-chat" && claims.visitorId === visitorId;
  } catch {
    return false;
  }
}

export function createPrivateUploadToken(filename: string) {
  return jwt.sign(
    { purpose: "private-upload", filename },
    liveChatSigningKey,
    { issuer: "anh-duong-law-private-uploads", expiresIn: "365d" }
  );
}

export function verifyPrivateUploadToken(token: unknown, filename: string) {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) return false;
  try {
    const claims = jwt.verify(token, liveChatSigningKey, { issuer: "anh-duong-law-private-uploads" }) as jwt.JwtPayload;
    return claims.purpose === "private-upload" && claims.filename === filename;
  } catch {
    return false;
  }
}

export function canCustomerAccessLiveChat(user: any, visitorId: string) {
  if (!user || !visitorId) return false;
  if (getAccountType(user) === "INTERNAL") return false;
  return [String(user.username || ""), `client_${user.id}`].includes(visitorId);
}

export function canViewLiveChatOverview(user: any) {
  return Boolean(
    user &&
    getAccountType(user) === "INTERNAL" &&
    LIVE_CHAT_OVERVIEW_ROLES.has(mapRoleToDb(user.role))
  );
}

export function canAccountAccessLiveChat(user: any, visitorId: string) {
  if (canCustomerAccessLiveChat(user, visitorId)) return true;
  if (!user || !visitorId) return false;
  if (getAccountType(user) !== "INTERNAL") return false;
  return LIVE_CHAT_OPERATOR_ROLES.has(mapRoleToDb(user.role));
}

export function canJoinLiveChatRoom(user: any, visitorId: string, capabilityToken?: unknown) {
  return canCustomerAccessLiveChat(user, visitorId) || verifyAnonymousLiveChatToken(capabilityToken, visitorId);
}
