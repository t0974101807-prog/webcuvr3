export type ExternalAccountType = "CUSTOMER" | "PARTNER";

type PresenceEntry = {
  accountType: ExternalAccountType;
  lastSeen: number;
};

export class ClientPresenceRegistry {
  private readonly entries = new Map<number, PresenceEntry>();

  constructor(private readonly ttlMs: number) {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
      throw new Error("Client presence TTL must be a positive finite number.");
    }
  }

  touch(userId: number, accountType: ExternalAccountType, now = Date.now()): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !Number.isFinite(now)) {
      return false;
    }

    this.entries.set(userId, { accountType, lastSeen: now });
    return true;
  }

  remove(userId: number): boolean {
    return this.entries.delete(userId);
  }

  getCounts(now = Date.now()): { customers: number; partners: number } {
    const counts = { customers: 0, partners: 0 };

    for (const [userId, entry] of this.entries) {
      if (now - entry.lastSeen > this.ttlMs) {
        this.entries.delete(userId);
        continue;
      }

      counts[entry.accountType === "CUSTOMER" ? "customers" : "partners"] += 1;
    }

    return counts;
  }
}

export const CLIENT_PRESENCE_TTL_MS = 60_000;
