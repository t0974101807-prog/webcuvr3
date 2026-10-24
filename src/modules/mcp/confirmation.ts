import { createHash, randomBytes } from "node:crypto";

type PendingConfirmation = {
  actor: string;
  tool: string;
  argsHash: string;
  expiresAt: number;
};

const pendingConfirmations = new Map<string, PendingConfirmation>();
const CONFIRMATION_TTL_MS = 2 * 60 * 1000;

function normalizeArgs(args: Record<string, any>) {
  const { confirmationToken: _token, confirmed: _legacyConfirmation, ...safeArgs } = args || {};
  const canonicalize = (value: any): any => {
    if (Array.isArray(value)) return value.map(canonicalize);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  };
  return canonicalize(safeArgs);
}

function hashArgs(args: Record<string, any>) {
  return createHash("sha256").update(JSON.stringify(normalizeArgs(args))).digest("hex");
}

export function issueMcpConfirmation(input: {
  actor: string;
  tool: string;
  args: Record<string, any>;
}): { token: string; expiresAt: string } {
  const now = Date.now();
  for (const [token, pending] of pendingConfirmations) {
    if (pending.expiresAt <= now) pendingConfirmations.delete(token);
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = now + CONFIRMATION_TTL_MS;
  pendingConfirmations.set(token, {
    actor: input.actor,
    tool: input.tool,
    argsHash: hashArgs(input.args),
    expiresAt
  });
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

export function consumeMcpConfirmation(input: {
  token: string;
  actor: string;
  tool: string;
  args: Record<string, any>;
}): boolean {
  const pending = pendingConfirmations.get(input.token);
  const valid = Boolean(
    pending &&
    pending.expiresAt > Date.now() &&
    pending.actor === input.actor &&
    pending.tool === input.tool &&
    pending.argsHash === hashArgs(input.args)
  );
  if (valid) pendingConfirmations.delete(input.token);
  else if (pending && pending.expiresAt <= Date.now()) pendingConfirmations.delete(input.token);
  return valid;
}