import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
} from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAi+wHhg+21M9P25TtQI28fHrMhdJXUrVd6yxFLvZaczQ=
-----END PUBLIC KEY-----`;

const DEFAULT_PRIVATE_KEY_PATH = path.join(
  os.homedir(),
  "Library/Application Support/AnhDuongLaw-LicenseIssuer/private.pem",
);

export interface DesktopLicensePayload {
  typ: "anhduong-desktop-license";
  licenseId: string;
  installationHash: string;
  issuedAt: number;
  expiresAt: number | null;
}

export function hashInstallationId(installationId: string): string {
  return createHash("sha256")
    .update(installationId.toLowerCase())
    .digest("hex");
}

export function signDesktopLicense(
  payload: DesktopLicensePayload,
): string {
  const privatePath =
    process.env.LICENSE_SIGNING_PRIVATE_KEY_PATH ||
    DEFAULT_PRIVATE_KEY_PATH;

  if (!existsSync(privatePath)) {
    throw new Error("Máy này không có khóa cấp giấy phép.");
  }

  const privateKey = createPrivateKey(
    readFileSync(privatePath, "utf8"),
  );

  const encodedPayload = Buffer
    .from(JSON.stringify(payload))
    .toString("base64url");

  const signature = sign(
    null,
    Buffer.from(encodedPayload),
    privateKey,
  ).toString("base64url");

  return `${encodedPayload}.${signature}`;
}

export function verifyDesktopLicense(
  token: unknown,
  installationId: string,
  nowMs = Date.now(),
): DesktopLicensePayload | null {
  if (typeof token !== "string" || token.length > 8192) {
    return null;
  }

  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const [encodedPayload, encodedSignature] = parts;
    const publicKey = createPublicKey(PUBLIC_KEY);

    const validSignature = verify(
      null,
      Buffer.from(encodedPayload),
      publicKey,
      Buffer.from(encodedSignature, "base64url"),
    );

    if (!validSignature) return null;

    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as DesktopLicensePayload;

    if (
      payload.typ !== "anhduong-desktop-license" ||
      typeof payload.licenseId !== "string" ||
      payload.installationHash !== hashInstallationId(installationId) ||
      !Number.isFinite(payload.issuedAt) ||
      (payload.expiresAt !== null &&
        (!Number.isFinite(payload.expiresAt) || payload.expiresAt <= nowMs))
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
