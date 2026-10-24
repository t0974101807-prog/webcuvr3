import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../../config/env";

const invitationKey = createHmac("sha256", config.SESSION_SECRET)
  .update("anh-duong-livekit-meeting-invitation-v1")
  .digest();

export function createMeetingInvite(roomName: string, hostId: number): string {
  return jwt.sign(
    { purpose: "livekit-meeting-invite", roomName, hostId },
    invitationKey,
    { expiresIn: "6h", issuer: "anh-duong-livekit-meetings" }
  );
}

export function verifyMeetingInvite(token: unknown, roomName: string): boolean {
  if (typeof token !== "string" || token.length < 40 || token.length > 4096) return false;
  try {
    const claims = jwt.verify(token, invitationKey, { issuer: "anh-duong-livekit-meetings" }) as jwt.JwtPayload;
    return claims.purpose === "livekit-meeting-invite" && claims.roomName === roomName;
  } catch {
    return false;
  }
}