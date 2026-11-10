type SyncDatabase = {
  prepare(query: string): {
    get(...values: unknown[]): unknown;
    run(...values: unknown[]): unknown;
  };
};

type UserAuthorization = {
  role?: unknown;
  account_type?: unknown;
};

function normalizeAuthorizationValue(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function revokeUserSessionsIfAuthorizationChanges(
  database: SyncDatabase,
  userId: unknown,
  incoming: Record<string, unknown>,
): boolean {
  const numericUserId = Number(userId);
  if (!Number.isSafeInteger(numericUserId) || numericUserId <= 0) return false;
  const hasRole = Object.prototype.hasOwnProperty.call(incoming, "role");
  const hasAccountType = Object.prototype.hasOwnProperty.call(incoming, "account_type");
  if (!hasRole && !hasAccountType) return false;

  const current = database.prepare(
    "SELECT role, account_type FROM users WHERE id = ?",
  ).get(numericUserId) as UserAuthorization | undefined;
  if (!current) return false;

  const nextRole = hasRole ? incoming.role : current.role;
  const nextAccountType = hasAccountType ? incoming.account_type : current.account_type;
  if (
    normalizeAuthorizationValue(current.role) === normalizeAuthorizationValue(nextRole)
    && normalizeAuthorizationValue(current.account_type) === normalizeAuthorizationValue(nextAccountType)
  ) {
    return false;
  }

  database.prepare("DELETE FROM account_login_sessions WHERE user_id = ?").run(numericUserId);
  return true;
}

export function revokeDeletedUserSessions(database: SyncDatabase, userId: unknown): void {
  const numericUserId = Number(userId);
  if (!Number.isSafeInteger(numericUserId) || numericUserId <= 0) return;
  database.prepare("DELETE FROM account_login_sessions WHERE user_id = ?").run(numericUserId);
}
