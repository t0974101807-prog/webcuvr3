type UnreadMessage = {
  record_id?: string | number | null;
};

export function summarizeAccessibleUnreadMessages<T extends UnreadMessage>(
  messages: readonly T[],
  canAccessRecord: (recordId: string) => boolean,
): { totalUnread: number; unreadByRecord: Record<string, number> } {
  const unreadByRecord: Record<string, number> = {};
  let totalUnread = 0;

  for (const message of messages) {
    const recordId = String(message.record_id ?? "").trim();
    if (!recordId || !canAccessRecord(recordId)) continue;
    unreadByRecord[recordId] = (unreadByRecord[recordId] || 0) + 1;
    totalUnread += 1;
  }

  return { totalUnread, unreadByRecord };
}
