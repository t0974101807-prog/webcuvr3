import { randomBytes } from "node:crypto";

export function requireInitialAdminPassword(password: string | undefined): string {
  if (!password) {
    throw new Error("Set ADMIN_INITIAL_PASSWORD to a cryptographically random 64-character hexadecimal secret before creating the initial administrator (for example, generate one with openssl rand -hex 32).");
  }
  if (!/^[a-f0-9]{64}$/i.test(password)) {
    throw new Error("ADMIN_INITIAL_PASSWORD must be a 64-character hexadecimal secret generated from at least 32 random bytes.");
  }
  if (new Set(password.toLowerCase()).size < 12 || password.slice(0, 32) === password.slice(32)) {
    throw new Error("ADMIN_INITIAL_PASSWORD does not appear sufficiently random; generate a fresh value with openssl rand -hex 32.");
  }
  return password;
}

export function generateOneTimePassword(): string {
  return randomBytes(32).toString("base64url");
}
